// Reflection probes: a room from above, the cube map of a probe at its centre, the wrong spot a plain lookup finds for a reflection off the fridge, and box projection finding the right one.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';
import { along, fire, hitBox, normalize, ray, reflect, walls } from './_room.js';

const ROOM = [ 260, 262, 1660, 838 ], TH = 24;
const FRIDGE = [ 260, 600, 340, 760 ];
const WINDOW = [ 880, 1120 ], DOOR = [ 1200, 1400 ]; // on the north and the south wall (x)
const PROBE = [ 960, 550 ], S = 90, FACE = 18, TEXELS = 18; // the cube map: half its size, the depth of a face, texels per face

const WALL = { north: '#4a78b8', east: '#3f9a8f', south: '#7a5ab0', west: '#8a7a66' }, GLASS = '#cfe8ff', WOOD = '#e3c58f', STEEL = '#c9d1d9';

function wall( [ x, y ] ) {

	if ( y <= ROOM[ 1 ] + 0.5 ) return x >= WINDOW[ 0 ] && x <= WINDOW[ 1 ] ? GLASS : WALL.north;
	if ( y >= ROOM[ 3 ] - 0.5 ) return x >= DOOR[ 0 ] && x <= DOOR[ 1 ] ? WOOD : WALL.south;

	return x <= ROOM[ 0 ] + 0.5 ? WALL.west : WALL.east;

}

// what the probe sees in a direction: the fridge if it is in the way, the walls otherwise
function seen( o, dir ) {

	const tRoom = hitBox( o, dir, ROOM ), tFridge = hitBox( o, dir, FRIDGE );

	return tFridge < tRoom ? STEEL : wall( along( o, dir, tRoom ) );

}

