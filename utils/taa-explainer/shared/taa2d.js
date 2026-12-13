// Anti-aliasing in two dimensions, for the diagrams: a scene of flat polygons, sampled at points of a small
// pixel grid, so that what a diagram shows (coverage, jitter, accumulation, clamping) is computed and not drawn by hand.
// Coordinates are in pixels: pixel ( i, j ) covers [ i, i + 1 ) by [ j, j + 1 ), and its centre is at + 0.5.
// An image is an array of rows of [ r, g, b ] in 0 to 1. `node shared/taa2d.js` checks it.

import { C, circle, group, polygon, rect } from './draw.js';

// The i-th element (from 1) of the Halton sequence of a base, in [ 0, 1 ).
export function halton( i, base ) {

	let f = 1, r = 0;

	while ( i > 0 ) {

		f /= base;
		r += f * ( i % base );
		i = Math.floor( i / base );

	}

	return r;

}

// The first n points of Halton( 2, 3 ) in the unit square: the jitter sequence of TAA.
export const haltonPoints = ( n ) => Array.from( { length: n }, ( _, i ) => [ halton( i + 1, 2 ), halton( i + 1, 3 ) ] );

// The n by n regular grid in the unit square, row by row.
export const gridPoints = ( n ) => Array.from( { length: n * n }, ( _, i ) => [ ( i % n + 0.5 ) / n, ( Math.floor( i / n ) + 0.5 ) / n ] );

function inside( points, x, y ) {

	let hit = false;

	for ( let i = 0, j = points.length - 1; i < points.length; j = i ++ ) {

		const [ xi, yi ] = points[ i ], [ xj, yj ] = points[ j ];
		if ( ( yi > y ) !== ( yj > y ) && x < ( xj - xi ) * ( y - yi ) / ( yj - yi ) + xi ) hit = ! hit;

	}

	return hit;

}

/**
 * What one sample sees. A scene is `{ background: [ r, g, b ], shapes: [ { points, color, depth } ] }`;
 * shapes later in the list are in front.
 *
 * @param {Object} scene - The scene.
 * @param {number} x - In pixels.
 * @param {number} y - In pixels.
 * @return {{color: Array<number>, shape: number, depth: number}} `shape` is the index of the shape hit, or -1 for the background.
 */
export function sample( scene, x, y ) {

	for ( let i = scene.shapes.length - 1; i >= 0; i -- ) {

		const shape = scene.shapes[ i ];
		if ( inside( shape.points, x, y ) ) return { color: shape.color, shape: i, depth: shape.depth ?? 1 };

	}

	return { color: scene.background, shape: - 1, depth: scene.far ?? 10 };

}

// The scene with every shape (or only shape `index`) moved by ( dx, dy ) pixels.
export const moved = ( scene, dx, dy, index ) => ( { ...scene, shapes: scene.shapes.map( ( shape, i ) => index === undefined || index === i ? { ...shape, points: shape.points.map( ( [ x, y ] ) => [ x + dx, y + dy ] ) } : shape ) } );

/**
 * Renders a scene: every pixel is the average of its samples at `offsets`, positions in the pixel in [ 0, 1 ).
 * One offset at the centre is a plain render, one Halton point is a jittered frame, and many are supersampling.
 *
 * @param {Object} scene - The scene.
 * @param {number} w - Pixels across.
 * @param {number} h - Pixels down.
 * @param {Array<Array<number>>} [offsets] - The sample positions in a pixel.
 * @return {Array<Array<Array<number>>>} The image.
 */
export function render( scene, w, h, offsets = [[ 0.5, 0.5 ]] ) {

	return Array.from( { length: h }, ( _, j ) => Array.from( { length: w }, ( _, i ) => {

		const sum = [ 0, 0, 0 ];

		for ( const [ ox, oy ] of offsets ) sample( scene, i + ox, j + oy ).color.forEach( ( v, k ) => sum[ k ] += v / offsets.length );

		return sum;

	} ) );

}

// The fraction of a pixel a shape covers, by many samples: the true answer.
export const coverage = ( scene, i, j, index = 0, n = 32 ) => gridPoints( n ).filter( ( [ ox, oy ] ) => sample( scene, i + ox, j + oy ).shape === index ).length / ( n * n );

