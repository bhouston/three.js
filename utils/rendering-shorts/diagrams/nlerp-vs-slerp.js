// Two unit quaternions a and b and the blends between them, in the plane through both and the middle of the sphere of
// quaternions: there the sphere is a circle. slerp (Shoemake 1985) goes along the arc in even steps. nlerp goes along the
// chord in even steps and is then scaled back to length one, which puts it on the same arc, a little behind or ahead.
// Drawn for two rotations half a turn apart, and again, magnified, for two a keyframe apart. The quaternions, both blends
// and the largest angle between them are computed in four dimensions.

import { C, circle, group, line, path, rect, text, textWidth } from '../shared/draw.js';

const AXIS = [ 0.36, 0.48, 0.8 ], BASE = [ 0.2, - 0.4, 0.1, 0.8 ]; // the axis of the turn from a to b, and a before it is made of length one
const FAR = 180, NEAR = 30; // the turn from a to b in the two pictures, in degrees
const HALF = 340, TOP = 730; // half the chord on the screen, and its height
const STEPS = 8, PIECES = 16;

const rad = ( deg ) => deg * Math.PI / 180;
const f = ( v ) => v.toFixed( 1 );
const dot = ( a, b ) => a.reduce( ( sum, c, i ) => sum + c * b[ i ], 0 );
const unit = ( v ) => v.map( ( c ) => c / Math.hypot( ...v ) );
const mix = ( a, b, ka, kb ) => a.map( ( c, i ) => c * ka + b[ i ] * kb );

// quaternions, as x, y, z, w
const mul = ( a, b ) => [
	a[ 3 ] * b[ 0 ] + a[ 0 ] * b[ 3 ] + a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 3 ] * b[ 1 ] - a[ 0 ] * b[ 2 ] + a[ 1 ] * b[ 3 ] + a[ 2 ] * b[ 0 ],
	a[ 3 ] * b[ 2 ] + a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] + a[ 2 ] * b[ 3 ],
	a[ 3 ] * b[ 3 ] - a[ 0 ] * b[ 0 ] - a[ 1 ] * b[ 1 ] - a[ 2 ] * b[ 2 ],
];

function slerp( a, b, t ) {

	const angle = Math.acos( dot( a, b ) );
	return mix( a, b, Math.sin( ( 1 - t ) * angle ) / Math.sin( angle ), Math.sin( t * angle ) / Math.sin( angle ) );

}

const lerp = ( a, b, t ) => mix( a, b, 1 - t, t );
const nlerp = ( a, b, t ) => unit( lerp( a, b, t ) );

// Two rotations `turn` degrees apart, and their blends as they are drawn: the chord from a to b is level, HALF to each side of the middle.
function picture( turn ) {

	const a = unit( BASE ), b = mul( a, [ ...unit( AXIS ).map( ( c ) => c * Math.sin( rad( turn ) / 2 ) ), Math.cos( rad( turn ) / 2 ) ] ), omega = Math.acos( dot( a, b ) );
	const e2 = unit( mix( b, a, 1, - dot( a, b ) ) ); // with a, a frame of the plane of a and b
	const r = HALF / Math.sin( omega / 2 ), center = [ 540, TOP + r * Math.cos( omega / 2 ) ], tilt = Math.PI / 2 + omega / 2; // a is `tilt` round from the right of the circle

	// where a quaternion of that plane, or a blend that is not of length one, is on the screen
	const at = ( q ) => {

		const u = dot( q, a ), v = dot( q, e2 );

		if ( Math.hypot( ...mix( q, mix( a, e2, u, v ), 1, - 1 ) ) > 1e-12 ) throw new Error( 'nlerp-vs-slerp: a blend leaves the plane of a and b.' );

		return [ center[ 0 ] + r * ( u * Math.cos( tilt ) + v * Math.cos( tilt - Math.PI / 2 ) ), center[ 1 ] - r * ( u * Math.sin( tilt ) + v * Math.sin( tilt - Math.PI / 2 ) ) ];

	};

	// the largest angle between the rotations of the two blends, in degrees
	let gap = 0;

	for ( let i = 0; i <= 1000; i ++ ) {

		const t = i / 1000, s = slerp( a, b, t ), n = nlerp( a, b, t ), along = Math.atan2( dot( n, e2 ), dot( n, a ) );

		if ( Math.abs( Math.hypot( ...n ) - 1 ) > 1e-12 || along < - 1e-12 || along > omega + 1e-12 ) throw new Error( 'nlerp-vs-slerp: nlerp leaves the arc.' );
		if ( Math.abs( Math.acos( Math.min( 1, dot( s, a ) ) ) - t * omega ) > 1e-7 ) throw new Error( 'nlerp-vs-slerp: slerp is not at a steady speed.' );
		at( n );

		gap = Math.max( gap, 2 * Math.acos( Math.min( 1, Math.abs( dot( s, n ) ) ) ) * 180 / Math.PI );

	}

	const arc = Array.from( { length: 49 }, ( _, i ) => at( slerp( a, b, i / 48 ) ) );

	return { a, b, center, at, gap, arc: 'M ' + arc.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ) };

}

