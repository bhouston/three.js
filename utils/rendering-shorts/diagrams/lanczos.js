// Two reconstruction filters, each with an area of one: a Gaussian and Lanczos, which is the sinc function times a
// wider sinc as its window. Then what each makes of a hard edge, the running integral of the filter: Lanczos rises
// faster, overshoots a little on both sides (ringing), and the clamp cuts that off. The curves are plotted from the
// formulas and the edges are integrated from them.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const LOBES = 2; // Lanczos reaches two pixels to each side
const SIGMA = 0.5; // of the Gaussian, in pixels

const sinc = ( x ) => x === 0 ? 1 : Math.sin( Math.PI * x ) / ( Math.PI * x );
const lanczosWindow = ( x ) => Math.abs( x ) < LOBES ? sinc( x / LOBES ) : 0;
const lanczosRaw = ( x ) => sinc( x ) * lanczosWindow( x );
const gaussianRaw = ( x ) => Math.exp( - x * x / ( 2 * SIGMA * SIGMA ) );

// The filter with an area of one, and its running integral from -3 to 3: what it makes of an edge at 0.
const STEPS = 1200, xs = Array.from( { length: STEPS + 1 }, ( _, i ) => - 3 + 6 * i / STEPS );

function prepare( raw ) {

	const area = xs.reduce( ( sum, x ) => sum + raw( x ), 0 ) * 6 / STEPS, kernel = ( x ) => raw( x ) / area;
	let sum = 0;

	return { kernel, edge: xs.map( ( x ) => ( sum += kernel( x ) * 6 / STEPS ) - kernel( x ) * 3 / STEPS ) };

}

const lanczos = prepare( lanczosRaw ), gaussian = prepare( gaussianRaw );

const steepness = ( edge ) => Math.max( ...edge.slice( 1 ).map( ( v, i ) => v - edge[ i ] ) );
const over = Math.max( ...lanczos.edge ) - 1, under = - Math.min( ...lanczos.edge );

if ( lanczos.kernel( 0 ) <= gaussian.kernel( 0 ) ) throw new Error( 'lanczos: its centre is not taller than that of the Gaussian.' );
if ( lanczos.kernel( 1.4 ) >= 0 || lanczos.kernel( 1.4 ) < - 0.15 * lanczos.kernel( 0 ) ) throw new Error( 'lanczos: its lobes are not small and negative.' );
if ( xs.some( ( x ) => gaussian.kernel( x ) < 0 ) ) throw new Error( 'lanczos: the Gaussian is negative.' );
if ( steepness( lanczos.edge ) <= steepness( gaussian.edge ) ) throw new Error( 'lanczos: its edge is not sharper.' );
if ( over < 0.01 || over > 0.1 || under < 0.01 || under > 0.1 ) throw new Error( 'lanczos: the ringing is not faint.' );
if ( Math.max( ...gaussian.edge ) > 1 + 1e-6 || Math.min( ...gaussian.edge ) < - 1e-6 ) throw new Error( 'lanczos: the Gaussian rings.' );