const map = ( a, b, f ) => a.map( ( row, j ) => row.map( ( color, i ) => f( color, b[ j ][ i ], i, j ) ) );

// history * ( 1 - alpha ) + current * alpha: the exponential blend of TAA.
export const blend = ( history, current, alpha ) => map( history, current, ( h, c ) => h.map( ( v, k ) => v * ( 1 - alpha ) + c[ k ] * alpha ) );

// The running average of images: the accumulation buffer.
export const average = ( images ) => images.reduce( ( sum, image, n ) => blend( sum, image, 1 / ( n + 1 ) ) );

// The image moved by whole pixels, with `fill` where nothing comes from: a history that was not reprojected, or one that was.
export const shifted = ( image, dx, dy, fill = [ 0, 0, 0 ] ) => image.map( ( row, j ) => row.map( ( _, i ) => image[ j - dy ]?.[ i - dx ] ?? fill ) );

// The box of the colours of the 3 by 3 pixels around ( i, j ): { min, max, mean, deviation }, each [ r, g, b ].
export function neighbourhood( image, i, j ) {

	const colors = [];

	for ( let y = j - 1; y <= j + 1; y ++ ) for ( let x = i - 1; x <= i + 1; x ++ ) if ( image[ y ]?.[ x ] ) colors.push( image[ y ][ x ] );

	const each = ( f ) => [ 0, 1, 2 ].map( ( k ) => f( colors.map( ( c ) => c[ k ] ) ) );
	const mean = each( ( v ) => v.reduce( ( a, b ) => a + b ) / v.length );

	return {
		colors, mean,
		min: each( ( v ) => Math.min( ...v ) ),
		max: each( ( v ) => Math.max( ...v ) ),
		deviation: each( ( v ) => v ).map( ( v, k ) => Math.sqrt( v.reduce( ( a, b ) => a + ( b - mean[ k ] ) ** 2, 0 ) / v.length ) ),
	};

}

// Intersect the history-to-sample segment with the variance box. If the sample is
// outside, aim at the mean so the segment always reaches the box.
export function clipVariance( history, current, { mean, deviation }, gamma ) {

	const radius = deviation.map( ( v ) => gamma * v );
	const target = current.every( ( v, k ) => Math.abs( v - mean[ k ] ) <= radius[ k ] ) ? current : mean;
	let t = 0;

	for ( let k = 0; k < history.length; k ++ ) {

		const delta = history[ k ] - mean[ k ];
		const excess = Math.abs( delta ) - radius[ k ];
		if ( excess > 0 ) t = Math.max( t, excess / Math.abs( history[ k ] - target[ k ] ) );

	}

	return history.map( ( v, k ) => ( 1 - t ) * v + t * target[ k ] );

}

export const clamped = ( history, current, gamma ) => map( history, current, ( h, sample, i, j ) => {

	const box = neighbourhood( current, i, j );
	if ( gamma !== undefined ) return clipVariance( h, box.mean, box, gamma );

	return h.map( ( v, k ) => Math.min( Math.max( v, box.min[ k ] ), box.max[ k ] ) );

} );

export const css = ( [ r, g, b ] ) => `rgb(${ [ r, g, b ].map( ( v ) => Math.round( Math.min( Math.max( v, 0 ), 1 ) * 255 ) ).join( ',' ) })`;

// Colours of scenes, as [ r, g, b ], that read on the dark ground.
export const INK = [ 0.96, 0.95, 0.92 ], DARK = [ 0.09, 0.1, 0.12 ], AMBER = [ 1, 0.72, 0.25 ], CYAN = [ 0.3, 0.8, 0.95 ];

/**
 * Draws pixel grids: pixel ( 0, 0 ) is at ( x, y ) of the frame and a pixel is `cell` across.
 *
 * @param {number} x - Left of the grid, in the frame.
 * @param {number} y - Top of the grid.
 * @param {number} cell - Size of a pixel in the frame.
 * @return {Object} `X`, `Y` (pixels to frame), `image` (the pixels as squares, each with the class `px`, and `px-i-j`),
 * `grid` (the lines between pixels), `shapes` (the outlines of the true geometry), `dot` (a sample position).
 */
