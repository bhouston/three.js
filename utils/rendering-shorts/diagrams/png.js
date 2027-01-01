// PNG, computed on a small image of flat colours and hard edges: each pixel is predicted from its left, upper and
// upper-left neighbours with the Paeth filter, and what is stored is the residual, which is zero wherever the guess is
// right. Undoing the filter gives back every pixel exactly. The bars of the size of a photograph are a typical ratio,
// not a measurement. Below, the spec card of the image-format shorts.

import { C, AREA, group, rect, text } from '../shared/draw.js';

const N = 12, CELL = 34, SIDE = N * CELL, LX = AREA.x, RX = AREA.right - SIDE, TOP = 600;
const WANT = [ 7, 4 ]; // the pixel whose neighbours are shown
const TIMES = 7; // a typical photograph as a PNG, against a JPEG: illustrative

const css = ( c ) => `rgb(${ c.join( ',' ) })`;

// the Paeth predictor: of the left, the upper and the upper-left pixel, the one nearest to left + upper - upper-left
function paeth( a, b, c ) {

	const p = a + b - c, pa = Math.abs( p - a ), pb = Math.abs( p - b ), pc = Math.abs( p - c );
	return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;

}

// an image as a group of squares
const pixels = ( id, fills, x, y ) => group( id, fills.map( ( fill, i ) => rect( x + i % N * CELL, y + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill } ) ) );

