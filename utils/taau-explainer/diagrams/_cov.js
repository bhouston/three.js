// The patch of cov-1 and cov-2: 6 by 6 output pixels under 3 by 3 input pixels at half resolution, one jittered
// sample per input pixel, and in every output pixel a meter of how much of the new frame it takes.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

export const N = 6, CELL = 110, X = 120, Y = 195, SIZE = N * CELL;
export const COL = 880; // where the words start, right of the patch

// The jitter of this frame, the same in every input pixel, in input pixels.
const JITTER = [ 0.28, 0.3 ];

// Where the samples are, in output pixels. Those around the patch count for the weights of its border.
const around = [];
for ( let j = - 1; j <= N / 2; j ++ ) for ( let i = - 1; i <= N / 2; i ++ ) around.push( [ ( i + JITTER[ 0 ] ) * 2, ( j + JITTER[ 1 ] ) * 2 ] );

export const samples = around.filter( ( [ x, y ] ) => x > 0 && x < N && y > 0 && y < N );
export const at = ( [ u, v ] ) => [ X + u * CELL, Y + v * CELL ];

// The summed weight of a Gaussian of `sigma` output pixels over the samples, at the centre of output pixel ( i, j ).
export const weight = ( i, j, sigma ) => around.reduce( ( sum, [ x, y ] ) => sum + Math.exp( - ( ( x - i - 0.5 ) ** 2 + ( y - j - 0.5 ) ** 2 ) / ( 2 * sigma * sigma ) ), 0 );

// The narrow filter of the pull request, as the share of the new frame: 1 where a sample is at the centre of the pixel.
export const SIGMA = 0.45;
export const coverage = ( i, j ) => Math.min( 1, weight( i, j, SIGMA ) );
export const EQUAL = 0.3;

// The pixel a sample landed on and one that no sample came close to.
export const HIT = [ 2, 2 ], MISS = [ 3, 3 ];

// A meter: the history in cyan, the share of the new frame in amber.
const meter = ( x, y, w, h, share ) => [
	rect( x, y, w, h, { fill: C.bounce, 'fill-opacity': 0.45, rx: h / 2 } ),
	rect( x, y, Math.max( h, w * share ), h, { fill: C.sun, rx: h / 2 } ),
];

// The tint and the meter of every output pixel, for a share( i, j ) of the new frame.
export function shares( id, share ) {

	const cells = [];

	for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

		const s = share( i, j ), x = X + i * CELL, y = Y + j * CELL;

		cells.push( group( null, [
			rect( x, y, CELL, CELL, { fill: C.bounce, 'fill-opacity': 0.16 * ( 1 - s ) } ),
			rect( x, y, CELL, CELL, { fill: C.sun, 'fill-opacity': 0.45 * s } ),
			meter( x + 14, y + CELL - 26, CELL - 28, 12, s ),
		], { cls: 'cell' } ) );

	}

	return group( id, cells );

}

// The output grid, and over it the input grid and its samples.
export function base() {

	const fine = [], coarse = [];

	for ( let i = 0; i <= N; i ++ ) {

		const stroke = i % 2 === 0 ? coarse : fine, opts = i % 2 === 0 ? { stroke: C.ink, sw: 3, opacity: 0.85 } : { stroke: C.faint, sw: 1.5 };

		stroke.push( line( X + i * CELL, Y, X + i * CELL, Y + SIZE, opts ), line( X, Y + i * CELL, X + SIZE, Y + i * CELL, opts ) );

	}

	const border = rect( X, Y, SIZE, SIZE, { fill: C.panel, stroke: C.faint, sw: 1.5 } );
	const evens = [];
	for ( let i = 0; i <= N; i += 2 ) evens.push( line( X + i * CELL, Y, X + i * CELL, Y + SIZE, { stroke: C.faint, sw: 1.5 } ), line( X, Y + i * CELL, X + SIZE, Y + i * CELL, { stroke: C.faint, sw: 1.5 } ) );

	return {
		ground: border,
		output: group( 'output', [ fine, evens ] ),
		input: group( 'input', coarse ),
		dots: group( 'dots', samples.map( ( sample ) => circle( ...at( sample ), 13, { fill: C.sun, stroke: C.ground, sw: 4, cls: 'dot' } ) ) ),
	};

}

// The footprint of the filter around a sample: rings that fall off, `radius` in output pixels.
export function kernel( sample, radius, fill, { cls, steps = 6 } = {} ) {

	const [ cx, cy ] = at( sample ), rings = [];

	for ( let k = steps; k >= 1; k -- ) rings.push( circle( cx, cy, radius * CELL * k / steps, { fill, 'fill-opacity': 0.09 } ) );

	rings.push( circle( cx, cy, radius * CELL, { fill: 'none', stroke: fill, sw: 3, dash: '10 8' } ) );

	return group( null, rings, { cls } );

}

// What is drawn in it is cut at the edge of the patch.
export const clipped = ( children ) => `<svg x="${ X }" y="${ Y }" width="${ SIZE }" height="${ SIZE }" viewBox="${ X } ${ Y } ${ SIZE } ${ SIZE }">${ [ children ].flat( Infinity ).join( '' ) }</svg>`;

// An outline on output pixel ( i, j ).
export const outline = ( id, [ i, j ], stroke ) => rect( X + i * CELL + 3, Y + j * CELL + 3, CELL - 6, CELL - 6, { id, stroke, sw: 6, rx: 4 } );

// One pixel taken out of the patch: what landed on it, in words, and its meter.
export function row( id, y, { hit, share, label, note, fill } ) {

	const size = 104, tx = COL + size + 32;

	return group( id, [
		rect( COL, y, size, size, { fill: C.panel, stroke: fill, sw: 5, rx: 4 } ),
		rect( COL, y, size, size, { fill: C.bounce, 'fill-opacity': 0.16 * ( 1 - share ), rx: 4 } ),
		rect( COL, y, size, size, { fill: C.sun, 'fill-opacity': 0.45 * share, rx: 4 } ),
		hit ? circle( COL + size * 0.56, y + size * 0.6, 13, { fill: C.sun, stroke: C.ground, sw: 4 } ) : '',
		text( tx, y + 36, label, { size: 30, weight: 700 } ),
		meter( tx, y + 54, 440, 16, share ),
		text( tx + 464, y + 71, note, { size: 28, weight: 700, fill } ),
	] );

}

export const labels = () => [
	text( X, Y - 14, 'output pixels', { id: 'l-out', size: 24, fill: C.dim } ),
	text( X + SIZE, Y - 14, 'one new sample per 2×2', { id: 'l-in', size: 24, fill: C.sun, anchor: 'end' } ),
];