export function view( x, y, cell ) {

	const X = ( px ) => x + px * cell, Y = ( py ) => y + py * cell;

	return {
		X, Y, cell,
		image: ( image, { id, gap = 0, ...opts } = {} ) => group( id, image.map( ( row, j ) => row.map( ( color, i ) => rect( X( i ) + gap / 2, Y( j ) + gap / 2, cell - gap, cell - gap, { fill: css( color ), class: `px px-${ i }-${ j }`, 'shape-rendering': 'crispEdges' } ) ) ), opts ),
		grid: ( w, h, { id, stroke = C.dim, sw = 1, ...opts } = {} ) => group( id, [
			Array.from( { length: w + 1 }, ( _, i ) => `<line x1="${ X( i ) }" y1="${ Y( 0 ) }" x2="${ X( i ) }" y2="${ Y( h ) }" stroke="${ stroke }" stroke-width="${ sw }" />` ),
			Array.from( { length: h + 1 }, ( _, j ) => `<line x1="${ X( 0 ) }" y1="${ Y( j ) }" x2="${ X( w ) }" y2="${ Y( j ) }" stroke="${ stroke }" stroke-width="${ sw }" />` ),
		], opts ),
		shapes: ( scene, { id, stroke = C.sun, sw = 3, fill = 'none', ...opts } = {} ) => group( id, scene.shapes.map( ( shape ) => polygon( shape.points.map( ( [ px, py ] ) => [ X( px ), Y( py ) ] ), { fill, stroke, 'stroke-width': sw, 'stroke-linejoin': 'round' } ) ), opts ),
		dot: ( px, py, { r = 7, ...opts } = {} ) => circle( X( px ), Y( py ), r, opts ),
	};

}

// The check: Halton prefixes are spread, supersampling converges to the coverage, and clamping removes a ghost.
if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( ok, what ) => {

		if ( ! ok ) throw new Error( what );

	};

	const scene = { background: [ 0, 0, 0 ], shapes: [ { points: [[ 1.3, 0.4 ], [ 6.6, 2.2 ], [ 2.1, 6.7 ]], color: [ 1, 1, 1 ] } ] };
	const truth = coverage( scene, 4, 1 );

	assert( Math.abs( halton( 1, 2 ) - 0.5 ) < 1e-9 && Math.abs( halton( 2, 3 ) - 2 / 3 ) < 1e-9, 'halton' );

	// the first four Halton points fall in four different quarters across the pixel
	assert( new Set( haltonPoints( 4 ).map( ( [ px ] ) => Math.floor( px * 4 ) ) ).size === 4, 'halton prefix' );

	const error = ( offsets ) => Math.abs( render( scene, 8, 8, offsets )[ 1 ][ 4 ][ 0 ] - truth );
	assert( error( haltonPoints( 64 ) ) < 0.05 && error( gridPoints( 8 ) ) < 0.05, 'supersampling' );

	// averaging jittered frames is supersampling
	const frames = haltonPoints( 16 ).map( ( offset ) => render( scene, 8, 8, [ offset ] ) );
	assert( Math.abs( average( frames )[ 1 ][ 4 ][ 0 ] - render( scene, 8, 8, haltonPoints( 16 ) )[ 1 ][ 4 ][ 0 ] ) < 1e-9, 'accumulation' );

	// a stale white history over a black area is clamped away
	const current = render( { background: [ 0, 0, 0 ], shapes: [] }, 4, 4 ), stale = render( { background: [ 1, 1, 1 ], shapes: [] }, 4, 4 );
	assert( clamped( stale, current )[ 2 ][ 2 ][ 0 ] === 0 && clamped( stale, current, 1 )[ 2 ][ 2 ][ 0 ] === 0, 'clamp' );

	console.log( `taa2d: ok, coverage ${ truth.toFixed( 2 ) }, error 1 sample ${ error( [[ 0.5, 0.5 ]] ).toFixed( 2 ) }, 16 Halton ${ error( haltonPoints( 16 ) ).toFixed( 2 ) }, 8x8 grid ${ error( gridPoints( 8 ) ).toFixed( 2 ) }` );

}
