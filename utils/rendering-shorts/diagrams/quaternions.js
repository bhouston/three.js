// A sphere in an orthographic view, and a pointer from its center: one direction of a body, in two poses. The rotation
// from one pose to the other is one quaternion, shown as its four numbers, its axis through the sphere and the arc the
// pointer sweeps about it. The poses between are computed twice: by slerp of the two quaternions, which keeps to the great
// circle in even steps, and by interpolating the Euler angles of the two poses, which leaves it. Both are checked.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const CENTER = [ 540, 770 ], R = 270; // the sphere, in pixels
const AZIMUTH = - 20, ELEVATION = 22; // where the camera is, in degrees
const E0 = [ - 70, 20, 50 ], E1 = [ 90, 20, - 40 ]; // the two poses, as yaw, pitch and roll in degrees
const PIECES = 16, DOTS = 8;

const rad = ( deg ) => deg * Math.PI / 180;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( v ) => v.map( ( c ) => c / Math.hypot( ...v ) );
const two = ( v ) => ( + v.toFixed( 2 ) + 0 ).toFixed( 2 );

// quaternions, as x, y, z, w
const about = ( axis, deg ) => [ ...axis.map( ( c ) => c * Math.sin( rad( deg ) / 2 ) ), Math.cos( rad( deg ) / 2 ) ];
const mul = ( a, b ) => [
	a[ 3 ] * b[ 0 ] + a[ 0 ] * b[ 3 ] + a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 3 ] * b[ 1 ] - a[ 0 ] * b[ 2 ] + a[ 1 ] * b[ 3 ] + a[ 2 ] * b[ 0 ],
	a[ 3 ] * b[ 2 ] + a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] + a[ 2 ] * b[ 3 ],
	a[ 3 ] * b[ 3 ] - a[ 0 ] * b[ 0 ] - a[ 1 ] * b[ 1 ] - a[ 2 ] * b[ 2 ],
];
const conjugate = ( q ) => [ - q[ 0 ], - q[ 1 ], - q[ 2 ], q[ 3 ] ];
const rotate = ( q, v ) => mul( mul( q, [ ...v, 0 ] ), conjugate( q ) ).slice( 0, 3 );
const fromEuler = ( [ yaw, pitch, roll ] ) => mul( mul( about( [ 0, 1, 0 ], yaw ), about( [ 1, 0, 0 ], - pitch ) ), about( [ 0, 0, 1 ], roll ) );

function slerp( a, b, t ) {

	const angle = Math.acos( Math.min( 1, a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ] + a[ 3 ] * b[ 3 ] ) ); // the two are on the same half of the sphere of quaternions: checked below

	return a.map( ( c, i ) => ( c * Math.sin( ( 1 - t ) * angle ) + b[ i ] * Math.sin( t * angle ) ) / Math.sin( angle ) );

}

// the camera: orthographic
const TOWARD = [ Math.sin( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ), Math.sin( rad( ELEVATION ) ), Math.cos( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ) ];
const RIGHT = [ Math.cos( rad( AZIMUTH ) ), 0, - Math.sin( rad( AZIMUTH ) ) ], UP = cross( TOWARD, RIGHT );
const screen = ( p, k = 1 ) => [ CENTER[ 0 ] + R * k * dot( p, RIGHT ), CENTER[ 1 ] - R * k * dot( p, UP ) ];
const through = ( points ) => 'M ' + points.map( ( p ) => screen( p ).map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) ).join( ' L ' );

