// Two unit vectors a and b on a plane seen obliquely from above, the triangle and the parallelogram they span, and their
// cross product standing on the plane. b swings: the cross product and the area are computed at every angle and must agree.
// Swapping the inputs is computed too, and must give the opposite vector.

import { C, group, path, text } from '../shared/draw.js';

const O = [ 540, 880 ], L = 340; // the shared tail, and a unit in pixels
const DEPTH = [ - 0.5, 0.42 ]; // where a unit toward the viewer goes on the screen
const START = 60, RIGHT = 90, PARALLEL = 0, STEP = 5; // the angles from a to b in degrees; a swing is tweened in pieces of STEP

const rad = ( deg ) => deg * Math.PI / 180;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const screen = ( [ x, y, z ] ) => [ O[ 0 ] + L * ( x + z * DEPTH[ 0 ] ), O[ 1 ] + L * ( - y + z * DEPTH[ 1 ] ) ]; // y is up in the world
const f = ( v ) => v.toFixed( 1 );
const two = ( v ) => String( + v.toFixed( 2 ) );
const pts = ( list ) => list.map( ( [ x, y ] ) => `${ f( x ) } ${ f( y ) }` ).join( ' L ' );

const A = [ 0, 0, 1 ];
const along = ( deg ) => [ Math.sin( rad( deg ) ), 0, Math.cos( rad( deg ) ) ]; // on the plane, deg from a

// Everything that moves, at one angle.
function pose( deg ) {

	const B = along( deg ), n = cross( A, B ), length = Math.hypot( ...n );
	const k = dot( B, A ), area = Math.hypot( ...A ) * Math.hypot( B[ 0 ] - k * A[ 0 ], B[ 1 ] - k * A[ 1 ], B[ 2 ] - k * A[ 2 ] ); // base times height

	if ( Math.abs( dot( n, A ) ) > 1e-12 || Math.abs( dot( n, B ) ) > 1e-12 ) throw new Error( 'cross-product: the result is not perpendicular to both.' );
	if ( Math.abs( length - area ) > 1e-12 ) throw new Error( 'cross-product: the length is not the area of the parallelogram.' );
	if ( cross( B, A ).some( ( v, i ) => Math.abs( v + n[ i ] ) > 1e-12 ) ) throw new Error( 'cross-product: swapping the inputs does not flip the result.' );

	const tipB = screen( B ), tipN = screen( n );

	return {
		B, n, length, tipB, tipN,
		quad: `M ${ pts( [ O, screen( A ), screen( [ A[ 0 ] + B[ 0 ], 0, A[ 2 ] + B[ 2 ] ] ), tipB ] ) } Z`,
		labelB: [ tipB[ 0 ] + 34, tipB[ 1 ] + 30 ],
	};

}

