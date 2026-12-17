// A gimbal in an orthographic view: three nested rings, one a rotation (yaw about the vertical, then pitch, then roll),
// carrying a paper plane, with the three angles in fields under it as an editor shows them. Every ring, pivot and the
// plane are computed from the three angles as R = Ry( yaw ) Rx( -pitch ) Rz( roll ). The other order of the same angles
// and the alignment of the yaw and roll axes at a pitch of ninety degrees are computed too, and checked.

import { C, group, path, rect, text } from '../shared/draw.js';

const CENTER = [ 540, 815 ], RINGS = [ 270, 225, 180 ], PIN = 34; // the radii of the yaw, pitch and roll rings, in pixels
const AZIMUTH = - 25, ELEVATION = 28; // where the camera is, in degrees
const HERO = [ 40, 20, 45 ], LOCK = 90, TURN = - 30, STEP = 5; // yaw, pitch and roll in degrees; a turn is tweened in pieces of STEP
const SEGMENTS = 40;

const rad = ( deg ) => deg * Math.PI / 180;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];

// rotations, as rows
const Rx = ( deg ) => [[ 1, 0, 0 ], [ 0, Math.cos( rad( deg ) ), - Math.sin( rad( deg ) ) ], [ 0, Math.sin( rad( deg ) ), Math.cos( rad( deg ) ) ]];
const Ry = ( deg ) => [[ Math.cos( rad( deg ) ), 0, Math.sin( rad( deg ) ) ], [ 0, 1, 0 ], [ - Math.sin( rad( deg ) ), 0, Math.cos( rad( deg ) ) ]];
const Rz = ( deg ) => [[ Math.cos( rad( deg ) ), - Math.sin( rad( deg ) ), 0 ], [ Math.sin( rad( deg ) ), Math.cos( rad( deg ) ), 0 ], [ 0, 0, 1 ]];
const mul = ( a, b ) => a.map( ( row ) => [ 0, 1, 2 ].map( ( j ) => row[ 0 ] * b[ 0 ][ j ] + row[ 1 ] * b[ 1 ][ j ] + row[ 2 ] * b[ 2 ][ j ] ) );
const turn = ( m, p ) => m.map( ( row ) => dot( row, p ) );

// the camera: orthographic
const TOWARD = [ Math.sin( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ), Math.sin( rad( ELEVATION ) ), Math.cos( rad( AZIMUTH ) ) * Math.cos( rad( ELEVATION ) ) ];
const RIGHT = [ Math.cos( rad( AZIMUTH ) ), 0, - Math.sin( rad( AZIMUTH ) ) ], UP = cross( TOWARD, RIGHT );
const screen = ( p ) => `${ ( CENTER[ 0 ] + dot( p, RIGHT ) ).toFixed( 1 ) } ${ ( CENTER[ 1 ] - dot( p, UP ) ).toFixed( 1 ) }`;

// the plane, with its nose along z and its fin along y
const WING = [[ 0, 0, 150 ], [ 100, 0, - 110 ], [ 0, 0, - 70 ], [ - 100, 0, - 110 ]], FIN = [[ 0, 0, 10 ], [ 0, 75, - 110 ], [ 0, 0, - 80 ]];
const shape = ( m, points ) => 'M ' + points.map( ( p ) => screen( turn( m, p ) ) ).join( ' L ' ) + ' Z';

// The three frames of a pose: after the yaw, after the pitch, after the roll.
function frames( [ yaw, pitch, roll ] ) {

	const first = Ry( yaw ), second = mul( first, Rx( - pitch ) ), third = mul( second, Rz( roll ) );

	return [ first, second, third ];

}

// Everything that moves, for one pose.
function pose( angles ) {

	const [ first, second, third ] = frames( angles ), circle = ( m, point ) => {

		const points = [];

		for ( let i = 0; i < SEGMENTS; i ++ ) points.push( screen( turn( m, point( Math.cos( i / SEGMENTS * 2 * Math.PI ), Math.sin( i / SEGMENTS * 2 * Math.PI ) ) ) ) );

		return 'M ' + points.join( ' L ' ) + ' Z';

	};

	const pins = ( m, axis, from, to ) => [ 1, - 1 ].map( ( side ) => `M ${ screen( turn( m, axis.map( ( v ) => v * side * from ) ) ) } L ${ screen( turn( m, axis.map( ( v ) => v * side * to ) ) ) }` ).join( ' ' );

	return {
		ring0: circle( first, ( c, s ) => [ RINGS[ 0 ] * c, RINGS[ 0 ] * s, 0 ] ),
		ring1: circle( second, ( c, s ) => [ RINGS[ 1 ] * c, 0, RINGS[ 1 ] * s ] ),
		ring2: circle( third, ( c, s ) => [ 0, RINGS[ 2 ] * c, RINGS[ 2 ] * s ] ),
		pin1: pins( first, [ 1, 0, 0 ], RINGS[ 1 ], RINGS[ 0 ] ), // the pitch axis, held by the yaw ring
		pin2: pins( second, [ 0, 0, 1 ], RINGS[ 2 ], RINGS[ 1 ] ), // the roll axis, held by the pitch ring
		wing: shape( third, WING ), fin: shape( third, FIN ),
	};

}