export default function ( d ) {

	// the reflection off the front of the fridge, and the two lookups
	const P = [ FRIDGE[ 2 ], 680 ], NORMAL = [ 1, 0 ], CAMERA = [ 505, 785 ];
	const D = normalize( [ P[ 0 ] - CAMERA[ 0 ], P[ 1 ] - CAMERA[ 1 ] ] ), R = reflect( D, NORMAL );
	const hit = along( P, R, hitBox( P, R, ROOM ) ); // where the reflected ray hits the box: the true spot
	const far = along( PROBE, R, hitBox( PROBE, R, ROOM ) ); // what the cube map holds in the direction R
	const fixed = normalize( [ hit[ 0 ] - PROBE[ 0 ], hit[ 1 ] - PROBE[ 1 ] ] ); // the direction of the corrected lookup
	const found = along( PROBE, fixed, hitBox( PROBE, fixed, ROOM ) );
	const texel = ( dir ) => along( PROBE, dir, ( S + FACE / 2 ) / Math.max( Math.abs( dir[ 0 ] ), Math.abs( dir[ 1 ] ) ) );

	if ( Math.hypot( found[ 0 ] - hit[ 0 ], found[ 1 ] - hit[ 1 ] ) > 1e-6 || Math.abs( far[ 0 ] - hit[ 0 ] ) < 200 || far[ 1 ] !== hit[ 1 ] ) throw new Error( 'refl-1: the lookups are not where the picture needs them.' );

	const head = ( id, content, fill = C.ink ) => text( ROOM[ 0 ] - TH, 206, content, { id, size: 34, weight: 700, fill } );

	// the room
	d.add(
		walls( ROOM, TH, wall ),
		rect( FRIDGE[ 0 ], FRIDGE[ 1 ], FRIDGE[ 2 ] - FRIDGE[ 0 ], FRIDGE[ 3 ] - FRIDGE[ 1 ], { fill: '#3b424b' } ),
		rect( FRIDGE[ 2 ] - 8, FRIDGE[ 1 ], 8, FRIDGE[ 3 ] - FRIDGE[ 1 ], { fill: STEEL } ),
		text( FRIDGE[ 0 ] + 10, FRIDGE[ 3 ] + 38, 'Fridge', { size: 26, fill: C.dim } ),
		text( WINDOW[ 1 ] - 8, ROOM[ 1 ] + 36, 'Window', { size: 24, fill: C.dim, anchor: 'end' } ),
		text( ( DOOR[ 0 ] + DOOR[ 1 ] ) / 2, ROOM[ 3 ] - 16, 'Door', { size: 24, fill: C.dim, anchor: 'middle' } ),
		head( 'h0', 'Reflection probe' ), head( 'h1', 'Right at one point', C.warn ), head( 'h2', 'Box projection', C.sun ),
	);

	// the cube map: four faces around the probe, each texel the colour of what the probe sees through it
	const faces = [[ 1, 0, 0, - 1 ], [ 0, 1, 1, 0 ], [ - 1, 0, 0, 1 ], [ 0, - 1, - 1, 0 ]].map( ( [ ux, uy, nx, ny ], f ) => Array.from( { length: TEXELS }, ( _, k ) => {

		const u = ( ( k + 0.5 ) / TEXELS * 2 - 1 ) * S, w = S * 2 / TEXELS, dir = [ ux * u + nx * S, uy * u + ny * S ];
		const cx = PROBE[ 0 ] + ux * u + nx * ( S + FACE / 2 ), cy = PROBE[ 1 ] + uy * u + ny * ( S + FACE / 2 );
		const sx = Math.abs( ux ) * w + Math.abs( nx ) * FACE, sy = Math.abs( uy ) * w + Math.abs( ny ) * FACE;

		return rect( cx - sx / 2, cy - sy / 2, sx + 0.4, sy + 0.4, { fill: seen( PROBE, dir ), cls: `face${ f }` } );

	} ) );

	d.add(
		[[ 1, 1 ], [ 1, - 1 ], [ - 1, 1 ], [ - 1, - 1 ]].map( ( dir ) => line( ...PROBE, ...along( PROBE, dir, hitBox( PROBE, dir, ROOM ) ), { stroke: C.faint, sw: 2, draw: true, cls: 'frustum' } ) ),
		faces,
		text( PROBE[ 0 ], PROBE[ 1 ] + S + FACE + 34, 'Cube map', { id: 'cube', size: 28, anchor: 'middle' } ),
	);

	// the plain lookup: the direction R, as if from the probe
	d.add( group( 'plain', [
		line( ...PROBE, ...far, { stroke: C.warn, sw: 4, dash: '14 12' } ),
		circle( ...texel( R ), 9, { fill: C.ground, stroke: C.warn, sw: 4 } ),
		text( ...along( along( PROBE, R, 190 ), [ - R[ 1 ], R[ 0 ] ], 34 ), 'R', { size: 28, weight: 700, mono: true, fill: C.warn, anchor: 'middle' } ),
		text( 1196, 452, 'As if infinitely far', { size: 28, fill: C.warn } ),
		circle( ...far, 15, { fill: C.ground, stroke: C.warn, sw: 5 } ),
	] ) );

	d.add( group( 'error', [
		path( `M ${ hit[ 0 ] } 228 L ${ hit[ 0 ] } 212 M ${ far[ 0 ] } 228 L ${ far[ 0 ] } 212 M ${ hit[ 0 ] } 220 L ${ far[ 0 ] } 220`, { stroke: C.warn, sw: 4 } ),
		text( ( hit[ 0 ] + far[ 0 ] ) / 2, 204, 'Error', { size: 28, weight: 700, fill: C.warn, anchor: 'middle' } ),
	] ) );

	// the box, and the camera, its view ray and the reflected ray
	d.add(
		path( `M ${ ROOM[ 0 ] } ${ ROOM[ 1 ] } H ${ ROOM[ 2 ] } V ${ ROOM[ 3 ] } H ${ ROOM[ 0 ] } Z`, { id: 'box', stroke: C.sun, sw: 6, draw: true } ),
		group( 'camera', [
			group( undefined, [ rect( CAMERA[ 0 ] - 22, CAMERA[ 1 ] - 15, 34, 30, { fill: C.ink, rx: 5 } ), rect( CAMERA[ 0 ] + 12, CAMERA[ 1 ] - 8, 10, 16, { fill: C.ink } ) ], { transform: `rotate(${ ( Math.atan2( D[ 1 ], D[ 0 ] ) * 180 / Math.PI ).toFixed( 2 ) } ${ CAMERA[ 0 ] } ${ CAMERA[ 1 ] })` } ),
			text( CAMERA[ 0 ] + 40, CAMERA[ 1 ] + 10, 'Camera', { size: 26, fill: C.dim } ),
		] ),
		ray( along( CAMERA, D, 34 ), P, { id: 'view', stroke: C.ink } ),
		line( ...P, ...hit, { id: 'thin', stroke: C.bounce, sw: 2, opacity: 0.6 } ),
		ray( along( P, R, 150 ), hit, { id: 'extend', stroke: C.bounce, sw: 5 } ),
		ray( P, along( P, R, 150 ), { id: 'reflected', stroke: C.bounce, sw: 5 } ),
		text( ...along( along( P, R, 90 ), [ R[ 1 ], - R[ 0 ] ], 20 ), 'R', { id: 'r', size: 28, weight: 700, mono: true, fill: C.bounce, anchor: 'middle' } ),
		circle( ...P, 9, { id: 'point', fill: C.ink } ),
		circle( ...hit, 15, { id: 'true', fill: C.ground, stroke: C.ink, sw: 5 } ),
	);

	// the corrected lookup: from the probe to the hit on the box
	d.add(
		ray( PROBE, along( PROBE, fixed, hitBox( PROBE, fixed, ROOM ) - 15 ), { id: 'lookup', stroke: C.good, sw: 5 } ),
		circle( ...texel( fixed ), 9, { id: 'texel', fill: C.ground, stroke: C.good, sw: 4 } ),
		circle( ...hit, 10, { id: 'hit', fill: C.sun } ),
		text( hit[ 0 ] + 34, hit[ 1 ] + 100, 'Hit on the box', { id: 'hit-label', size: 28, fill: C.sun } ),
		group( 'tick', [
			path( `M ${ hit[ 0 ] - 66 } 198 l 11 12 l 20 -26`, { stroke: C.good, sw: 6 } ),
			text( hit[ 0 ] - 22, 210, 'Lines up', { size: 30, weight: 700, fill: C.good } ),
		] ),
		circle( ...PROBE, 9, { id: 'probe', fill: C.sun } ),
		text( PROBE[ 0 ] + S + FACE + 14, PROBE[ 1 ] + 56, 'Probe', { id: 'probe-label', size: 28, fill: C.sun } ),
	);

	const tPicture = d.cue( 'a picture of the room' ), tCube = d.cue( 'a cube map' ), tOwn = d.cue( 'On its own' ), tActs = d.cue( 'because it acts' ), tFar = d.cue( 'infinitely far away' );
	const tBox = d.cue( 'Box projection fixes' ), tGive = d.cue( 'We give the probe a box' ), tHit = d.cue( 'find where' ), tLook = d.cue( 'look the cube map up' ), tNow = d.cue( 'Now the reflections' );

	// the probe and its cube map
	d.tl.show( '#probe', 0.2, { scale: 0 } ).show( '#probe-label', 0.3 );
	d.tl.draw( '.frustum', tPicture, { duration: 0.5 } );
	faces.forEach( ( _, f ) => d.tl.show( `.face${ f }`, tPicture + 0.4 + f * 0.45, { duration: 0.25, stagger: 0.03 } ) );
	d.tl.show( '#cube', tCube );

	// a reflection away from the probe, and what a plain lookup finds for it
	d.tl.hide( '.frustum', tOwn ).hide( '#h0', tOwn ).show( '#h1', tOwn + 0.3 ).show( '#camera', tOwn );
	fire( d.tl, 'view', tOwn + 0.3 );
	d.tl.show( '#point', tOwn + 0.8, { scale: 0 } );
	fire( d.tl, 'reflected', tOwn + 0.9, 0.4 );
	d.tl.show( '#r', tOwn + 1.2 ).show( '#thin', tOwn + 1.3 ).show( '#true', tOwn + 1.6, { scale: 0 } );
	d.tl.show( '#plain', tActs ).show( '#error', tFar + 0.5 );

	// box projection
	d.tl.hide( '#h1', tBox ).show( '#h2', tBox + 0.3 ).to( '#plain', { opacity: 0.4, duration: 0.4 }, tBox );
	d.tl.draw( '#box', tGive, { duration: 1.2 } );
	fire( d.tl, 'extend', tHit, 0.8 );
	d.tl.show( '#hit', tHit + 0.8, { scale: 0 } ).show( '#hit-label', tHit + 0.9 );
	fire( d.tl, 'lookup', tLook, 0.7 );
	d.tl.show( '#texel', tLook + 0.3, { scale: 0 } );

	// the reflections line up
	d.tl.hide( '#plain', tNow ).hide( '#error', tNow ).show( '#tick', tNow + 0.4 ).pulse( '#hit', tNow + 0.5, { amount: 1.6 } );

}