export default function ( d ) {

	const { tl } = d, start = pose( START ), tipA = screen( A ), down = screen( cross( start.B, A ) );

	for ( let deg = 0; deg <= 180; deg += STEP ) if ( pose( deg ).length > pose( RIGHT ).length + 1e-12 ) throw new Error( 'cross-product: the length is not largest at a right angle.' );
	if ( pose( PARALLEL ).length > 1e-12 ) throw new Error( 'cross-product: the length is not zero when the two are parallel.' );
	if ( start.n[ 1 ] <= 0 || down[ 1 ] <= O[ 1 ] ) throw new Error( 'cross-product: a x b does not point up here.' );

	const label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 48, weight: 700, mono: true, ...opts } );
	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const vector = ( id, tip, stroke, tipId ) => `<line id="${ id }" x1="${ O[ 0 ] }" y1="${ O[ 1 ] }" x2="${ f( tip[ 0 ] ) }" y2="${ f( tip[ 1 ] ) }" stroke="${ stroke }" stroke-width="10" stroke-linecap="round" marker-end="url(#${ tipId })" />`;

	// a right angle between the result and an input, drawn on the plane of the two
	const up = [ 0, 1, 0 ], corner = ( v ) => path( 'M ' + pts( [ screen( v.map( ( c ) => c * 0.17 ) ), screen( v.map( ( c, i ) => ( c + up[ i ] ) * 0.17 ) ), screen( [ 0, 0.17, 0 ] ) ] ), { stroke: C.ink, sw: 5 } );

	// the turn from the first input to the second, on the plane
	const turn = [], curl = ( id, list ) => path( 'M ' + pts( list ), { id, stroke: C.ink, sw: 7, 'marker-end': 'url(#mi)' } );

	for ( let deg = 9; deg <= START - 9; deg += 3 ) turn.push( screen( along( deg ).map( ( c ) => c * 0.56 ) ) );

	d.add(
		`<defs>${ marker( 'mi', C.ink ) }${ marker( 'mb', C.bounce ) }${ marker( 'ms', C.sun ) }</defs>`,
		vector( 'n', start.tipN, C.sun, 'ms' ), // under the plane, so that it is behind it when it points down
		path( `M ${ pts( [ O, tipA, start.tipB ] ) } Z`, { id: 'tri', fill: C.edge, stroke: C.dim, sw: 5 } ),
		path( start.quad, { id: 'quad', fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 5 } ),
		group( 'marks', [ corner( A ), corner( start.B ) ] ),
		curl( 'curl', turn ), curl( 'curl2', [ ...turn ].reverse() ),
		vector( 'a', tipA, C.ink, 'mi' ),
		vector( 'b', start.tipB, C.bounce, 'mb' ),
		label( tipA[ 0 ] - 30, tipA[ 1 ] + 40, 'a', { anchor: 'end' } ),
		label( ...start.labelB, 'b', { id: 'lb', fill: C.bounce } ),
		label( O[ 0 ] - 34, start.tipN[ 1 ] + 70, [ 'a', [ ' × ', C.sun ], [ 'b', C.bounce ]], { id: 'ln', anchor: 'end' } ),
		label( O[ 0 ] + 34, down[ 1 ] + 14, [[ 'b', C.bounce ], [ ' × ', C.sun ], 'a' ], { id: 'ln2' } ),
		group( 'read', [
			text( 800, 600, 'length = area', { size: 42, weight: 700, anchor: 'middle', fill: C.dim } ),
			label( 800, 690, two( start.length ), { id: 'val', size: 84, anchor: 'middle', fill: C.sun } ),
		] ),
	);

	// b swings from one angle to another, in straight pieces
	function swing( from, to, at, until ) {

		const pieces = Math.ceil( Math.abs( to - from ) / STEP ), duration = ( until - at ) / pieces;

		for ( let i = 0; i < pieces; i ++ ) {

			const p0 = pose( from + ( to - from ) * i / pieces ), p = pose( from + ( to - from ) * ( i + 1 ) / pieces ), t = at + i * duration, go = { duration, ease: 'none' };

			tl.to( '#b', { attr: { x2: p.tipB[ 0 ], y2: p.tipB[ 1 ] }, ...go }, t );
			tl.to( '#quad', { attr: { d: p.quad }, ...go }, t );
			tl.to( '#n', { attr: { y2: p.tipN[ 1 ] }, ...go }, t );
			tl.to( '#lb', { attr: { x: p.labelB[ 0 ], y: p.labelB[ 1 ] }, ...go }, t );
			tl.to( '#ln', { attr: { y: p.tipN[ 1 ] + 70 }, ...go }, t );
			tl.count( '#val', t, + p0.length.toFixed( 2 ), + p.length.toFixed( 2 ), { duration, step: 0.01, ease: 'none' } );

			// a vector of no length has no arrow
			if ( p.length < 1e-12 ) tl.to( '#n, #ln', { opacity: 0, ...go }, t );
			if ( p0.length < 1e-12 ) tl.to( '#n, #ln', { opacity: 1, ...go }, t );

		}

	}

	const perpendicular = d.cue( 'perpendicular to both' ), length = d.cue( 'Its length' ), largest = d.cue( 'largest at a right angle' ), zero = d.cue( 'zero when' );
	const which = d.cue( 'Which of the two' ), rule = d.cue( 'right-hand rule' ), swap = d.cue( 'swapping the inputs' ), flips = d.cue( 'flips the result' ), every = d.cue( 'Every surface normal' );

	tl.set( '#quad, #marks, #read, #curl, #curl2, #ln2', { opacity: 0 }, 0 );

	tl.pulse( '#ln', d.cue( 'That is the cross product' ) + 0.3, { amount: 1.2 } );
	tl.pulse( '#a, #b', d.cue( 'Give it two vectors' ) + 0.2, { amount: 1.08 } );
	tl.to( '#marks', { opacity: 1, duration: 0.3 }, perpendicular );

	// the area, as b swings
	tl.to( '#marks, #tri', { opacity: 0, duration: 0.3 }, length - 0.1 );
	tl.to( '#quad, #read', { opacity: 1, duration: 0.3 }, length );
	swing( START, RIGHT, largest - 0.2, zero - 0.3 );
	swing( RIGHT, PARALLEL, zero, which - 0.2 );
	swing( PARALLEL, START, which, rule - 0.3 );

	// the order of the inputs
	tl.to( '#curl', { opacity: 1, duration: 0.3 }, rule );
	tl.to( '#curl', { opacity: 0, duration: 0.25 }, swap );
	tl.to( '#curl2', { opacity: 1, duration: 0.25 }, swap + 0.2 );
	tl.to( '#ln', { opacity: 0, duration: 0.2 }, flips - 0.6 );
	tl.to( '#n', { attr: { y2: down[ 1 ] }, duration: 0.6, ease: 'power2.inOut' }, flips - 0.6 );
	tl.to( '#ln2', { opacity: 1, duration: 0.3 }, flips - 0.1 );

	// back to the first picture
	tl.to( '#ln2, #curl2, #quad, #read', { opacity: 0, duration: 0.3 }, every + 0.3 );
	tl.to( '#n', { attr: { y2: start.tipN[ 1 ] }, duration: 0.6, ease: 'power2.inOut' }, every + 0.3 );
	tl.to( '#tri, #ln', { opacity: 1, duration: 0.3 }, every + 0.8 );
	tl.to( '#marks', { opacity: 1, duration: 0.3 }, d.cue( 'every tangent frame' ) );
	tl.to( '#marks', { opacity: 0, duration: 0.3 }, d.end - 0.5 );

}
