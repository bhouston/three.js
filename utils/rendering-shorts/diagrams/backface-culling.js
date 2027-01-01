// An icosahedron that turns, in an orthographic view. The corners of each triangle are listed counter-clockwise seen
// from outside; projected to the screen, the sign of the area they enclose tells front from back. The triangles that
// face away are shown through the shell and dropped, one triangle is followed with its corners numbered from the front
// to the back, its signed area on a bar, and last the test is inverted, which leaves the inside of the shell.
// Every pose is computed, and the winding of a triangle on the screen is checked against where its normal points.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const PHI = ( 1 + Math.sqrt( 5 ) ) / 2, O = [ 540, 850 ], R = 285, TILT = 0.38, LIGHT = [ - 0.45, 0.6, 0.66 ];

const rotateX = ( [ x, y, z ], a ) => [ x, y * Math.cos( a ) - z * Math.sin( a ), y * Math.sin( a ) + z * Math.cos( a ) ];
const rotateY = ( [ x, y, z ], a ) => [ x * Math.cos( a ) + z * Math.sin( a ), y, - x * Math.sin( a ) + z * Math.cos( a ) ];
const rotateZ = ( [ x, y, z ], a ) => [ x * Math.cos( a ) - y * Math.sin( a ), x * Math.sin( a ) + y * Math.cos( a ), z ];
const sub = ( a, b ) => a.map( ( v, k ) => v - b[ k ] ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );

// the icosahedron, a little off its axes, on a sphere of radius one
const VERTICES = [ - 1, 1 ].flatMap( ( s ) => [ - 1, 1 ].flatMap( ( t ) => [[ 0, s, t * PHI ], [ s, t * PHI, 0 ], [ t * PHI, 0, s ]] ) ).map( ( v ) => rotateX( rotateZ( unit( v ), 0.35 ), 0.5 ) );
const FACES = [];

for ( let i = 0; i < 12; i ++ ) for ( let j = i + 1; j < 12; j ++ ) for ( let k = j + 1; k < 12; k ++ ) {

	const [ a, b, c ] = [ VERTICES[ i ], VERTICES[ j ], VERTICES[ k ] ];

	if ( [[ a, b ], [ b, c ], [ c, a ]].some( ( [ p, q ] ) => Math.hypot( ...sub( p, q ) ) > 1.06 ) ) continue;

	// counter-clockwise seen from outside: the normal of the corners in this order points away from the centre
	FACES.push( dot( cross( sub( b, a ), sub( c, a ) ), a ) > 0 ? [ i, j, k ] : [ i, k, j ] );

}

if ( FACES.length !== 20 ) throw new Error( 'backface-culling: the icosahedron does not have twenty triangles.' );

// The shape turned by `degrees` about the vertical and seen a little from above: every triangle on the screen, with twice
// its signed area (positive: its corners run counter-clockwise) and whether its normal points to the viewer.
function pose( degrees ) {

	const vertices = VERTICES.map( ( v ) => rotateX( rotateY( v, degrees * Math.PI / 180 ), TILT ) );

	return FACES.map( ( face ) => {

		const [ a, b, c ] = face.map( ( i ) => vertices[ i ] ), normal = unit( cross( sub( b, a ), sub( c, a ) ) );
		const area = ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( c[ 0 ] - a[ 0 ] ), front = normal[ 2 ] > 0;

		if ( Math.abs( normal[ 2 ] ) > 1e-9 && ( area > 0 ) !== front ) throw new Error( 'backface-culling: the winding on the screen does not tell front from back.' );

		return { points: [ a, b, c ].map( ( [ x, y ] ) => [ O[ 0 ] + R * x, O[ 1 ] - R * y ] ), area, front, shade: dot( normal, unit( LIGHT ) ) };

	} );

}

const rgb = ( hex ) => [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) );
const blend = ( a, b, t ) => `rgb(${ a.map( ( v, k ) => Math.round( v + ( b[ k ] - v ) * Math.min( 1, Math.max( 0, t ) ) ) ).join( ',' ) })`;