// The spec card of the image-format shorts: four chips, each a label and its value.
function card( chips ) {

	const W = 213, Y = 1080, H = 120;

	return chips.map( ( [ key, label, value, ok ], i ) => {

		const x = AREA.x + i * ( W + 16 );

		return [
			rect( x, Y, W, H, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } ),
			text( x + W / 2, Y + 46, label, { size: 34, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( x + W / 2, Y + 98, value, { id: 'v-' + key, size: 38, weight: 700, anchor: 'middle', fill: ok ? C.good : C.warn } ),
		];

	} );

}

export default function ( d ) {

	const { tl } = d;

	// a mask of flat colours: a disc and a band on a ground, with hard edges
	const image = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N + 0.5, y = Math.floor( i / N ) + 0.5;

		if ( Math.hypot( x - 4.5, y - 5 ) < 3.4 ) return [ 255, 200, 60 ];
		if ( Math.abs( x + y - 16.5 ) < 1.6 ) return [ 70, 220, 200 ];
		return y > 9 ? [ 40, 50, 120 ] : [ 90, 60, 170 ];

	} );

	// filter, then undo it
	const at = ( data, x, y, k ) => x < 0 || y < 0 ? 0 : data[ y * N + x ][ k ];
	const residual = image.map( ( pixel, i ) => pixel.map( ( v, k ) => ( v - paeth( at( image, i % N - 1, Math.floor( i / N ), k ), at( image, i % N, Math.floor( i / N ) - 1, k ), at( image, i % N - 1, Math.floor( i / N ) - 1, k ) ) ) & 255 ) );
	const decoded = [];

	residual.forEach( ( pixel, i ) => decoded.push( pixel.map( ( v, k ) => ( v + paeth( at( decoded, i % N - 1, Math.floor( i / N ), k ), at( decoded, i % N, Math.floor( i / N ) - 1, k ), at( decoded, i % N - 1, Math.floor( i / N ) - 1, k ) ) ) & 255 ) ) );

	const changed = image.filter( ( pixel, i ) => pixel.some( ( v, k ) => v !== decoded[ i ][ k ] ) ).length, zeros = residual.filter( ( pixel ) => pixel.every( ( v ) => v === 0 ) ).length;

	if ( changed !== 0 ) throw new Error( 'png: the pixels do not come back exactly.' );
	if ( zeros < 0.7 * N * N || residual[ WANT[ 1 ] * N + WANT[ 0 ] ].some( ( v ) => v !== 0 ) ) throw new Error( 'png: the prediction leaves too much.' );

	const label = ( id, x, content, opts = {} ) => text( x, 572, content, { id, size: 40, weight: 700, anchor: 'middle', ...opts } );
	const frame = ( x ) => rect( x, TOP, SIDE, SIDE, { stroke: C.ink, sw: 4 } );
	const mark = ( dx, dy, stroke ) => rect( LX + ( WANT[ 0 ] + dx ) * CELL, TOP + ( WANT[ 1 ] + dy ) * CELL, CELL, CELL, { stroke, sw: 6 } );
	const far = ( pixel ) => Math.max( ...pixel.map( ( v ) => Math.min( v, 256 - v ) ) ); // how far off the guess was
	const BW = AREA.w - 40;

	d.add(
		pixels( 'orig', image.map( css ), LX, TOP ), group( 'frame', [ frame( LX ) ] ),
		pixels( 'back', decoded.map( css ), RX, TOP ),
		group( 'left', residual.map( ( pixel, i ) => rect( RX + i % N * CELL + 3, TOP + Math.floor( i / N ) * CELL + 3, CELL - 6, CELL - 6, far( pixel ) === 0 ? { fill: C.panel } : { fill: C.sun, 'fill-opacity': 0.45 + 0.55 * far( pixel ) / 128 } ) ) ),
		group( 'right', [ frame( RX ) ] ),
		text( AREA.cx, TOP + SIDE / 2 + 26, '=', { id: 'same', size: 84, weight: 900, anchor: 'middle', fill: C.good } ),
		group( 'guess', [ mark( - 1, 0, C.bounce ), mark( 0, - 1, C.bounce ), mark( - 1, - 1, C.bounce ), mark( 0, 0, C.ink ) ] ),
		label( 'l-orig', LX + SIDE / 2, 'original' ), label( 'l-back', RX + SIDE / 2, 'decoded: exact', { fill: C.good } ),
		label( 'l-guess', LX + SIDE / 2, 'guess from neighbours', { fill: C.bounce } ), label( 'l-left', RX + SIDE / 2, `${ zeros } of ${ N * N } are zero`, { fill: C.sun } ),
		group( 'size', [
			text( AREA.cx, 572, 'a typical photograph', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ),
			text( AREA.x + 20, 690, 'JPEG', { size: 46, weight: 700 } ),
			rect( AREA.x + 20, 712, BW / TIMES, 90, { fill: C.good, rx: 8 } ),
			text( AREA.x + 20, 890, 'PNG', { size: 46, weight: 700 } ),
			rect( AREA.x + 20, 912, BW, 90, { fill: C.warn, rx: 8 } ),
		] ),
		card( [[ 'alpha', 'ALPHA', 'yes', true ], [ 'bits', 'BITS', '8 or 16', true ], [ 'hdr', 'HDR', 'no', false ], [ 'use', 'USED FOR', 'data', true ]] ),
	);

	const zip = d.cue( 'It works like a zip' ), guess = d.cue( 'predict each pixel' ), left = d.cue( 'then compress' ), safe = d.cue( 'That makes it' ), cost = d.cue( 'The cost is size' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#left, #guess, #l-guess, #l-left, #size', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );
	tl.pulse( '#same', d.cue( 'exactly as it went in' ), { amount: 1.4 } );

	// predict from the neighbours, and keep what is left
	fade( '#back, #same, #l-back, #l-orig, #right', 0, zip );
	fade( '#guess, #l-guess', 1, guess );
	fade( '#left, #right, #l-left', 1, left );

	// nothing is lost
	fade( '#left, #guess, #l-guess, #l-left', 0, safe - 0.3 );
	fade( '#back, #same, #l-back, #l-orig', 1, safe );
	chip( 'use', safe + 0.8 );
	tl.pulse( '#same', d.cue( 'survive untouched' ), { amount: 1.4 } );
	chip( 'alpha', d.cue( 'It has a full alpha' ) );
	chip( 'bits', d.cue( 'sixteen bits' ) );

	// the price
	fade( '#orig, #back, #same, #l-back, #l-orig, #right, #frame', 0, cost - 0.3 );
	fade( '#size', 1, cost );
	chip( 'hdr', d.cue( 'so it is not a format' ) );

	// back to the first picture
	fade( '#size', 0, d.end - 0.2 );
	fade( '#orig, #back, #same, #l-back, #l-orig, #right, #frame', 1, d.end + 0.1 );

}
