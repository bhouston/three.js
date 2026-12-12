// What motion-1 to motion-6 share: one shape that moves across a pixel grid, its history with and without
// reprojection, and the two ways to fetch a history between pixel centres. Run `node diagrams/_motion.js` to check it.

import { SAFE, group, line, text } from '../shared/draw.js';
import { DARK, INK, blend, haltonPoints, moved, render, shifted } from '../shared/taa2d.js';

export const STEP = 2; // whole pixels the shape moves each frame, so a reprojected history is `shifted`
export const ALPHA = 0.1; // the share of the new frame in the blend
export const JITTER = haltonPoints( 16 );

export const scene = { background: DARK, shapes: [ { points: [[ 1.3, 7.7 ], [ 3.9, 1.4 ], [ 7.6, 3.2 ], [ 6.2, 8.6 ]], color: INK } ] };

// the scene `k` frames into the motion
export const at = ( k ) => moved( scene, STEP * k, 0 );

// frame k as the renderer draws it: one jittered sample per pixel
export const frame = ( k, w, h ) => render( at( k ), w, h, [ JITTER[ k % JITTER.length ] ] );

// the history of a shape that has stood still: all the jittered samples, averaged
export const settled = ( k, w, h ) => render( at( k ), w, h, JITTER );

/**
 * The history after each frame of the motion, from a settled one.
 *
 * @param {number} w - Pixels across.
 * @param {number} h - Pixels down.
 * @param {number} frames - Frames of motion.
 * @param {boolean} reproject - Whether the history is fetched where the motion vector points.
 * @return {Array<Array>} The images, the settled one first.
 */
export function run( w, h, frames, reproject ) {

	const list = [ settled( 0, w, h ) ];

	for ( let k = 1; k <= frames; k ++ ) {

		const history = reproject ? shifted( list[ k - 1 ], STEP, 0, DARK ) : list[ k - 1 ];
		list.push( blend( history, frame( k, w, h ), ALPHA ) );

	}

	return list;

}

// whether the centre of pixel ( i, j ) is on the shape in frame k
export const onShape = ( k, i, j ) => render( at( k ), i + 1, j + 1 )[ j ][ i ][ 0 ] > 0.5;

// One row of values fetched at a position between its pixels: the two nearest, or the Catmull-Rom spline of four.

const tap = ( row, i ) => row[ Math.min( Math.max( i, 0 ), row.length - 1 ) ];

export function linear( row, x ) {

	const i = Math.floor( x ), f = x - i;
	return tap( row, i ) * ( 1 - f ) + tap( row, i + 1 ) * f;

}

export function catmullRom( row, x ) {

	const i = Math.floor( x ), f = x - i, p0 = tap( row, i - 1 ), p1 = tap( row, i ), p2 = tap( row, i + 1 ), p3 = tap( row, i + 2 );
	return 0.5 * ( 2 * p1 + ( p2 - p0 ) * f + ( 2 * p0 - 5 * p1 + 4 * p2 - p3 ) * f * f + ( 3 * p1 - p0 - 3 * p2 + p3 ) * f * f * f );

}

// The row after `n` fetches, each `offset` of a pixel off the centres, moved back by the whole pixels it travelled.
export function refetched( row, fetch, n, offset ) {

	// room at both ends for the distance travelled
	const pad = Math.round( n * offset ) + 4;
	let wide = Array.from( { length: row.length + 2 * pad }, ( _, i ) => tap( row, i - pad ) );

	for ( let k = 0; k < n; k ++ ) wide = wide.map( ( _, i ) => fetch( wide, i + offset ) );

	return row.map( ( _, i ) => wide[ i + pad - Math.round( n * offset ) ] );

}

// what the diagrams share of the look

export const head = ( id, label ) => text( SAFE.x, 230, label, { id, size: 52, weight: 900 } );

// A label over a grid, with a short tick down to what it names.
export const flag = ( x, y, label, fill, { id, drop = 28 } = {} ) => group( id, [
	text( x, y, label, { size: 30, weight: 700, anchor: 'middle', fill } ),
	drop ? line( x, y + 12, x, y + 12 + drop, { stroke: fill, sw: 3 } ) : '',
] );

export const grey = ( v ) => [ v, v, v ].map( ( c, k ) => DARK[ k ] + ( INK[ k ] - DARK[ k ] ) * c );

// the check

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( await import( 'assert' ) ).default;
	const w = 28, h = 10, frames = 8, flat = ( image ) => image.flat( 2 );
	const error = ( a, b ) => flat( a ).reduce( ( sum, v, i ) => sum + Math.abs( v - flat( b )[ i ] ), 0 ) / flat( a ).length;

	// reprojected, the history stays close to that of a still shape; blended blindly, it does not
	const truth = settled( frames, w, h );
	const tracked = error( run( w, h, frames, true )[ frames ], truth ), blind = error( run( w, h, frames, false )[ frames ], truth );
	assert.ok( tracked < 0.02 && blind > 5 * tracked );

	// both fetches return the pixel at a centre, and Catmull-Rom keeps a step steeper than the two nearest do
	const step = Array.from( { length: 16 }, ( _, i ) => i < 8 ? 0 : 1 );
	assert.equal( linear( step, 8 ), 1 );
	assert.equal( catmullRom( step, 8 ), 1 );

	const slope = ( row ) => Math.max( ...row.slice( 1 ).map( ( v, i ) => v - row[ i ] ) );
	const soft = slope( refetched( step, linear, 16, 0.25 ) ), sharp = slope( refetched( step, catmullRom, 16, 0.25 ) );
	assert.ok( sharp > 1.5 * soft );

	console.log( '_motion: ok, error tracked', tracked.toFixed( 3 ), 'blind', blind.toFixed( 3 ), 'steepest step after 16 fetches: linear', soft.toFixed( 2 ), 'Catmull-Rom', sharp.toFixed( 2 ) );

}