export default function ( d ) {

	const { tl } = d, q0 = fromEuler( E0 ), q1 = fromEuler( E1 ), turn = mul( q1, conjugate( q0 ) ); // the rotation from the first pose to the second

	if ( turn[ 3 ] <= 0 || q0[ 0 ] * q1[ 0 ] + q0[ 1 ] * q1[ 1 ] + q0[ 2 ] * q1[ 2 ] + q0[ 3 ] * q1[ 3 ] <= 0 ) throw new Error( 'quaternions: the two poses are not on the short side of each other.' );

	const angle = 2 * Math.acos( turn[ 3 ] ) * 180 / Math.PI, axis = unit( turn.slice( 0, 3 ) ), tilt = dot( axis, TOWARD );

	// the direction that is followed: at right angles to the axis, so that its turn is an arc of a great circle, and facing the camera halfway
	const facing = unit( TOWARD.map( ( c, i ) => c - tilt * axis[ i ] ) ), p0 = rotate( about( axis, - angle / 2 ), facing ), body = rotate( conjugate( q0 ), p0 );
	const slerped = ( t ) => rotate( slerp( q0, q1, t ), body ), eulered = ( t ) => rotate( fromEuler( E0.map( ( c, i ) => c + ( E1[ i ] - c ) * t ) ), body );
	const off = ( p ) => Math.abs( Math.asin( dot( p, axis ) ) ) * 180 / Math.PI; // degrees off the great circle

	let wobble = 0;

	for ( let i = 0; i <= 64; i ++ ) {

		const s = slerped( i / 64 ), e = eulered( i / 64 );

		if ( off( s ) > 1e-9 || Math.abs( Math.acos( Math.min( 1, dot( s, p0 ) ) ) * 180 / Math.PI - angle * i / 64 ) > 1e-6 ) throw new Error( 'quaternions: slerp does not follow the shortest arc at a steady speed.' );
		if ( dot( s, TOWARD ) < 0.2 || dot( e, TOWARD ) < 0.2 ) throw new Error( 'quaternions: a path goes behind the sphere.' );

		wobble = Math.max( wobble, off( e ) );

	}

	if ( wobble < 15 ) throw new Error( 'quaternions: interpolating the Euler angles does not leave the arc.' );
	if ( [ 0, 1 ].some( ( t ) => Math.hypot( ...slerped( t ).map( ( c, i ) => c - eulered( t )[ i ] ) ) > 1e-9 ) ) throw new Error( 'quaternions: the two paths do not share their ends.' );
	if ( Math.abs( tilt ) > 0.45 ) throw new Error( 'quaternions: the axis points at the camera.' );

	const marker = ( id, fill ) => `<marker id="${ id }" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M 0 0 L 5 2.5 L 0 5 Z" fill="${ fill }" /></marker>`;
	const samples = ( along, count ) => Array.from( { length: count + 1 }, ( _, i ) => along( i / count ) );
	const ringOf = ( u, v ) => through( Array.from( { length: 49 }, ( _, i ) => u.map( ( c, j ) => c * Math.cos( i / 48 * 2 * Math.PI ) + v[ j ] * Math.sin( i / 48 * 2 * Math.PI ) ) ) );
	const plate = ( id, [ x, y ], label, fill ) => group( id, [ rect( x - 96, y - 46, 192, 66, { fill: C.panel, stroke: fill, sw: 4, rx: 12 } ), text( x, y, label, { size: 40, weight: 700, anchor: 'middle' } ) ] );

	// the axis: hidden where it is inside the sphere or behind it
	const front = tilt > 0 ? 1 : - 1, leave = 1 / Math.sqrt( 1 - tilt * tilt ), end = ( k ) => screen( axis, k );
	const arc = samples( slerped, PIECES * 2 ), tip = screen( slerped( 1 ) ), home = screen( p0 );

	d.add(
		`<defs>${ marker( 'mi', C.ink ) }</defs>`,
		circle( ...CENTER, R, { fill: C.panel, stroke: C.faint, sw: 6 } ),
		path( ringOf( [ 1, 0, 0 ], [ 0, 0, 1 ] ), { stroke: C.edge, sw: 4 } ),
		path( ringOf( [ 1, 0, 0 ], [ 0, 1, 0 ] ), { stroke: C.edge, sw: 4 } ),
		path( ringOf( [ 0, 1, 0 ], [ 0, 0, 1 ] ), { stroke: C.edge, sw: 4 } ),
		group( 'axis', [
			line( ...end( - 1.25 ), ...end( 1.25 ), { stroke: C.sun, sw: 5, dash: '4 14', opacity: 0.6 } ),
			line( ...end( front ), ...end( front * 1.25 ), { stroke: C.sun, sw: 10 } ),
			line( ...end( - front * leave ), ...end( - front * 1.25 ), { stroke: C.sun, sw: 10 } ),
		] ),
		group( 'euler', [
			path( through( samples( eulered, 48 ) ), { stroke: C.warn, sw: 6 } ),
			samples( eulered, DOTS ).slice( 1, - 1 ).map( ( p ) => circle( ...screen( p ), 10, { fill: C.warn } ) ),
		] ),
		path( through( arc ), { id: 'arc', stroke: C.bounce, sw: 10, pathLength: 1, 'stroke-dasharray': '1 2' } ),
		samples( slerped, DOTS ).slice( 1, - 1 ).map( ( p, i ) => circle( ...screen( p ), 12, { id: 'step' + ( i + 1 ), fill: C.bounce, stroke: C.panel, sw: 4, cls: 'step' } ) ),
		circle( ...home, 17, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		circle( ...tip, 17, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		`<line id="pointer" x1="${ CENTER[ 0 ] }" y1="${ CENTER[ 1 ] }" x2="${ tip[ 0 ].toFixed( 1 ) }" y2="${ tip[ 1 ].toFixed( 1 ) }" stroke="${ C.ink }" stroke-width="9" stroke-linecap="round" marker-end="url(#mi)" />`,
		circle( ...CENTER, 13, { fill: C.ink } ),
	);

	// the names of the two paths, each beside the middle of its own, away from the other
	const middle = screen( slerped( 0.5 ) ), strayed = screen( eulered( 0.5 ) ), away = Math.sign( strayed[ 1 ] - middle[ 1 ] );

	d.add(
		plate( 'named', [ middle[ 0 ], middle[ 1 ] - away * 70 + 14 ], 'slerp', C.bounce ),
		plate( 'misnamed', [ strayed[ 0 ], strayed[ 1 ] + away * 70 + 14 ], 'Euler', C.warn ),
	);

	// the four numbers, and a product of two of them
	const strip = ( x ) => [ 0, 1, 2, 3 ].map( ( i ) => rect( x + i * 42, 1138, 36, 36, { fill: i < 3 ? C.sun : C.bounce, rx: 6 } ) );

	d.add(
		[ 'x', 'y', 'z', 'w' ].map( ( name, i ) => group( 'cell' + i, [
			rect( 96 + i * 225, 1116, 213, 84, { fill: C.panel, stroke: i < 3 ? C.sun : C.bounce, sw: 5, rx: 12 } ),
			text( 116 + i * 225, 1172, name, { size: 40, weight: 700, fill: C.dim } ),
			text( 293 + i * 225, 1174, two( turn[ i ] ), { size: 44, weight: 700, mono: true, anchor: 'end' } ),
		], { cls: 'cell' } ) ),
		group( 'product', [ strip( 216 ), text( 425, 1178, '×', { size: 60, weight: 700, anchor: 'middle' } ), strip( 462 ), text( 671, 1178, '=', { size: 60, weight: 700, anchor: 'middle' } ), strip( 708 ) ] ),
	);

	// how much of the arc is drawn at each piece, by its length on the screen
	const drawn = [ 0 ];

	for ( let i = 1; i < arc.length; i ++ ) drawn.push( drawn[ i - 1 ] + Math.hypot( screen( arc[ i ] )[ 0 ] - screen( arc[ i - 1 ] )[ 0 ], screen( arc[ i ] )[ 1 ] - screen( arc[ i - 1 ] )[ 1 ] ) );

	// the pointer turns from one pose to the other, about the axis
	function sweep( from, to, at, until, trail ) {

		const duration = ( until - at ) / PIECES;

		for ( let k = 1; k <= PIECES; k ++ ) {

			const i = ( from + ( to - from ) * k / PIECES ) * PIECES * 2, [ x2, y2 ] = screen( arc[ i ] ), t = at + ( k - 1 ) * duration;

			tl.to( '#pointer', { attr: { x2, y2 }, duration, ease: 'none' }, t );
			if ( trail ) tl.to( '#arc', { attr: { 'stroke-dasharray': `${ ( drawn[ i ] / drawn.at( - 1 ) ).toFixed( 4 ) } 2` }, duration, ease: 'none' }, t );

		}

	}

	const single = d.cue( 'a single turn' ), stored = d.cue( 'the axis, and' ), far = d.cue( 'how far' ), combining = d.cue( 'Combining' ), blending = d.cue( 'And blending' ), shortest = d.cue( 'follows the shortest' ), needs = d.cue( 'which is what' );

	// the four numbers, alone
	tl.to( '#euler, #misnamed, #named, #arc, .step', { opacity: 0, duration: 0.3 }, 0.6 );
	tl.pulse( '.cell', d.cue( 'four numbers' ), { amount: 1.06 } );

	// one turn about one axis
	sweep( 1, 0, single - 1.6, single - 0.9, false );
	tl.set( '#arc', { attr: { 'stroke-dasharray': '0 2' }, opacity: 1 }, single - 0.2 );
	sweep( 0, 1, single, single + 1.2, true );
	tl.pulse( '#axis', d.cue( 'a single axis' ) + 0.2, { amount: 1.08 } );
	tl.pulse( '#cell0, #cell1, #cell2', stored, { amount: 1.08 } );
	tl.pulse( '#axis', stored, { amount: 1.08 } );
	tl.pulse( '#cell3', far + 0.2, { amount: 1.08 } );
	tl.pulse( '.cell', d.cue( 'nothing can lock' ), { amount: 1.05 } );

	// two rotations, one product
	tl.to( '.cell, #arc', { opacity: 0, duration: 0.3 }, combining - 0.2 );
	tl.fromTo( '#product', { opacity: 0 }, { opacity: 1, duration: 0.3 }, combining );
	sweep( 1, 0, combining + 0.3, combining + 1.2, false );
	tl.to( '#product', { opacity: 0, duration: 0.3 }, blending - 0.3 );
	tl.to( '.cell', { opacity: 1, duration: 0.3 }, blending );

	// the poses between, by slerp: even steps along the arc
	tl.set( '#arc', { attr: { 'stroke-dasharray': '0 2' }, opacity: 1 }, shortest - 0.2 );
	sweep( 0, 1, shortest, needs, true );

	for ( let k = 1; k < DOTS; k ++ ) tl.to( '#step' + k, { opacity: 1, duration: 0.15 }, shortest + ( needs - shortest ) * k / DOTS );

	tl.to( '#named', { opacity: 1, duration: 0.3 }, needs );

	// and by the Euler angles: back to the first picture
	tl.to( '#euler, #misnamed', { opacity: 1, duration: 0.4 }, d.cue( 'You edit' ) + 0.2 );

}
