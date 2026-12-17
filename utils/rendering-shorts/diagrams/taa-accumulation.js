// One pixel that an edge crosses, sampled once a frame at a Halton offset. Beside it, how much each frame weighs in
// the result: with a fixed blend weight the old frames fade, and with a plain average the n frames weigh 1/n each.
// Below, the coverage each estimates, frame after frame, against the true coverage of the pixel. The samples, the
// weights and both estimates are computed.

import { C, AREA, circle, line, path, polygon, rect, text } from '../shared/draw.js';

const FRAMES = 16;
const EDGE = [ 0.2, 0.4 ]; // the pixel is covered where y > EDGE[ 0 ] + EDGE[ 1 ] * x
const BLEND = 0.25; // the fixed weight of a new frame while things move
const PIXEL = { x: 90, y: 600, size: 310 }, BARS = { x: 460, y: 910, w: 530, h: 300 }, PLOT = { x: 90, y: 1190, w: 900, h: 200 };

function halton( index, base ) {

	let f = 1, r = 0;
	for ( let i = index; i > 0; i = Math.floor( i / base ) ) r += ( f /= base ) * ( i % base );
	return r;

}

const samples = Array.from( { length: FRAMES }, ( _, n ) => [ halton( n + 1, 2 ), halton( n + 1, 3 ) ] );
const hits = samples.map( ( [ x, y ] ) => y > EDGE[ 0 ] + EDGE[ 1 ] * x ? 1 : 0 );
const truth = 1 - EDGE[ 0 ] - EDGE[ 1 ] / 2; // the area under the edge

// the two estimates, frame after frame
const plain = hits.map( ( _, n ) => hits.slice( 0, n + 1 ).reduce( ( a, b ) => a + b ) / ( n + 1 ) );
const fixed = hits.reduce( ( all, hit, n ) => [ ...all, n === 0 ? hit : all[ n - 1 ] + ( hit - all[ n - 1 ] ) * BLEND ], [] );

// how much frame i weighs after n frames
const plainWeight = ( i, n ) => i < n ? 1 / n : 0;
const fixedWeight = ( i ) => i === 0 ? ( 1 - BLEND ) ** ( FRAMES - 1 ) : BLEND * ( 1 - BLEND ) ** ( FRAMES - 1 - i );

const worst = ( estimate ) => Math.max( ...estimate.slice( FRAMES / 2 ).map( ( v ) => Math.abs( v - truth ) ) );

if ( Math.abs( plain.at( - 1 ) - truth ) > 0.03 || worst( plain ) > 0.08 ) throw new Error( 'taa-accumulation: the plain average does not converge.' );
if ( worst( fixed ) < 2 * worst( plain ) ) throw new Error( 'taa-accumulation: the fixed weight is not clearly worse on a still picture.' );
if ( fixedWeight( 1 ) > 0.1 * fixedWeight( FRAMES - 1 ) ) throw new Error( 'taa-accumulation: the old frames do not fade.' );