// A value that goes in straight lines through [ time, value ] stops.
const ramp = ( stops ) => Object.assign( ( t ) => {

	if ( t <= stops[ 0 ][ 0 ] ) return stops[ 0 ][ 1 ];

	for ( let i = 1; i < stops.length; i ++ ) if ( t <= stops[ i ][ 0 ] ) return stops[ i - 1 ][ 1 ] + ( stops[ i ][ 1 ] - stops[ i - 1 ][ 1 ] ) * ( t - stops[ i - 1 ][ 0 ] ) / ( stops[ i ][ 0 ] - stops[ i - 1 ][ 0 ] );

	return stops.at( - 1 )[ 1 ];

}, { stops } );

export default function ( d ) {

	const { tl } = d, n = ( v ) => + v.toFixed( 1 ), list = ( points ) => points.map( ( p ) => `${ n( p[ 0 ] ) },${ n( p[ 1 ] ) }` ).join( ' ' );
	const away = d.cue( 'face away' ), skip = d.cue( 'can skip' ), trick = d.cue( 'The trick' ), corners = d.cue( 'List each' ), ccw = d.cue( 'counter-clockwise as' ), project = d.cue( 'Project it' );
	const still = d.cue( 'If the corners' ), now = d.cue( 'If they now' ), back = d.cue( 'its back' ), thrown = d.cue( 'thrown away' ), winding = d.cue( 'That is winding' ), wrong = d.cue( 'Get it wrong' );

	// what changes with time: the turn, and how much of each layer is seen
	const turn = ramp( [[ 0, 0 ], [ corners, 95 ], [ now, 118 ], [ back + 0.4, 298 ], [ d.end, 360 ]] );
	const frontFill = ramp( [[ 0.5, 1 ], [ 0.9, 0.15 ], [ skip + 0.6, 0.15 ], [ skip + 1.3, 1 ], [ trick - 0.1, 1 ], [ trick + 0.3, 0.4 ], [ now - 0.1, 0.4 ], [ now + 0.3, 0.12 ], [ thrown + 0.4, 0.12 ], [ thrown + 1.2, 1 ]] );
	const frontShown = ramp( [[ wrong + 0.2, 1 ], [ wrong + 0.5, 0 ], [ d.end - 0.5, 0 ], [ d.end - 0.1, 1 ]] );
	const backShown = ramp( [[ 0.5, 0 ], [ 0.9, 1 ], [ skip, 1 ], [ skip + 0.7, 0 ], [ wrong + 0.2, 0 ], [ wrong + 0.5, 1 ], [ d.end - 0.5, 1 ], [ d.end - 0.1, 0 ]] );
	const marked = ramp( [[ trick - 0.1, 0 ], [ trick + 0.3, 1 ], [ thrown, 1 ], [ thrown + 0.5, 0 ]] );
	const numbered = ramp( [[ corners, 0 ], [ corners + 0.3, 1 ], [ thrown, 1 ], [ thrown + 0.5, 0 ]] );
	const arrowed = ramp( [[ ccw, 0 ], [ ccw + 0.3, 1 ], [ thrown, 1 ], [ thrown + 0.5, 0 ]] );

	// the keyframes: every stop of the above, and enough between them that a tween between two poses is close to the turn
	const stops = [ ...new Set( [ turn, frontFill, frontShown, backShown, marked, numbered, arrowed ].flatMap( ( value ) => value.stops.map( ( stop ) => + stop[ 0 ].toFixed( 3 ) ) ) ) ].sort( ( a, b ) => a - b ), times = [ 0 ];

	for ( const stop of stops ) {

		const from = times.at( - 1 ), pieces = Math.max( 1, Math.ceil( ( turn( stop ) - turn( from ) ) / 5 ), Math.ceil( ( stop - from ) / 0.45 ) );
		for ( let i = 1; i <= pieces && stop > from; i ++ ) times.push( from + ( stop - from ) * i / pieces );

	}

	const poses = times.map( ( t ) => pose( turn( t ) ) ), largest = Math.max( ...poses.flat().map( ( face ) => Math.abs( face.area ) ) );

	// half of the triangles face away, in every pose
	if ( poses.some( ( faces ) => faces.filter( ( face ) => face.front ).length !== FACES.length / 2 ) ) throw new Error( 'backface-culling: it is not half of the triangles that face away.' );

	// the triangle that is followed: large and toward the viewer while it is described, and away after the turn
	const at = ( t ) => poses[ times.findIndex( ( time ) => time >= t - 1e-9 ) ];
	const worth = ( i ) => Math.min( at( corners )[ i ].area, at( project )[ i ].area, at( now )[ i ].area, - at( back + 0.4 )[ i ].area );
	const T = FACES.map( ( _, i ) => i ).reduce( ( best, i ) => worth( i ) > worth( best ) ? i : best );

	if ( worth( T ) < 0.4 * largest ) throw new Error( 'backface-culling: no triangle goes from the front to the back.' );

	// how a triangle is drawn in a pose
	const sun = rgb( C.sun ), warn = rgb( C.warn ), white = [ 255, 255, 255 ];
	const outer = ( face ) => blend( sun.map( ( v, k ) => v + ( white[ k ] - v ) * 0.12 ), sun.map( ( v, k ) => v + ( white[ k ] - v ) * 0.85 ), 0.1 + 0.9 * face.shade );
	const inner = ( face ) => blend( warn, warn.map( ( v, k ) => v + ( white[ k ] - v ) * 0.75 ), 0.15 - 0.85 * face.shade );
	const centre = ( face ) => [ 0, 1 ].map( ( k ) => ( face.points[ 0 ][ k ] + face.points[ 1 ][ k ] + face.points[ 2 ][ k ] ) / 3 );
	const BAR = { x: 665, half: 300, y: 1158, h: 36 }, length = ( face ) => face.area / largest * BAR.half;

	const state = ( k ) => {

		const t = times[ k ], faces = poses[ k ], followed = faces[ T ], [ cx, cy ] = centre( followed ), all = {};

		faces.forEach( ( face, i ) => {

			all[ '#b' + i ] = { attr: { points: list( face.points ) }, fill: inner( face ), opacity: face.front ? 0 : backShown( t ) };
			all[ '#f' + i ] = { attr: { points: list( face.points ) }, fill: outer( face ), opacity: face.front ? frontShown( t ) : 0, fillOpacity: frontFill( t ) };

		} );

		all[ '#hlB' ] = { attr: { points: list( followed.points ) }, opacity: followed.front ? 0 : marked( t ) };
		all[ '#hlF' ] = { attr: { points: list( followed.points ) }, opacity: followed.front ? marked( t ) : 0 };
		followed.points.forEach( ( p, i ) => all[ '#c' + i ] = { x: n( p[ 0 ] ), y: n( p[ 1 ] ), opacity: numbered( t ) } );
		all[ '#ccw' ] = { x: n( cx ), y: n( cy ), opacity: followed.front ? arrowed( t ) : 0 };
		all[ '#cw' ] = { x: n( cx ), y: n( cy ), opacity: followed.front ? 0 : arrowed( t ) };
		all[ '#bar' ] = { attr: { x: n( BAR.x + Math.min( 0, length( followed ) ) ), width: n( Math.abs( length( followed ) ) ) }, fill: followed.area > 0 ? C.good : C.warn };

		return all;

	};

	// an arrow that goes round, counter-clockwise
	const LAST = 310 * Math.PI / 180, round = Array.from( { length: 28 }, ( _, i ) => 40 * Math.PI / 180 + ( LAST - 40 * Math.PI / 180 ) * i / 27 ).map( ( a ) => [ 34 * Math.cos( a ), - 34 * Math.sin( a ) ] );
	const [ ex, ey ] = round.at( - 1 ), ahead = [ - Math.sin( LAST ), - Math.cos( LAST ) ];
	const glyph = [
		path( 'M ' + round.map( ( p ) => `${ n( p[ 0 ] ) } ${ n( p[ 1 ] ) }` ).join( ' L ' ), { stroke: C.ground, sw: 9 } ),
		polygon( [[ ex + ahead[ 0 ] * 26, ey + ahead[ 1 ] * 26 ], [ ex - ahead[ 1 ] * 18, ey + ahead[ 0 ] * 18 ], [ ex + ahead[ 1 ] * 18, ey - ahead[ 0 ] * 18 ]], { fill: C.ground } ),
	];

	const first = state( 0 ), shape = ( id, opts ) => `<polygon id="${ id }" points="${ first[ '#' + id ].attr.points }" opacity="${ first[ '#' + id ].opacity }" stroke-linejoin="round" ${ opts } />`;

	d.add(
		FACES.map( ( _, i ) => shape( 'b' + i, `fill="${ first[ '#b' + i ].fill }" stroke="${ C.warn }" stroke-width="5"` ) ),
		shape( 'hlB', `fill="${ C.warn }" stroke="${ C.ink }" stroke-width="6"` ),
		FACES.map( ( _, i ) => shape( 'f' + i, `fill="${ first[ '#f' + i ].fill }" stroke="${ C.ink }" stroke-width="5"` ) ),
		shape( 'hlF', `fill="${ C.good }" stroke="${ C.ink }" stroke-width="6"` ),
		group( 'ccw', glyph ), group( 'cw', group( null, glyph, { transform: 'scale(-1,1)' } ) ),
		[ 0, 1, 2 ].map( ( i ) => group( 'c' + i, [ circle( 0, 0, 28, { fill: C.ground, stroke: C.ink, sw: 5 } ), text( 0, 14, i, { size: 40, weight: 700, mono: true, anchor: 'middle' } ) ] ) ),

		// the signed area of the triangle that is followed
		group( 'area', [
			text( 90, BAR.y + 32, 'signed area', { size: 40, weight: 700 } ),
			rect( BAR.x - BAR.half, BAR.y, BAR.half * 2, BAR.h, { fill: C.panel, stroke: C.edge, sw: 4 } ),
			rect( BAR.x, BAR.y, 0, BAR.h, { id: 'bar', fill: C.good } ),
			line( BAR.x, BAR.y - 10, BAR.x, BAR.y + BAR.h + 10, { stroke: C.ink, sw: 5 } ),
		] ),

		// what is read out above the shape
		text( 540, 505, `${ FACES.length / 2 } of ${ FACES.length } face away`, { id: 'count', size: 56, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( 540, 505, 'area > 0: front', { id: 'front', size: 56, weight: 700, anchor: 'middle', fill: C.good } ),
		text( 540, 505, 'area < 0: culled', { id: 'culled', size: 56, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( 540, 505, 'winding flipped', { id: 'flipped', size: 56, weight: 700, anchor: 'middle', fill: C.warn } ),
	);

	// from pose to pose; a triangle that is not seen is left where it is, and put in place before it is seen again
	const seen = ( vars ) => vars.opacity === undefined || vars.opacity > 0;

	for ( const [ selector, vars ] of Object.entries( first ) ) if ( vars.x !== undefined ) tl.set( selector, vars, 0 );

	for ( let k = 1, before = first; k < times.length; k ++ ) {

		const after = state( k ), duration = + ( times[ k ] - times[ k - 1 ] ).toFixed( 3 );

		for ( const [ selector, vars ] of Object.entries( after ) ) {

			if ( ! seen( vars ) && ! seen( before[ selector ] ) ) continue;
			if ( ! seen( before[ selector ] ) ) tl.set( selector, before[ selector ], times[ k - 1 ] );

			tl.to( selector, { ...vars, duration, ease: 'none' }, times[ k - 1 ] );

		}

		before = after;

	}

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '#area, #count, #front, #culled, #flipped', { opacity: 0 }, 0 );
	on( '#count', away );
	off( '#count', trick - 0.3 );
	on( '#area', project );
	on( '#front', still + 1 );
	off( '#front', now );
	on( '#culled', back );
	off( '#culled, #area', winding - 0.2 );
	on( '#flipped', wrong + 0.5 );
	off( '#flipped', d.end - 0.5 );

}