export default function ( d ) {

	const { tl } = d, far = picture( FAR ), near = picture( NEAR );

	if ( far.gap < 4 ) throw new Error( 'nlerp-vs-slerp: half a turn apart, the speed of nlerp does not wobble.' );
	if ( near.gap > 0.1 ) throw new Error( 'nlerp-vs-slerp: a keyframe apart, nlerp is visibly off.' );

	const A = far.at( far.a ), B = far.at( far.b ), steps = Array.from( { length: STEPS - 1 }, ( _, i ) => ( i + 1 ) / STEPS );

	if ( Math.hypot( A[ 0 ] - near.at( near.a )[ 0 ], A[ 1 ] - near.at( near.a )[ 1 ] ) > 1e-6 ) throw new Error( 'nlerp-vs-slerp: the two pictures do not share their ends.' );

	const legend = ( id, x, name, mark, fill ) => group( id, [ mark, text( x + 44, 496, name, { size: 48, weight: 700, fill } ) ] );
	const readout = ( id, turn, gap ) => group( id, [
		rect( 130, 1104, 820, 92, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
		text( 540, 1164, [ `${ turn }° turn: `, [ `${ gap < 1 ? gap.toFixed( 2 ) : gap.toFixed( 1 ) }° apart`, C.warn ], ' at most' ], { size: 44, weight: 700, anchor: 'middle' } ),
	] );

	// a row of plates under the picture
	function chips( id, names, fill, size ) {

		const widths = names.map( ( name ) => Math.max( 150, textWidth( name, size ) + 48 ) ), total = widths.reduce( ( sum, w ) => sum + w + 22, - 22 );
		let x = 540 - total / 2;

		return names.map( ( name, i ) => {

			const chip = group( id + i, [ rect( x, 1108, widths[ i ], 88, { fill: C.panel, stroke: fill, sw: 5, rx: 14 } ), text( x + widths[ i ] / 2, 1164, name, { size, weight: 700, anchor: 'middle' } ) ], { cls: id } );

			x += widths[ i ] + 22;
			return chip;

		} );

	}

	d.add(
		legend( 'ls', 110, 'slerp', circle( 124, 480, 16, { fill: C.sun } ), C.sun ),
		legend( 'ln', 770, 'nlerp', circle( 784, 480, 17, { fill: 'none', stroke: C.bounce, sw: 7 } ), C.bounce ),

		// half a turn apart
		group( 'far', [
			line( ...far.center, ...A, { stroke: C.faint, sw: 4, dash: '4 14' } ),
			line( ...far.center, ...B, { stroke: C.faint, sw: 4, dash: '4 14' } ),
			circle( ...far.center, 10, { fill: C.faint } ),
			path( far.arc, { stroke: C.ink, sw: 7 } ),
			line( ...A, ...B, { id: 'chord', stroke: C.bounce, sw: 6 } ),
			steps.map( ( t ) => line( ...far.at( lerp( far.a, far.b, t ) ), ...far.at( nlerp( far.a, far.b, t ) ), { stroke: C.bounce, sw: 4, dash: '3 11', cls: 'pl' } ) ),
			steps.map( ( t, i ) => circle( ...far.at( lerp( far.a, far.b, t ) ), 10, { id: 'cd' + i, fill: C.bounce, cls: 'cd' } ) ),
			steps.map( ( t, i ) => circle( ...far.at( slerp( far.a, far.b, t ) ), 12, { id: 'sd' + i, fill: C.sun, cls: 'sd' } ) ),
			steps.map( ( t ) => circle( ...far.at( nlerp( far.a, far.b, t ) ), 19, { fill: 'none', stroke: C.bounce, sw: 6, cls: 'ring' } ) ),
		] ),

		// a keyframe apart: the arc is nearly its chord
		group( 'near', [ line( ...A, ...B, { stroke: C.bounce, sw: 6 } ), path( near.arc, { stroke: C.ink, sw: 7 } ) ] ),

		circle( ...A, 17, { fill: C.ink } ), circle( ...B, 17, { fill: C.ink } ),
		text( A[ 0 ] - 44, A[ 1 ] + 30, 'a', { size: 52, weight: 700, anchor: 'middle' } ), text( B[ 0 ] + 44, B[ 1 ] + 30, 'b', { size: 52, weight: 700, anchor: 'middle' } ),

		// the blends, on their way
		circle( ...A, 11, { id: 'mc', fill: C.bounce } ),
		circle( ...A, 20, { id: 'ms', fill: C.sun } ),
		circle( ...A, 29, { id: 'mn', fill: 'none', stroke: C.bounce, sw: 8 } ),

		chips( 'cost', [ 'sin', 'cos', '÷' ], C.sun, 48 ),
		chips( 'win', [ 'cheaper', 'no special case', 'many at once' ], C.good, 37 ),
		readout( 'gapFar', FAR, far.gap ), readout( 'gapNear', NEAR, near.gap ),
	);

	// Markers go from a to b: each is an id and the blend it follows.
	function travel( picture, markers, at, until ) {

		const duration = ( until - at ) / PIECES;

		for ( let i = 1; i <= PIECES; i ++ ) for ( const [ id, blend ] of markers ) {

			const [ cx, cy ] = picture.at( blend( picture.a, picture.b, i / PIECES ) );

			tl.to( id, { attr: { cx, cy }, duration, ease: 'none' }, at + ( i - 1 ) * duration );

		}

	}

	const home = ( ids, at ) => tl.set( ids, { attr: { cx: A[ 0 ], cy: A[ 1 ] } }, at );

	const moves = d.cue( 'It moves along' ), needs = d.cue( 'but it needs' ), just = d.cue( 'nlerp just blends' ), rescales = d.cue( 'then rescales' ), same = d.cue( 'It follows' ), only = d.cue( 'Only the speed' ), small = d.cue( 'and for the small' ), cheaper = d.cue( 'It\'s cheaper' ), most = d.cue( 'So most' );
	const fade = { duration: 0.3 };

	tl.set( '#near, #mc, #ms, #mn, .cost, .win, #gapFar, #gapNear', { opacity: 0 }, 0 );

	// slerp: along the arc, in even steps
	tl.to( '#chord, .pl, .cd, .sd, .ring, #ln', { opacity: 0, ...fade }, 0.6 );
	tl.to( '#ms', { opacity: 1, ...fade }, moves - 0.3 );
	travel( far, [[ '#ms', slerp ]], moves + 0.3, needs - 0.3 );
	steps.forEach( ( t, i ) => tl.to( '#sd' + i, { opacity: 1, duration: 0.15 }, moves + 0.3 + t * ( needs - 0.6 - moves ) ) );
	tl.to( '#cost0', { opacity: 1, ...fade }, d.cue( 'sines' ) );
	tl.to( '#cost1', { opacity: 1, ...fade }, d.cue( 'cosines' ) );
	tl.to( '#cost2', { opacity: 1, ...fade }, d.cue( 'a division' ) );

	// nlerp: along the chord in even steps, then out to the arc
	tl.to( '.cost, #ms', { opacity: 0, ...fade }, just - 0.3 );
	tl.to( '#ln', { opacity: 1, ...fade }, just );
	tl.to( '#chord', { opacity: 1, ...fade }, d.cue( 'the four numbers' ) - 0.3 );
	tl.to( '#mc', { opacity: 1, ...fade }, d.cue( 'the four numbers' ) );
	travel( far, [[ '#mc', lerp ]], d.cue( 'the four numbers' ) + 0.3, rescales - 0.2 );
	steps.forEach( ( t, i ) => tl.to( '#cd' + i, { opacity: 1, duration: 0.15 }, d.cue( 'the four numbers' ) + 0.3 + t * ( rescales - 0.5 - d.cue( 'the four numbers' ) ) ) );
	tl.to( '#mc', { opacity: 0, ...fade }, rescales - 0.1 );
	tl.to( '.pl', { opacity: 1, duration: 0.2, stagger: 0.08 }, rescales );
	tl.to( '.ring', { opacity: 1, duration: 0.2, stagger: 0.08 }, rescales + 0.3 );
	tl.pulse( '.ring', same + 0.5, { amount: 1.35 } );

	// both at once: the same arc, at speeds that differ a little
	home( '#ms, #mn', only - 0.5 );
	tl.to( '#ms, #mn', { opacity: 1, ...fade }, only - 0.3 );
	travel( far, [[ '#ms', slerp ], [ '#mn', nlerp ]], only, small - 0.3 );
	tl.to( '#gapFar', { opacity: 1, ...fade }, d.cue( 'wobbles' ) );

	// a keyframe apart
	tl.to( '#far, #ms, #mn, #gapFar', { opacity: 0, ...fade }, small - 0.1 );
	home( '#ms, #mn', small + 0.25 );
	tl.to( '#near, #ms, #mn', { opacity: 1, ...fade }, small + 0.3 );
	travel( near, [[ '#ms', slerp ], [ '#mn', nlerp ]], small + 0.7, cheaper - 0.2 );
	tl.to( '#gapNear', { opacity: 1, ...fade }, d.cue( 'you can\'t see' ) - 0.3 );

	// what it is good for
	tl.to( '#gapNear', { opacity: 0, ...fade }, cheaper - 0.3 );
	tl.to( '#win0', { opacity: 1, ...fade }, cheaper );
	tl.to( '#win1', { opacity: 1, ...fade }, d.cue( 'has no special' ) );
	tl.to( '#win2', { opacity: 1, ...fade }, d.cue( 'and blends many' ) );

	// back to the first picture
	tl.to( '#near, #ms, #mn', { opacity: 0, ...fade }, most - 0.2 );
	tl.to( '#far', { opacity: 1, duration: 0.4 }, most + 0.1 );
	tl.to( '.win', { opacity: 0, duration: 0.4 }, d.end - 0.5 );

}
