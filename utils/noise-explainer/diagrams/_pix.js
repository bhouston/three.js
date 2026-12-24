// Pixel grids for the diagrams across pixels and frames: a grid of computed values is one small image, scaled up
// without smoothing, so a diagram can show thousands of true pixels cheaply.

import { C, group, rect, text } from '../shared/draw.js';

export const fract = ( v ) => v - Math.floor( v );

const level = ( v ) => Math.round( 12 + Math.min( Math.max( v, 0 ), 1 ) * 243 );

export const grey = ( v ) => `rgb(${ level( v ) },${ level( v ) },${ level( v ) })`;

/**
 * A grid of grey pixels: `value( i, j )` in [0, 1] is the pixel in column `i` and row `j`, `cell` its size in the frame.
 */
export function pixels( x, y, cols, rows, cell, value, { id, frame = true } = {} ) {

	// a 24 bit BMP, rows from the bottom up
	const stride = ( cols * 3 + 3 ) & ~ 3, size = 54 + stride * rows, bmp = Buffer.alloc( size );

	bmp.write( 'BM' );
	bmp.writeUInt32LE( size, 2 );
	bmp.writeUInt32LE( 54, 10 );
	bmp.writeUInt32LE( 40, 14 );
	bmp.writeInt32LE( cols, 18 );
	bmp.writeInt32LE( rows, 22 );
	bmp.writeUInt16LE( 1, 26 );
	bmp.writeUInt16LE( 24, 28 );
	bmp.writeUInt32LE( stride * rows, 34 );

	for ( let j = 0; j < rows; j ++ ) for ( let i = 0; i < cols; i ++ ) bmp.fill( level( value( i, j ) ), 54 + ( rows - 1 - j ) * stride + i * 3, 54 + ( rows - 1 - j ) * stride + i * 3 + 3 );

	const w = cols * cell, h = rows * cell;

	return group( id, [
		`<image x="${ x }" y="${ y }" width="${ w }" height="${ h }" preserveAspectRatio="none" style="image-rendering: pixelated" href="data:image/bmp;base64,${ bmp.toString( 'base64' ) }" />`,
		frame ? rect( x - 1, y - 1, w + 2, h + 2, { stroke: C.edge, sw: 2 } ) : '',
	] );

}

// One value as a square of its grey with the number under it.
export function swatch( x, y, size, value, { id, cls, stroke = C.ink, label = true } = {} ) {

	return group( id, [
		rect( x, y, size, size, { fill: grey( value ), stroke, sw: 2.5 } ),
		label ? text( x + size / 2, y + size + 34, value.toFixed( 2 ).replace( /^0/, '' ), { size: 26, mono: true, anchor: 'middle', fill: C.dim } ) : '',
	], { cls } );

}

// The outline of pixels `i` to `i + w`, `j` to `j + h` of a grid at `x`, `y`.
export const outline = ( x, y, cell, i, j, w = 1, h = 1, opts = {} ) => rect( x + i * cell, y + j * cell, w * cell, h * cell, { stroke: C.sun, sw: 4, ...opts } );
