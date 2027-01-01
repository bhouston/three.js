// WebP against JPEG, on a small generated image with a soft-edged cut-out. The JPEG has no alpha, so the image is
// flattened onto white and coded in 8 by 8 blocks: an opaque box. The lossy WebP is coded in the manner of its VP8
// frame (4 by 4 blocks, each predicted from the decoded pixels above and to the left, the residual through a DCT and a
// quantiser; here on each colour channel) and its alpha is kept exactly; both are composited over a checkerboard, per
// pixel. The bars of the sizes are typical ratios, not measurements. Below, the spec card of the image-format shorts.

import { C, AREA, group, rect, text } from '../shared/draw.js';

const N = 16, CELL = 25.5, SIDE = N * CELL, LX = AREA.x, RX = AREA.right - SIDE, TOP = 600;
const LOSSY = 0.7, LOSSLESS = 0.75; // WebP against JPEG, and against PNG: illustrative
const STEP = 20; // the quantiser of the lossy WebP
const LUMA = [ 16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99 ]; // Annex K of JPEG

const css = ( c ) => `rgb(${ c.map( Math.round ).join( ',' ) })`;
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );

// One channel of an image, in blocks of `size`: a prediction is taken off, the rest goes through a DCT and a quantiser, and back.
function code( plane, size, step, predict ) {

	const basis = Array.from( { length: size }, ( _, u ) => Array.from( { length: size }, ( _, x ) => Math.cos( ( 2 * x + 1 ) * u * Math.PI / ( 2 * size ) ) * Math.sqrt( ( u === 0 ? 1 : 2 ) / size ) ) );
	const out = new Array( N * N ).fill( 0 );

	for ( let by = 0; by < N; by += size ) for ( let bx = 0; bx < N; bx += size ) {

		// the mean of the decoded row above and column to the left
		const near = [];

		for ( let i = 0; i < size; i ++ ) {

			if ( by > 0 ) near.push( out[ ( by - 1 ) * N + bx + i ] );
			if ( bx > 0 ) near.push( out[ ( by + i ) * N + bx - 1 ] );

		}

		const guess = predict && near.length > 0 ? Math.round( near.reduce( ( a, b ) => a + b ) / near.length ) : 128, kept = [];

		for ( let v = 0; v < size; v ++ ) for ( let u = 0; u < size; u ++ ) {

			let sum = 0;
			for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) sum += basis[ v ][ y ] * basis[ u ][ x ] * ( plane[ ( by + y ) * N + bx + x ] - guess );
			kept.push( Math.round( sum / step( u, v ) ) * step( u, v ) );

		}

		for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {

			let sum = 0;
			for ( let v = 0; v < size; v ++ ) for ( let u = 0; u < size; u ++ ) sum += basis[ v ][ y ] * basis[ u ][ x ] * kept[ v * size + u ];
			out[ ( by + y ) * N + bx + x ] = Math.min( 255, Math.max( 0, Math.round( sum + guess ) ) );

		}

	}

	return out;

}

