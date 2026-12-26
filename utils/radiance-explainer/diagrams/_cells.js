// The scene as a grid of cells with a camera in it: which cells a method keeps, and which it needs.

import { SCENE, W, H, inside, trace } from '../shared/flat.js';
import { C, Z, circle, group, polygon, range, rect } from './_flat.js';

export const S = 8, COLS = W / S, ROWS = Math.floor( H / S );
export const EYE = [ 142, 148 ], LOOK = - 1.35, FOV = 0.62;

// The points that the camera sees: { x, y } and the angle of its ray.
export const seen = range( 1200, ( i ) => {

	const a = LOOK + ( i / 1199 - 0.5 ) * 2 * FOV, dx = Math.cos( a ), dy = Math.sin( a );
	const edge = Math.min( dx > 0 ? ( W - EYE[ 0 ] ) / dx : - EYE[ 0 ] / dx, dy > 0 ? ( H - EYE[ 1 ] ) / dy : - EYE[ 1 ] / dy );
	const t = Math.min( trace( SCENE, ...EYE, dx, dy )?.t ?? Infinity, edge ) - 0.01;

	return { x: EYE[ 0 ] + dx * t, y: EYE[ 1 ] + dy * t };

} );

export const solid = ( i, j ) => inside( SCENE, ( i + 0.5 ) * S, ( j + 0.5 ) * S ) !== undefined;

// The cells of cascade n that hold a point the camera sees, as [ i, j ] of its grid.
export const kept = ( n ) => [ ...new Set( seen.map( ( { x, y } ) => Math.floor( x / ( S * 2 ** n ) ) + ',' + Math.floor( y / ( S * 2 ** n ) ) ) ) ].map( ( key ) => key.split( ',' ).map( Number ) );

export const cell = ( [ i, j ], n, opts ) => rect( i * S * 2 ** n * Z + 2, j * S * 2 ** n * Z + 2, S * 2 ** n * Z - 4, S * 2 ** n * Z - 4, { rx: 4, ...opts } );

// The camera and what it sees.
export const camera = ( id ) => group( id, [ polygon( [ EYE, ...seen.filter( ( _, i ) => i % 6 === 0 ).map( ( { x, y } ) => [ x, y ] ) ].map( ( [ x, y ] ) => [ x * Z, y * Z ] ), { fill: C.ink, 'fill-opacity': 0.13 } ), circle( EYE[ 0 ] * Z, EYE[ 1 ] * Z, 20, { fill: C.ink, stroke: C.ground, sw: 4 } ) ] );
