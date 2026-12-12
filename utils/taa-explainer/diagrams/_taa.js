// What taa-1 to taa-6 share: one small scene, its sixteen jittered renders and their running average,
// and how they are drawn. Run `node diagrams/_taa.js` to check it.

import { C, group, line, rect } from '../shared/draw.js';
import { DARK, INK, average, coverage, haltonPoints, render, view } from '../shared/taa2d.js';

export const W = 12, H = 9;

// one triangle with a shallow edge and a steep one, and room at its right to move into
export const scene = { background: DARK, shapes: [ { points: [[ 1.4, 7.4 ], [ 9.6, 5.3 ], [ 4.2, 1.2 ]], color: INK } ] };

export const JITTER = haltonPoints( 16 );

// frame k: one jittered sample per pixel
export const frames = JITTER.map( ( offset ) => render( scene, W, H, [ offset ] ) );

// the accumulation buffer after k + 1 frames
export const accum = frames.map( ( _, k ) => average( frames.slice( 0, k + 1 ) ) );

// one sample at the centre of each pixel
export const plain = render( scene, W, H );

// An image of the scene in a frame, its top left at ( x, y ).
export function picture( x, y, cell, image, { id, stroke = C.edge, sw = 2, cls } = {} ) {

	return group( id, [ view( x, y, cell ).image( image ), rect( x, y, W * cell, H * cell, { stroke, sw } ) ], { cls } );

}

// Images in one place, to show one after the other: <g id="<id>-<k>" class="step">, under one frame.
export function steps( x, y, cell, images, id, { stroke = C.edge, sw = 2 } = {} ) {

	const v = view( x, y, cell );

	return group( id, [ images.map( ( image, k ) => v.image( image, { id: `${ id }-${ k }`, cls: 'step' } ) ), rect( x, y, W * cell, H * cell, { stroke, sw } ) ] );

}

// The sixteen renders as a pile of cards, the first at the back: each is <g class="card">.
export const PILE = { dx: 14, dy: 10 };

export function pile( x, y, cell, id ) {

	return group( id, frames.map( ( image, k ) => picture( x + k * PILE.dx, y + k * PILE.dy, cell, image, { cls: 'card', stroke: C.faint } ) ) );

}

// One pixel, enlarged, with sample positions in it: each is <circle id="<id>-d<k>" class="dot">.
export function pixel( x, y, size, points, { id, r = 12, fill = C.sun, centre = true } = {} ) {

	const c = size / 2;

	return group( id, [
		rect( x, y, size, size, { fill: C.panel, stroke: C.dim, sw: 3 } ),
		centre ? [ line( x + c - 12, y + c, x + c + 12, y + c, { stroke: C.faint, sw: 2 } ), line( x + c, y + c - 12, x + c, y + c + 12, { stroke: C.faint, sw: 2 } ) ] : '',
		points.map( ( [ px, py ], k ) => `<circle id="${ id }-d${ k }" class="dot" cx="${ ( x + px * size ).toFixed( 1 ) }" cy="${ ( y + py * size ).toFixed( 1 ) }" r="${ r }" fill="${ fill }" />` ),
	] );

}

// The check: the sixteen frames average to sixteen times supersampling, close to the true coverage.
if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	let worst = 0, single = 0;

	for ( let j = 0; j < H; j ++ ) for ( let i = 0; i < W; i ++ ) {

		const truth = coverage( scene, i, j ) * ( INK[ 0 ] - DARK[ 0 ] ) + DARK[ 0 ];
		worst = Math.max( worst, Math.abs( accum[ 15 ][ j ][ i ][ 0 ] - truth ) );
		single = Math.max( single, Math.abs( frames[ 0 ][ j ][ i ][ 0 ] - truth ) );

	}

	if ( worst > 0.2 || single < 0.3 ) throw new Error( `accumulation: ${ worst }, ${ single }` );

	console.log( `_taa: ok, worst error of a pixel: 1 frame ${ single.toFixed( 2 ) }, 16 frames ${ worst.toFixed( 2 ) }` );

}