export default function ( d ) {

	const { tl } = d, hero = pose( HERO ), colors = [ C.sun, C.warn, C.good ], names = [ 'yaw', 'pitch', 'roll' ];

	// the same three angles, applied in the other order
	const [ , , ordered ] = frames( HERO ), other = mul( mul( Rz( HERO[ 2 ] ), Rx( - HERO[ 1 ] ) ), Ry( HERO[ 0 ] ) );
	const apart = Math.acos( ( ordered.reduce( ( sum, row, i ) => sum + dot( row, other[ i ] ), 0 ) - 1 ) / 2 ) * 180 / Math.PI;

	if ( apart < 20 ) throw new Error( 'euler-angles: the other order does not give a clearly different pose.' );

	// at ninety degrees the roll axis is the yaw axis, and a turn of one is undone by a turn of the other
	const locked = [ HERO[ 0 ], LOCK, HERO[ 2 ] ], yawed = [ HERO[ 0 ] + TURN, LOCK, HERO[ 2 ] ], undone = [ HERO[ 0 ] + TURN, LOCK, HERO[ 2 ] - TURN ];

	if ( Math.abs( dot( turn( frames( locked )[ 1 ], [ 0, 0, 1 ] ), [ 0, 1, 0 ] ) ) < 1 - 1e-12 ) throw new Error( 'euler-angles: the yaw and roll axes do not line up at ninety degrees.' );
	if ( Math.abs( dot( turn( frames( HERO )[ 1 ], [ 0, 0, 1 ] ), [ 0, 1, 0 ] ) ) > 0.9 ) throw new Error( 'euler-angles: the axes are lined up before the lock.' );
	if ( frames( undone )[ 2 ].some( ( row, i ) => row.some( ( v, j ) => Math.abs( v - frames( locked )[ 2 ][ i ][ j ] ) > 1e-12 ) ) ) throw new Error( 'euler-angles: in the lock, yaw and roll are not the same turn.' );

	const ring = ( id, i, opts = {} ) => path( hero[ id ], { id, stroke: colors[ i ], sw: 9, ...opts } );
	const plate = ( id, x, y, label ) => group( id, [ rect( x - 170, y - 52, 340, 76, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ), text( x, y, label, { size: 44, weight: 700, anchor: 'middle' } ) ] );
	const top = CENTER[ 1 ] - dot( [ 0, RINGS[ 0 ] + PIN, 0 ], UP ), bottom = CENTER[ 1 ] + dot( [ 0, RINGS[ 0 ] + PIN, 0 ], UP ), rim = dot( [ 0, RINGS[ 0 ], 0 ], UP );

	d.add(
		group( 'gimbal', [
			path( `M ${ CENTER[ 0 ] } ${ top.toFixed( 1 ) } V ${ ( CENTER[ 1 ] - rim ).toFixed( 1 ) } M ${ CENTER[ 0 ] } ${ ( CENTER[ 1 ] + rim ).toFixed( 1 ) } V ${ bottom.toFixed( 1 ) }`, { stroke: colors[ 0 ], sw: 14 } ), // the yaw axis
			ring( 'ring0', 0 ), ring( 'pin1', 1, { sw: 14 } ), ring( 'ring1', 1 ), ring( 'pin2', 2, { sw: 14 } ), ring( 'ring2', 2 ),
		] ),
		path( hero.wing, { id: 'wing', fill: C.ink, stroke: C.ground, sw: 4 } ),
		path( hero.fin, { id: 'fin', fill: C.dim, stroke: C.ground, sw: 4 } ),
		group( 'ghost', [ path( shape( other, WING ), { stroke: C.warn, sw: 7, fill: C.warn, 'fill-opacity': 0.25 } ), path( shape( other, FIN ), { stroke: C.warn, sw: 7, fill: C.warn, 'fill-opacity': 0.25 } ) ] ),
		plate( 'reordered', 790, 500, 'other order' ),
		plate( 'aligned', 790, 500, 'yaw = roll' ),
	);

	// the three angles, as an editor shows them
	d.add( names.map( ( name, i ) => group( 'field' + i, [
		rect( 96 + i * 300, 1124, 288, 76, { fill: C.panel, stroke: colors[ i ], sw: 5, rx: 12 } ),
		text( 116 + i * 300, 1177, name, { size: 40, weight: 700, fill: colors[ i ] } ),
		text( 340 + i * 300, 1179, HERO[ i ], { id: 'angle' + i, size: 48, weight: 700, mono: true, anchor: 'end' } ),
		text( 342 + i * 300, 1179, '°', { size: 48, weight: 700, mono: true } ),
	], { cls: 'field' } ) ) );

	// from one pose to another, through the poses between
	function sweep( from, to, at, until ) {

		const pieces = Math.ceil( Math.max( ...from.map( ( v, i ) => Math.abs( to[ i ] - v ) ) ) / STEP ), duration = ( until - at ) / pieces, go = { duration, ease: 'none' };

		for ( let k = 0; k < pieces; k ++ ) {

			const a0 = from.map( ( v, i ) => v + ( to[ i ] - v ) * k / pieces ), a1 = from.map( ( v, i ) => v + ( to[ i ] - v ) * ( k + 1 ) / pieces ), p0 = pose( a0 ), p1 = pose( a1 ), t = at + k * duration;

			for ( const id of Object.keys( p1 ) ) if ( p0[ id ] !== p1[ id ] ) tl.to( '#' + id, { attr: { d: p1[ id ] }, ...go }, t );
			for ( let i = 0; i < 3; i ++ ) if ( a0[ i ] !== a1[ i ] ) tl.count( '#angle' + i, t, Math.round( a0[ i ] ), Math.round( a1[ i ] ), { duration, ease: 'none' } );

		}

	}

	const about = d.cue( 'Turn about' ), order = d.cue( 'Order matters' ), when = d.cue( 'And when' ), lineUp = d.cue( 'two of the axes' ), lose = d.cue( 'you lose' ), why = d.cue( 'It is why' );

	tl.set( '#ghost, #reordered, #aligned', { opacity: 0 }, 0 );

	tl.pulse( '.field', d.cue( 'three angles' ), { amount: 1.06 } );

	// one turn after another
	sweep( HERO, [ 0, 0, 0 ], about - 0.4, about + 0.4 );
	sweep( [ 0, 0, 0 ], [ HERO[ 0 ], 0, 0 ], d.cue( 'one axis' ), d.cue( 'one axis' ) + 0.6 );
	sweep( [ HERO[ 0 ], 0, 0 ], [ HERO[ 0 ], HERO[ 1 ], 0 ], d.cue( 'a second' ), d.cue( 'a second' ) + 0.6 );
	sweep( [ HERO[ 0 ], HERO[ 1 ], 0 ], HERO, d.cue( 'a third' ), d.cue( 'a third' ) + 0.6 );

	[ 'Yaw,', 'pitch and', 'roll.' ].forEach( ( word, i ) => tl.pulse( '#field' + i, d.cue( word ), { amount: 1.1, duration: 0.4 } ) );
	tl.pulse( '.field', d.cue( 'every editor' ), { amount: 1.06 } );

	// the same angles, in another order
	tl.to( '#gimbal', { opacity: 0.2, duration: 0.3 }, order );
	tl.pulse( '.field', d.cue( 'the same three' ), { amount: 1.06 } );
	tl.to( '#ghost, #reordered', { opacity: 1, duration: 0.3 }, d.cue( 'in a different order' ) );
	tl.to( '#ghost, #reordered', { opacity: 0, duration: 0.3 }, when - 0.3 );
	tl.to( '#gimbal', { opacity: 1, duration: 0.3 }, when - 0.2 );

	// the lock
	sweep( HERO, locked, d.cue( 'the middle rotation' ), d.cue( 'degrees, two' ) + 0.3 );
	tl.to( '#aligned', { opacity: 1, duration: 0.3 }, lineUp + 0.5 );
	sweep( locked, yawed, lose - 0.1, lose + 0.6 );
	sweep( yawed, undone, lose + 0.7, lose + 1.4 );

	// back to the first picture
	tl.to( '#aligned', { opacity: 0, duration: 0.3 }, why );
	sweep( undone, HERO, why + 0.1, d.end - 0.5 );

}
