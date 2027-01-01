// Two depth buffers over one distance axis (a log scale, near plane to far plane). In each, the values a float can
// hold are ticks on a bar of stored depth, joined to the distance each one stands for through the perspective mapping.
// Standard depth (0 near, 1 far) puts almost every value just past the near plane; reversed depth (1 near, 0 far)
// spreads them almost evenly. The float is a toy: a 2-bit mantissa and 12 exponents, so that its steps can be seen.
// A real float has many more exponents, so its reversed steps also crowd right at the far plane, which costs nothing.

import { C, group, line, path, polygon, rect, text } from '../shared/draw.js';

const NEAR = 1, FAR = 1000; // metres
const BITS = 2, EMIN = - 12; // the toy float
const X0 = 110, X1 = 970, W = X1 - X0;

// every value of the toy float from 0 to 1
const FLOATS = [ 0, 1 ];
for ( let e = - 1; e >= EMIN; e -- ) for ( let k = 0; k < 2 ** BITS; k ++ ) FLOATS.push( ( 1 + k / 2 ** BITS ) * 2 ** e );
FLOATS.sort( ( a, b ) => a - b );

// standard perspective depth, 0 at the near plane and 1 at the far plane, and the distance of a depth
const depth = ( z ) => FAR / ( FAR - NEAR ) * ( 1 - NEAR / z );
const distance = ( d ) => NEAR / ( 1 - d * ( FAR - NEAR ) / FAR );

const axis = ( z ) => X0 + Math.log( z / NEAR ) / Math.log( FAR / NEAR ) * W;
const gaps = ( xs ) => xs.slice( 1 ).map( ( x, i ) => x - xs[ i ] );