export default function ( d ) {

	const { tl } = d, S = PIXEL.size, slot = BARS.w / FRAMES;
	const at = ( [ x, y ] ) => [ PIXEL.x + x * S, PIXEL.y + y * S ];
	const px = ( n ) => PLOT.x + 20 + n * ( PLOT.w - 130 ) / ( FRAMES - 1 ), py = ( v ) => PLOT.y - v * PLOT.h;
	const curve = ( estimate ) => 'M ' + estimate.map( ( v, n ) => `${ px( n ).toFixed( 1 ) } ${ py( v ).toFixed( 1 ) }` ).join( ' L ' );

	d.add(
		// the pixel, what covers it, and a sample for each frame
		rect( PIXEL.x, PIXEL.y, S, S, { fill: C.panel } ),
		polygon( [ at( [ 0, EDGE[ 0 ] ] ), at( [ 1, EDGE[ 0 ] + EDGE[ 1 ] ] ), at( [ 1, 1 ] ), at( [ 0, 1 ] ) ], { fill: C.sun, opacity: 0.35 } ),
		rect( PIXEL.x, PIXEL.y, S, S, { stroke: C.ink, sw: 6 } ),
		samples.map( ( sample, n ) => circle( ...at( sample ), 12, { fill: hits[ n ] ? C.sun : C.ground, stroke: hits[ n ] ? C.ground : C.ink, sw: 4, id: `sample${ n }`, cls: 'sample' } ) ),
		text( PIXEL.x, PIXEL.y + S + 52, 'one pixel', { size: 40, weight: 700 } ),

		// the weight of each frame
		line( BARS.x, BARS.y, BARS.x + BARS.w, BARS.y, { stroke: C.ink, sw: 5 } ),
		samples.map( ( _, i ) => rect( BARS.x + i * slot + 4, BARS.y - BARS.h / FRAMES, slot - 8, BARS.h / FRAMES, { id: `bar${ i }`, fill: C.sun } ) ),
		text( BARS.x, BARS.y + 52, 'old', { size: 40, fill: C.dim } ), text( BARS.x + BARS.w, BARS.y + 52, 'new', { size: 40, fill: C.dim, anchor: 'end' } ),
		text( BARS.x + BARS.w / 2, BARS.y + 52, 'weight', { size: 40, weight: 700, anchor: 'middle' } ),
		[[ 'half', '1/2' ], [ 'third', '1/3' ], [ 'nth', '1/n' ], [ 'fade', 'fixed weight' ]].map( ( [ id, label ] ) => text( BARS.x + BARS.w, BARS.y - BARS.h + 20, label, { id, size: id === 'fade' ? 44 : 64, weight: 700, anchor: 'end', fill: id === 'fade' ? C.warn : C.sun } ) ),

		// the estimates of the coverage
		line( PLOT.x, py( truth ), PLOT.x + PLOT.w - 100, py( truth ), { stroke: C.good, sw: 5, dash: '14 10' } ),
		text( AREA.right, py( truth ) + 13, 'true', { size: 40, weight: 700, fill: C.good, anchor: 'end' } ),
		path( curve( fixed ), { id: 'fixed', stroke: C.warn, sw: 7 } ),
		plain.slice( 1 ).map( ( v, n ) => line( px( n ), py( plain[ n ] ), px( n + 1 ), py( v ), { id: `step${ n + 1 }`, stroke: C.sun, sw: 8, cls: 'step' } ) ),
		plain.map( ( v, n ) => circle( px( n ), py( v ), 9, { id: `dot${ n }`, fill: C.sun, cls: 'dot' } ) ),
	);

	// Sets the bars to the weights of `weight` at `time`.
	const weigh = ( weight, time, duration = 0.3 ) => samples.forEach( ( _, i ) => tl.to( `#bar${ i }`, { attr: { y: BARS.y - weight( i ) * BARS.h, height: weight( i ) * BARS.h }, duration }, time ) );

	const moving = d.cue( 'While things move' ), still = d.cue( 'But when nothing moves' ), average = d.cue( 'switch to a plain average' );
	const second = d.cue( 'the second frame' ), third = d.cue( 'the third for' ), on = d.cue( 'and so on' ), every = d.cue( 'Every jittered frame' );

	tl.set( '#fixed, #half, #third, #nth, #fade', { opacity: 0 }, 0 );

	// a fixed weight: the old frames fade, and the estimate never settles
	tl.to( '.step, .dot', { opacity: 0, duration: 0.3 }, moving );
	weigh( fixedWeight, d.cue( 'blends in each new frame' ), 0.6 );
	tl.to( '#fade, #fixed', { opacity: 1, duration: 0.4 }, d.cue( 'with a fixed weight' ) );

	// a plain average: n frames, 1/n each
	tl.to( '#fade', { opacity: 0, duration: 0.3 }, still );
	tl.to( '#fixed', { opacity: 0.3, duration: 0.3 }, still );
	tl.to( '.sample', { opacity: 0, duration: 0.3 }, average - 0.3 );

	// when frame n arrives
	const times = samples.map( ( _, n ) => n === 0 ? average : n === 1 ? second : n === 2 ? third : on + ( every + 1.2 - on ) * ( n - 3 ) / ( FRAMES - 3 ) );

	times.forEach( ( time, n ) => {

		weigh( ( i ) => plainWeight( i, n + 1 ), time, n < 3 ? 0.3 : 0.1 );
		tl.to( `#sample${ n }, #dot${ n }${ n > 0 ? `, #step${ n }` : '' }`, { opacity: 1, duration: 0.15 }, time );

	} );

	tl.to( '#half', { opacity: 1, duration: 0.2 }, second );
	tl.to( '#half', { opacity: 0, duration: 0.2 }, third - 0.2 );
	tl.to( '#third', { opacity: 1, duration: 0.2 }, third );
	tl.to( '#third', { opacity: 0, duration: 0.2 }, on - 0.2 );
	tl.to( '#nth', { opacity: 1, duration: 0.2 }, on );
	tl.pulse( '.sample', every, { amount: 1.3 } );

	// back to the first picture
	tl.to( '#fixed, #nth', { opacity: 0, duration: 0.3 }, d.end );

}
