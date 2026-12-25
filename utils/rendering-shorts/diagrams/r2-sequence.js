// A square of points made by adding a fixed step in x and in y and wrapping: with the golden ratio for both, where they
// all fall on one diagonal, and with the two steps of the R2 sequence of Martin Roberts, 1/g and 1/g² of the plastic
// number g, where they fill the square. The plastic number, the points and how far apart they stay are computed.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const X0 = 290, Y0 = 520, S = 600, Y1 = Y0 + S;
const COUNT = 64, SLOW = 8, DIAGONAL = 16;
const GOLDEN = ( Math.sqrt( 5 ) - 1 ) / 2;

const fract = ( v ) => v - Math.floor( v );

// The real root of x³ = x + 1, by Newton's method.
function plastic() {

	let x = 1.5;
	for ( let i = 0; i < 40; i ++ ) x -= ( x * x * x - x - 1 ) / ( 3 * x * x - 1 );
	if ( Math.abs( x * x * x - x - 1 ) > 1e-12 ) throw new Error( 'r2-sequence: the plastic number did not converge.' );
	return x;

}

export default function ( d ) {

	const { tl } = d, g = plastic(), step = [ 1 / g, 1 / ( g * g ) ];
	const at = ( [ x, y ] ) => [ X0 + x * S, Y1 - y * S ];
	const r2 = Array.from( { length: COUNT }, ( _, k ) => [ fract( 0.5 + k * step[ 0 ] ), fract( 0.5 + k * step[ 1 ] ) ] );
	const golden = Array.from( { length: DIAGONAL }, ( _, k ) => [ fract( 0.5 + k * GOLDEN ), fract( 0.5 + k * GOLDEN ) ] );

	// evenly: no two of the points come close, also across the edges
	const wrap = ( v ) => Math.min( Math.abs( v ), 1 - Math.abs( v ) );
	let nearest = Infinity;

	for ( let i = 0; i < COUNT; i ++ ) for ( let j = 0; j < i; j ++ ) nearest = Math.min( nearest, Math.hypot( wrap( r2[ i ][ 0 ] - r2[ j ][ 0 ] ), wrap( r2[ i ][ 1 ] - r2[ j ][ 1 ] ) ) );

	if ( nearest * Math.sqrt( COUNT ) < 0.5 ) throw new Error( 'r2-sequence: two points of the R2 sequence are close.' );
	if ( golden.some( ( [ x, y ] ) => x !== y ) ) throw new Error( 'r2-sequence: the same step in x and y left the diagonal.' );

	// the steps, as an arrow along each axis
	const steps = ( id, [ sx, sy ], [ lx, ly ], fill ) => group( id, [
		arrow( X0, Y1 + 40, X0 + sx * S, Y1 + 40, { stroke: fill, sw: 8, head: 24 } ),
		text( X0 + sx * S + 22, Y1 + 56, lx, { size: 44, weight: 700, fill } ),
		arrow( X0 - 40, Y1, X0 - 40, Y1 - sy * S, { stroke: fill, sw: 8, head: 24 } ),
		text( X0 - 62, Y1 - sy * S / 2 + 16, ly, { size: 44, weight: 700, anchor: 'end', fill } ),
	] );

	// one step from point k - 1 to point k: it leaves the square and comes back in on the other side
	const hop = ( k ) => group( `hop${ k }`, [ 0, - 1 ].flatMap( ( ox ) => [ 0, - 1 ].map( ( oy ) => {

		const a = [ r2[ k - 1 ][ 0 ] + ox, r2[ k - 1 ][ 1 ] + oy ];
		return line( ...at( a ), ...at( [ a[ 0 ] + step[ 0 ], a[ 1 ] + step[ 1 ] ] ), { stroke: C.bounce, sw: 6 } );

	} ) ), { 'clip-path': 'url(#r2-clip)', cls: 'hop' } );

	d.add(
		`<defs><clipPath id="r2-clip"><rect x="${ X0 }" y="${ Y0 }" width="${ S }" height="${ S }" /></clipPath></defs>`,
		rect( X0, Y0, S, S, { id: 'square', fill: C.ground, stroke: C.ink, sw: 6 } ),
		line( ...at( [ 0, 0 ] ), ...at( [ 1, 1 ] ), { id: 'diagonal', stroke: C.warn, sw: 6, dash: '16 14' } ),
		text( X0 + 36, Y0 + 80, 'one line', { id: 'one', size: 52, weight: 700, fill: C.warn } ),
		golden.map( ( p ) => circle( ...at( p ), 15, { fill: C.warn, stroke: C.ground, sw: 4, cls: 'gp' } ) ),
		Array.from( { length: SLOW }, ( _, i ) => hop( i + 1 ) ),
		r2.map( ( p, k ) => circle( ...at( p ), 15, { id: `p${ k }`, fill: C.sun, stroke: C.ground, sw: 4, cls: k > SLOW ? 'rp rest' : 'rp' } ) ),
		steps( 'same', [ GOLDEN, GOLDEN ], [ '0.618', '0.618' ], C.warn ),
		steps( 'two', step, [ '1/g', '1/g²' ], C.bounce ),
		text( X0 + S / 2, Y0 - 34, `g = ${ g.toFixed( 4 ) }…`, { id: 'g', size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	const no = d.cue( 'You cannot just use it twice' ), same = d.cue( 'the same step in x and y' ), need = d.cue( 'Martin Roberts' ), around = d.cue( 'wrap around' ), fill = d.cue( 'the points fill the square' ), called = d.cue( 'It is called' );

	tl.set( '#diagonal, #one, .gp, .hop, #same, #g', { opacity: 0 }, 0 );
	tl.pulse( '#square', d.cue( 'What about a square' ), { amount: 1.04 } );

	// the golden ratio twice
	tl.to( '.rp, #two', { opacity: 0, duration: 0.3 }, no - 0.3 );
	tl.to( '#same', { opacity: 1, duration: 0.3 }, same );
	tl.to( '.gp', { opacity: 1, duration: 0.2, stagger: ( need - same - 1.2 ) / DIAGONAL }, same + 0.4 );
	tl.to( '#diagonal, #one', { opacity: 1, duration: 0.3 }, d.cue( 'one diagonal' ) );

	// two steps from the plastic number
	tl.to( '#diagonal, #one, .gp, #same', { opacity: 0, duration: 0.3 }, need - 0.3 );
	tl.to( '#g', { opacity: 1, duration: 0.3 }, need + 0.3 );
	tl.fromTo( '#two', { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, d.cue( 'Step x by one over it' ) );

	// the first points, a step at a time, and then the rest
	const pace = ( fill - around ) / ( SLOW + 1 );

	tl.to( '#p0', { opacity: 1, duration: 0.2 }, around );

	for ( let k = 1; k <= SLOW; k ++ ) {

		tl.to( `#hop${ k }`, { opacity: 1, duration: 0.12 }, around + k * pace - 0.15 );
		tl.to( `#p${ k }`, { opacity: 1, duration: 0.15 }, around + k * pace );
		tl.to( `#hop${ k }`, { opacity: 0, duration: 0.12 }, around + ( k + 1 ) * pace - 0.15 );

	}

	tl.to( '.rest', { opacity: 1, duration: 0.15, stagger: ( called - fill - 0.4 ) / ( COUNT - SLOW ) }, fill + 0.1 );

	// back to the first picture
	tl.to( '#g', { opacity: 0, duration: 0.4 }, d.duration - 0.6 );

}
