// The mip chain of mip-1 and mip-2: a small texture and its mips, each the box average of the one before,
// drawn at one size so that what a level has lost is what the eye sees.

import { C, group, rect, text } from '../shared/draw.js';

const TEXTURE = [
	'#####.#.',
	'#....#.#',
	'####..#.',
	'#....#.#',
	'#.......',
	'#.######',
	'........',
	'#.#.####',
].map( ( row ) => [ ...row ].map( ( c ) => c === '#' ? 1 : 0 ) );

const half = ( image ) => Array.from( { length: image.length / 2 }, ( _, j ) => Array.from( { length: image.length / 2 }, ( _, i ) =>
	( image[ 2 * j ][ 2 * i ] + image[ 2 * j ][ 2 * i + 1 ] + image[ 2 * j + 1 ][ 2 * i ] + image[ 2 * j + 1 ][ 2 * i + 1 ] ) / 4 ) );

export const MIPS = [ TEXTURE, half( TEXTURE ), half( half( TEXTURE ) ) ];

const grey = ( v ) => { const c = ( a, b ) => Math.round( a + ( b - a ) * v ); return `rgb(${ c( 30, 244 ) },${ c( 35, 241 ) },${ c( 42, 234 ) })`; };

/**
 * The chain from ( x, y ): three images of `size`, `gap` apart, <g id="mip<i>"> each, and under each its name.
 * `#sel` is a frame around mip `selected`: move it with tl.to( '#sel', { x: step * levels } ).
 *
 * @returns {{svg: string, x: function(number): number, texel: function(number): number, step: number}}
 */
export function chain( x, y, size, gap, { selected = 0, stroke = C.good } = {} ) {

	const step = size + gap, left = ( i ) => x + i * step, texel = ( i ) => size / MIPS[ i ].length;

	const images = MIPS.map( ( image, level ) => {

		const t = texel( level );

		return group( `mip${ level }`, [
			image.map( ( row, j ) => row.map( ( v, i ) => rect( left( level ) + i * t, y + j * t, t, t, { fill: grey( v ), stroke: C.ground, sw: 2 } ) ) ),
			text( left( level ) + size / 2, y + size + 44, `mip ${ level }`, { size: 30, mono: true, weight: 700, anchor: 'middle', fill: C.dim } ),
		] );

	} );

	const frame = rect( left( selected ) - 9, y - 9, size + 18, size + 18, { id: 'sel', stroke, sw: 7, rx: 6 } );

	return { svg: [ images, frame ].flat( Infinity ).join( '' ), x: left, texel, step };

}