export default function ( d ) {

	const { tl } = d, UNIT = 150, BASE = 1060, TALL = 420;
	const px = ( x ) => AREA.cx + x * UNIT, py = ( v ) => BASE - v * TALL;
	const trace = ( fn, y = py ) => 'M ' + xs.filter( ( _, i ) => i % 5 === 0 ).map( ( x, i ) => `${ px( x ).toFixed( 1 ) } ${ y( fn( x, i * 5 ) ).toFixed( 1 ) }` ).join( ' L ' );
	const lobe = ( side ) => 'M ' + Array.from( { length: 41 }, ( _, i ) => `${ px( side * ( 1 + i / 40 ) ).toFixed( 1 ) } ${ py( lanczos.kernel( 1 + i / 40 ) ).toFixed( 1 ) }` ).join( ' L ' ) + ' Z';
	const OFFSETS = [ - 2.7, - 1.7, - 0.7, 0.3, 1.3, 2.3 ]; // the pixels around a sample

	// the filters
	d.add( group( 'filters', [
		line( AREA.x, BASE, AREA.right, BASE, { stroke: C.dim, sw: 4 } ),
		group( 'lobes', [ - 1, 1 ].map( ( side ) => path( lobe( side ), { fill: C.warn, stroke: 'none' } ) ) ),
		group( 'ideal', [
			path( trace( ( x ) => sinc( x ) * lanczos.kernel( 0 ) ), { stroke: C.dim, sw: 5 } ),
			path( trace( ( x ) => lanczosWindow( x ) * lanczos.kernel( 0 ) ), { stroke: C.ink, sw: 5, dash: '14 12' } ),
			text( AREA.x, 800, 'sinc', { size: 44, weight: 700, fill: C.dim } ),
			text( px( - 1.05 ), 700, 'window', { size: 44, weight: 700, anchor: 'end' } ),
		] ),
		path( trace( gaussian.kernel ), { id: 'gaussian', stroke: C.bounce, sw: 8 } ),
		path( trace( lanczos.kernel ), { id: 'curve', stroke: C.sun, sw: 9 } ),
		group( 'spread', [
			line( px( 0 ), BASE + 20, px( 0 ), 640, { stroke: C.ink, sw: 4, dash: '12 12' } ),
			circle( px( 0 ), BASE, 16, { fill: C.ink } ),
			text( px( 0 ) + 24, 680, 'sample', { size: 40, weight: 700 } ),
			...OFFSETS.map( ( x ) => rect( px( x ) - 24, BASE + 24, 48, 48, { fill: C.panel, stroke: C.ink, sw: 5, rx: 6 } ) ),
			text( AREA.right, BASE + 124, 'pixels', { size: 40, anchor: 'end', fill: C.dim } ),
		] ),
		group( 'shares', OFFSETS.filter( ( x ) => gaussian.kernel( x ) > 0.01 ).map( ( x ) => [ line( px( x ), BASE + 24, px( x ), py( gaussian.kernel( x ) ), { stroke: C.bounce, sw: 6 } ), circle( px( x ), py( gaussian.kernel( x ) ), 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ) ] ) ),
		text( AREA.x, 640, 'Gaussian', { id: 'name1', size: 48, weight: 700, fill: C.bounce } ),
		text( AREA.right, 640, 'Lanczos', { id: 'name2', size: 48, weight: 700, fill: C.sun, anchor: 'end' } ),
		group( 'negative', [ text( AREA.right, 930, 'negative', { size: 42, weight: 700, fill: C.warn, anchor: 'end' } ), line( px( 1.75 ), 944, px( 1.45 ), BASE - 4, { stroke: C.warn, sw: 4 } ) ] ),
	] ) );

	// the edge through each
	const LOW = 1090, HIGH = 700, ey = ( v ) => LOW - v * ( LOW - HIGH ), clamp = ( v ) => Math.min( 1, Math.max( 0, v ) );
	const ring = ( from, to, level ) => `M ${ px( from ).toFixed( 1 ) } ${ ey( level ).toFixed( 1 ) } L ` + xs.filter( ( x ) => x >= from && x <= to ).map( ( x ) => `${ px( x ).toFixed( 1 ) } ${ ey( lanczos.edge[ Math.round( ( x + 3 ) * STEPS / 6 ) ] ).toFixed( 1 ) }` ).join( ' L ' ) + ` L ${ px( to ).toFixed( 1 ) } ${ ey( level ).toFixed( 1 ) } Z`;

	d.add( group( 'edges', [
		path( `M ${ px( - 3 ) } ${ ey( 0 ) } H ${ px( 0 ) } V ${ ey( 1 ) } H ${ px( 3 ) }`, { stroke: C.dim, sw: 4, dash: '12 12' } ),
		group( 'ringing', [
			path( ring( 0.9, 2, 1 ), { fill: C.warn, stroke: C.warn, sw: 4 } ), path( ring( - 2, - 0.9, 0 ), { fill: C.warn, stroke: C.warn, sw: 4 } ),
			text( px( 1.45 ), ey( 1 ) - 60, 'ringing', { size: 46, weight: 700, fill: C.warn, anchor: 'middle' } ),
		] ),
		path( trace( ( x, i ) => gaussian.edge[ i ], ey ), { stroke: C.bounce, sw: 8 } ),
		path( trace( ( x, i ) => lanczos.edge[ i ], ey ), { id: 'rings', stroke: C.sun, sw: 9 } ),
		path( trace( ( x, i ) => clamp( lanczos.edge[ i ] ), ey ), { id: 'clamped', stroke: C.sun, sw: 9 } ),
		group( 'limits', [
			line( AREA.x, ey( 1 ), AREA.right, ey( 1 ), { stroke: C.good, sw: 6 } ), line( AREA.x, ey( 0 ), AREA.right, ey( 0 ), { stroke: C.good, sw: 6 } ),
			text( AREA.x, ey( 1 ) - 26, 'clamp', { size: 46, weight: 700, fill: C.good } ),
		] ),
		text( AREA.x, 1170, 'a hard edge', { size: 42, fill: C.dim } ),
		text( px( 0 ) + 150, 960, 'Gaussian', { size: 44, weight: 700, fill: C.bounce } ),
		text( px( 0 ) - 60, 860, 'Lanczos', { size: 44, weight: 700, fill: C.sun, anchor: 'end' } ),
	] ) );

	const on = ( selector, time, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, time ), off = ( selector, time ) => tl.to( selector, { opacity: 0, duration: 0.3 }, time );
	const lands = d.cue( 'each sample lands' ), safe = d.cue( 'A Gaussian is' ), windowed = d.cue( 'Lanczos is a windowed' ), tall = d.cue( 'It has a tall' ), keeps = d.cue( 'so it keeps' ), control = d.cue( 'which the history clamp' );

	tl.set( '#ideal, #spread, #shares, #negative, #edges, #ringing, #clamped, #limits', { opacity: 0 }, 0 );

	// a sample between pixels, and how it is spread
	off( '#curve, #lobes, #name2, #gaussian, #name1', lands - 0.3 );
	on( '#spread', lands );
	on( '#gaussian', d.cue( 'has to be spread' ) );
	on( '#shares', d.cue( 'onto the pixels' ) );
	on( '#name1', safe );

	// Lanczos: a sinc under a window
	off( '#shares, #spread', windowed - 0.3 );
	on( '#gaussian, #name1', windowed, 0.3 );
	on( '#name2', windowed );
	on( '#ideal', d.cue( 'windowed version' ) );
	on( '#curve', d.cue( 'the ideal filter' ) );
	off( '#ideal', tall - 0.3 );
	on( '#gaussian, #name1', tall );
	tl.pulse( '#name2', tall, { amount: 1.15 } );
	on( '#lobes, #negative', d.cue( 'small negative lobes' ) );

	// what each makes of an edge
	off( '#filters', keeps - 0.3 );
	on( '#edges', keeps );
	on( '#ringing', d.cue( 'faint ringing' ) );
	on( '#limits, #clamped', control );
	off( '#ringing, #rings', control + 0.5 );

	// back to the first picture
	off( '#edges, #negative', d.end );
	on( '#filters', d.end + 0.2 );
	tl.set( '#rings', { opacity: 1 }, d.duration - 0.2 );

}