export default function ( d ) {

	const { tl } = d;

	// where each float lands on the distance axis
	const std = FLOATS.map( ( v ) => ( { bar: X0 + v * W, x: axis( distance( v ) ) } ) );
	const rev = FLOATS.map( ( v ) => ( { bar: X0 + ( 1 - v ) * W, x: axis( distance( 1 - v ) ) } ) ).reverse();

	const front = FLOATS.filter( ( v ) => distance( v ) <= 2 * NEAR ).length / FLOATS.length, sliver = 1 - depth( ( NEAR + FAR ) / 2 ), most = depth( 10 * NEAR );
	const stdGap = Math.max( ...gaps( std.map( ( t ) => t.x ) ) ), revGap = Math.max( ...gaps( rev.map( ( t ) => t.x ) ) );

	if ( front < 0.85 ) throw new Error( 'reversed-depth: nearly all of the values should be right in front of the camera.' );
	if ( sliver > 0.01 ) throw new Error( 'reversed-depth: the far half of the scene should be a sliver of the values.' );
	if ( stdGap < W * 0.5 || revGap > W * 0.05 ) throw new Error( 'reversed-depth: reversed depth should be almost even, and standard depth should not.' );

	const panel = ( id, y0, name, ticks, ends, fill ) => {

		const bar = y0 + 74, top = y0 + 236, base = top + 56;

		return group( id, [
			text( 540, y0 + 42, name, { size: 40, weight: 700, anchor: 'middle' } ),
			group( id + '-ends', [ text( X0, y0 + 44, ends[ 0 ], { size: 48, weight: 700 } ), text( X1, y0 + 44, ends[ 1 ], { size: 48, weight: 700, anchor: 'end' } ) ] ),
			line( X0, bar, X1, bar, { stroke: C.dim, sw: 5 } ),
			group( id + '-floats', ticks.map( ( t ) => line( t.bar, bar - 16, t.bar, bar + 16, { stroke: C.ink, sw: 4 } ) ) ),
			group( id + '-fan', ticks.map( ( t ) => line( t.bar, bar + 18, t.x, top - 4, { stroke: C.dim, sw: 4, opacity: 0.6 } ) ) ),
			group( id + '-ticks', ticks.map( ( t ) => line( t.x, top, t.x, base, { stroke: fill, sw: 5, 'stroke-linecap': 'butt' } ) ) ),
			line( X0, base, X1, base, { stroke: C.dim, sw: 5 } ),
			[ 'near 1 m', '10 m', '100 m', '1 km far' ].map( ( label, i ) => text( axis( 10 ** i ), base + 42, label, { size: 34, fill: C.dim, anchor: [ 'start', 'middle', 'middle', 'end' ][ i ] } ) ),
		] );

	};

	const Y = [ 430, 790 ], bar = Y[ 0 ] + 92, top = Y[ 0 ] + 236;
	const plate = ( x, y, label, fill ) => [ rect( x - label.length * 12.4 - 18, y - 42, label.length * 24.8 + 36, 58, { fill: C.ground, rx: 10 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ];
	const percent = ( share ) => ( share >= 0.1 ? Math.round( share * 100 ) : + ( share * 100 ).toPrecision( 1 ) ) + '%';
	const last = std[ std.length - 2 ].x;

	d.add(
		panel( 'std', Y[ 0 ], 'STANDARD', std, [ '0', '1' ], C.warn ),
		panel( 'rev', Y[ 1 ], 'REVERSED', rev, [ '1', '0' ], C.good ),
		text( 540, 1188, 'toy float, log distance', { size: 34, fill: C.dim, anchor: 'middle' } ),

		// the one step that the far range gets
		group( 'gap', [ path( `M ${ last + 6 } ${ top - 14 } v -22 H ${ X1 } v 22`, { stroke: C.warn, sw: 5 } ), plate( ( last + X1 ) / 2, top - 62, 'ONE STEP', C.warn ) ] ),

		// what share of the values the first metres get, and the far half of the scene
		group( 'wnear', [ polygon( [[ X0, bar ], [ X0 + most * W, bar ], [ axis( 10 ), top ], [ X0, top ]], { fill: C.sun, 'fill-opacity': 0.4, stroke: C.sun, sw: 4 } ), plate( 360, bar + 86, percent( most ) + ' of values', C.sun ) ] ),
		group( 'wfar', [ polygon( [[ X1 - sliver * W, bar ], [ X1, bar ], [ X1, top ], [ axis( ( NEAR + FAR ) / 2 ), top ]], { fill: C.warn, stroke: C.warn, sw: 4, 'stroke-linejoin': 'round' } ), plate( 820, bar + 86, percent( sliver ), C.warn ) ] ),
	);

	const start = 1.9, stores = d.cue( 'It stores one over' ), floats = d.cue( 'Floating point' ), flip = d.cue( 'So flip it' ), cancel = d.cue( 'Now the two errors' );
	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#gap, #wnear, #wfar', { opacity: 0 }, 0 );

	// standard depth alone: its steps on the distance axis, and the one step of the far range
	off( '#rev, #std-floats, #std-fan', start );
	on( '#gap', d.cue( 'while near ones' ) );

	// one over distance
	off( '#gap', stores );
	on( '#wnear', d.cue( 'nearly all of' ) );
	on( '#wfar', d.cue( 'the far half' ) );

	// the floats, crowded at zero, land where depth is already crowded
	off( '#wnear, #wfar', floats );
	on( '#std-floats', floats + 0.2 );
	tl.to( '#std-fan', { opacity: 1, duration: 0.6 }, d.cue( 'most precise' ) );

	// flipped
	tl.set( '#rev-fan, #rev-ticks', { opacity: 0 }, flip - 0.1 );
	tl.to( '#std', { opacity: 0.3, duration: 0.3 }, flip );
	on( '#rev', flip );
	tl.pulse( '#rev-ends', d.cue( 'Store one at' ), { amount: 1.06 } );
	tl.to( '#rev-fan', { opacity: 1, duration: 0.6 }, cancel );
	tl.to( '#rev-ticks', { opacity: 1, duration: 0.6 }, d.cue( 'and precision is almost' ) );
	on( '#std', d.cue( 'It costs nothing' ) );

}