const channels = ( image, size, step, predict ) => {

	const planes = [ 0, 1, 2 ].map( ( k ) => code( image.map( ( c ) => c[ k ] ), size, step, predict ) );
	return image.map( ( _, i ) => planes.map( ( plane ) => plane[ i ] ) );

};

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

	// a ball with a highlight and a stripe: its colour, and its alpha with a soft edge
	const dist = ( i ) => Math.hypot( i % N + 0.5 - 8, Math.floor( i / N ) + 0.5 - 8 );
	const colour = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N + 0.5, y = Math.floor( i / N ) + 0.5, glow = Math.max( 0, 1 - Math.hypot( x - 6, y - 5.5 ) / 7 );
		const c = mix( Math.abs( y - 9.5 + ( x - 8 ) * 0.25 ) < 1.3 ? [ 250, 235, 215 ] : [ 225, 70, 50 ], [ 255, 190, 120 ], glow * 0.6 );

		return c.map( ( v ) => Math.round( v * ( 1 - 0.35 * Math.min( 1, dist( i ) / 6.5 ) ** 2 ) ) );

	} );
	const alpha = colour.map( ( _, i ) => Math.round( Math.min( 1, Math.max( 0, 6.6 - dist( i ) ) ) * 255 ) );
	const checker = ( i ) => ( Math.floor( i % N / 2 ) + Math.floor( Math.floor( i / N ) / 2 ) ) % 2 === 0 ? [ 200, 204, 216 ] : [ 130, 136, 156 ];

	const flat = colour.map( ( c, i ) => mix( [ 255, 255, 255 ], c, alpha[ i ] / 255 ).map( Math.round ) ); // a JPEG stores no alpha
	const jpeg = channels( flat, 8, ( u, v ) => LUMA[ v * 8 + u ], false );
	const webp = channels( colour, 4, () => STEP, true );
	const over = ( image, a ) => image.map( ( c, i ) => mix( checker( i ), c, a( i ) / 255 ) );
	const webpOver = over( webp, ( i ) => alpha[ i ] ), jpegOver = over( jpeg, () => 255 );

	const inside = colour.map( ( _, i ) => i ).filter( ( i ) => alpha[ i ] === 255 );
	const error = Math.sqrt( inside.reduce( ( sum, i ) => sum + colour[ i ].reduce( ( s, v, k ) => s + ( v - webp[ i ][ k ] ) ** 2, 0 ), 0 ) / ( 3 * inside.length ) ) / 255;

	if ( error === 0 || error > 0.04 ) throw new Error( `webp: the lossy image is ${ error.toFixed( 3 ) } away.` );
	if ( alpha[ 0 ] !== 0 || css( webpOver[ 0 ] ) !== css( checker( 0 ) ) || css( jpegOver[ 0 ] ) === css( checker( 0 ) ) ) throw new Error( 'webp: the cut-out is not a cut-out.' );
	if ( ! alpha.some( ( a ) => a > 0 && a < 255 ) ) throw new Error( 'webp: the edge is not soft.' );

	const pixels = ( fills, x ) => [ fills.map( ( fill, i ) => rect( x + i % N * CELL, TOP + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill } ) ), rect( x, TOP, SIDE, SIDE, { stroke: C.ink, sw: 4 } ) ];
	const label = ( x, content, fill ) => text( x, 572, content, { size: 40, weight: 700, anchor: 'middle', fill } );
	const BX = AREA.x + 180, BW = AREA.w - 180;
	const bars = ( id, y, title, other, share ) => group( id, [
		text( AREA.x, y, title, { size: 40, weight: 700, fill: C.dim } ),
		text( AREA.x, y + 70, other, { size: 44, weight: 700 } ), rect( BX, y + 22, BW, 66, { fill: C.dim, rx: 8 } ),
		text( AREA.x, y + 156, 'WebP', { size: 44, weight: 700, fill: C.sun } ), rect( BX, y + 108, BW * share, 66, { fill: C.sun, rx: 8 } ),
	] );

	d.add(
		group( 'pair', [
			pixels( jpegOver.map( css ), LX ), pixels( webpOver.map( css ), RX ),
			label( LX + SIDE / 2, 'JPEG: a box', C.warn ), label( RX + SIDE / 2, 'WebP: a cut-out', C.good ),
		] ),
		bars( 'lossy', 620, 'lossy, typical size', 'JPEG', LOSSY ), bars( 'lossless', 850, 'lossless, typical size', 'PNG', LOSSLESS ),
		card( [[ 'alpha', 'ALPHA', 'yes', true ], [ 'bits', 'BITS', '8', false ], [ 'hdr', 'HDR', 'no', false ], [ 'use', 'USED FOR', 'cut-outs', true ]] ),
	);

	const lossy = d.cue( 'It has a lossy mode' ), both = d.cue( 'And both modes' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#lossy, #lossless', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// smaller than JPEG, and than PNG
	fade( '#pair', 0, lossy - 0.3 );
	fade( '#lossy', 1, d.cue( 'clearly smaller' ) - 0.6 );
	fade( '#lossless', 1, d.cue( 'It has a separate' ) );

	// alpha, in both
	fade( '#lossy, #lossless', 0, both - 0.3 );
	fade( '#pair', 1, both );
	chip( 'alpha', d.cue( 'an alpha channel' ) );
	chip( 'bits', d.cue( 'eight bits per channel' ) );
	chip( 'hdr', d.cue( 'so there is no HDR' ) );
	chip( 'use', d.cue( 'For colour textures' ) );

}
