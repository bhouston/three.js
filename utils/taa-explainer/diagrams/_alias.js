// What alias-*, ssaa-* and halton-* share: the triangle on its small pixel grid, one pixel of a scene drawn large,
// and the edge that sweeps across a pixel. Run `node diagrams/_alias.js` to check it.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { DARK, INK, coverage, gridPoints, haltonPoints, render, sample, view } from '../shared/taa2d.js';

export const W = 12, H = 8;
export const scene = { background: DARK, shapes: [ { points: [[ 1.2, 0.7 ], [ 11.1, 3.2 ], [ 4.3, 7.4 ]], color: INK } ] };

// the pixel that is drawn large: the left edge of the triangle covers half of it
export const FOCUS = [ 2, 3 ];

export const head = ( id, label, { x = SAFE.x, ...opts } = {} ) => text( x, 230, label, { id, size: 52, weight: 900, ...opts } );

/**
 * One pixel ( i, j ) of a scene, `size` across, with its corner at ( x, y ) of the frame.
 * `shapes` is the part of the geometry in it (#<id>-shapes moves under the clip), `dots` are sample positions in it.
 */
export function pixel( id, x, y, size, [ i, j ] = [ 0, 0 ] ) {

	const v = view( x - i * size, y - j * size, size );

	return {
		v, x, y, size,
		square: ( opts ) => rect( x, y, size, size, { fill: C.panel, ...opts } ),
		frame: ( opts ) => rect( x, y, size, size, { stroke: C.dim, sw: 3, ...opts } ),
		shapes: ( of, opts ) => [
			`<clipPath id="${ id }-clip"><rect x="${ x }" y="${ y }" width="${ size }" height="${ size }" /></clipPath>`,
			group( undefined, v.shapes( of, { id: `${ id }-shapes`, fill: C.ink, 'fill-opacity': 0.22, sw: 4, ...opts } ), { 'clip-path': `url(#${ id }-clip)` } ),
		],
		// `mark( k )` is a class of dot k, next to `dot`
		dots: ( offsets, { id: name, mark, ...opts } = {} ) => group( name, offsets.map( ( [ ox, oy ], k ) => v.dot( i + ox, j + oy, { r: 10, fill: C.ground, stroke: C.sun, sw: 3, cls: `dot ${ mark?.( k ) ?? '' }`.trim(), ...opts } ) ) ),
	};

}

// The grid of a scene at ( x, y ): its pixels rendered with `offsets` (#<id>-image), the lines between them and the true outline.
export function grid( id, x, y, cell, offsets, of = scene ) {

	const v = view( x, y, cell );

	return { v, svg: group( id, [ v.image( render( of, W, H, offsets ), { id: `${ id }-image` } ), v.grid( W, H, { stroke: C.edge } ), v.shapes( of ) ] ) };

}

// A pixel whose left part, up to x = e, is covered: a vertical edge.
export const edge = ( e ) => ( { background: [ 0, 0, 0 ], shapes: [ { points: [[ - 2, - 1 ], [ e, - 1 ], [ e, 2 ], [ - 2, 2 ]], color: [ 1, 1, 1 ] } ] } );

// What a pattern measures as that edge sweeps across the pixel: `values` are [ e, measured ],
// `levels` the number of steps it takes, `error` its mean distance from the true coverage, in percent.
export function sweep( offsets, steps = 200 ) {

	const values = Array.from( { length: steps + 1 }, ( _, k ) => [ k / steps, render( edge( k / steps ), 1, 1, offsets )[ 0 ][ 0 ][ 0 ] ] );
	const error = values.reduce( ( sum, [ e, measured ] ) => sum + Math.abs( measured - coverage( edge( e ), 0, 0, 0, 64 ) ), 0 ) / values.length;

	return { values, levels: new Set( values.map( ( [ , measured ] ) => measured.toFixed( 4 ) ) ).size - 1, error: Math.round( error * 100 ) };

}

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const [ i, j ] = FOCUS, inside = gridPoints( 4 ).filter( ( [ ox, oy ] ) => sample( scene, i + ox, j + oy ).shape === 0 ).length;
	const grid8 = sweep( gridPoints( 8 ) ), halton16 = sweep( haltonPoints( 16 ) );

	if ( inside !== 8 || Math.abs( coverage( scene, i, j ) - 0.5 ) > 0.02 ) throw new Error( 'the pixel is not half covered' );
	if ( grid8.levels !== 8 || halton16.levels !== 16 ) throw new Error( 'levels' );

	console.log( `_alias: ok, ${ inside } of 16 inside, coverage ${ coverage( scene, i, j ).toFixed( 2 ) }, 8x8 grid ${ grid8.levels } levels and ${ grid8.error }%, 16 Halton ${ halton16.levels } levels and ${ halton16.error }%` );

}
