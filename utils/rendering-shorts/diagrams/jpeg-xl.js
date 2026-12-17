// JPEG XL as one format with three uses, each computed on a small generated image. A colour texture through a lossy
// path in the manner of its VarDCT mode (a DCT of the block and a quantiser): close, not equal. A normal map through
// the lossless path of its modular mode (each value predicted by the gradient of its neighbours, the residual kept):
// equal. An environment map as 32-bit floats in linear light: the sun stays far above white.
// Below, the spec card of the image-format shorts.

import { C, AREA, group, path, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const N = 8, CELL = 33, SIDE = N * CELL, XS = [ AREA.x, AREA.cx - SIDE / 2, AREA.right - SIDE ], TOP = 768;
const STEP = 14; // the quantiser of the lossy path
const SUN = [ 5, 2 ]; // the pixel of the environment map that holds the sun

const BASIS = Array.from( { length: N }, ( _, u ) => Array.from( { length: N }, ( _, x ) => Math.cos( ( 2 * x + 1 ) * u * Math.PI / ( 2 * N ) ) * Math.sqrt( ( u === 0 ? 1 : 2 ) / N ) ) );
const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.min( 255, Math.max( 0, Math.round( v ) ) ) ).join( ',' ) })`;
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;

// lossy: the DCT of a channel, each frequency rounded to a step, and back
function lossy( plane ) {

	const kept = [];

	for ( let v = 0; v < N; v ++ ) for ( let u = 0; u < N; u ++ ) {

		let sum = 0;
		for ( let y = 0; y < N; y ++ ) for ( let x = 0; x < N; x ++ ) sum += BASIS[ v ][ y ] * BASIS[ u ][ x ] * plane[ y * N + x ];
		kept.push( Math.round( sum / STEP ) * STEP );

	}

	return plane.map( ( _, i ) => {

		let sum = 0;
		for ( let v = 0; v < N; v ++ ) for ( let u = 0; u < N; u ++ ) sum += BASIS[ v ][ Math.floor( i / N ) ] * BASIS[ u ][ i % N ] * kept[ v * N + u ];
		return Math.round( sum );

	} );

}

// lossless: the gradient predictor, left + upper - upper-left, kept between left and upper
function gradient( plane, i ) {

	const x = i % N, y = Math.floor( i / N ), a = x > 0 ? plane[ i - 1 ] : y > 0 ? plane[ i - N ] : 0, b = y > 0 ? plane[ i - N ] : a, c = x > 0 && y > 0 ? plane[ i - N - 1 ] : a;
	return Math.min( Math.max( a, b ), Math.max( Math.min( a, b ), a + b - c ) );

}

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

	const { tl } = d, random = mulberry32( 11 );
	const channels = ( image, code ) => {

		const planes = [ 0, 1, 2 ].map( ( k ) => code( image.map( ( c ) => c[ k ] ) ) );
		return image.map( ( _, i ) => planes.map( ( plane ) => plane[ i ] ) );

	};

	// a colour texture: painted planks with a grain
	const colour = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), grain = ( random() - 0.5 ) * 14;
		return mix( [ 190, 90, 50 ], [ 235, 170, 80 ], 0.5 + 0.5 * Math.sin( x * 0.9 + y * 0.25 ) ).map( ( v ) => Math.round( v + grain ) );

	} );
	const close = channels( colour, lossy ), off = Math.sqrt( colour.reduce( ( sum, c, i ) => sum + c.reduce( ( s, v, k ) => s + ( v - close[ i ][ k ] ) ** 2, 0 ), 0 ) / ( 3 * N * N ) ) / 255;

	if ( off === 0 || off > 0.03 ) throw new Error( `jpeg-xl: the lossy texture is ${ off.toFixed( 3 ) } away.` );

	// a normal map of a bump, through the predictor and back
	const height = ( x, y ) => 1.6 * Math.exp( - ( ( x - 3.5 ) ** 2 + ( y - 3.5 ) ** 2 ) / 7 );
	const normals = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), n = [ height( x - 0.5, y ) - height( x + 0.5, y ), height( x, y - 0.5 ) - height( x, y + 0.5 ), 1 ], length = Math.hypot( ...n );
		return n.map( ( v ) => Math.round( ( v / length * 0.5 + 0.5 ) * 255 ) );

	} );
	const exact = channels( normals, ( plane ) => {

		const residual = plane.map( ( v, i ) => v - gradient( plane, i ) ), back = [];

		residual.forEach( ( r, i ) => back.push( r + gradient( back, i ) ) );
		return back;

	} );

	if ( normals.some( ( c, i ) => c.some( ( v, k ) => v !== exact[ i ][ k ] ) ) ) throw new Error( 'jpeg-xl: the normal map does not come back exactly.' );

	// an environment map: a sky in linear light, with the sun in one pixel, as 32-bit floats
	const sky = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N );
		if ( x === SUN[ 0 ] && y === SUN[ 1 ] ) return [ 64, 60, 52 ];
		return y < 6 ? mix( [ 0.12, 0.3, 0.8 ], [ 0.6, 0.7, 0.85 ], y / 5 ) : [ 0.2, 0.16, 0.1 ];

	} );
	const floats = new Float32Array( sky.flat() ), most = Math.max( ...floats );

	if ( most < 4 || sky.flat().some( ( v, i ) => Math.abs( floats[ i ] - v ) > 1e-6 * v ) ) throw new Error( 'jpeg-xl: the floats do not hold the sun.' );

	const column = ( k, fills, title, mode, extra = '' ) => group( 'use' + k, [
		text( XS[ k ] + SIDE / 2, TOP - 18, title, { size: 38, weight: 700, anchor: 'middle' } ),
		fills.map( ( fill, i ) => rect( XS[ k ] + i % N * CELL, TOP + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill } ) ),
		rect( XS[ k ], TOP, SIDE, SIDE, { stroke: C.ink, sw: 4 } ), extra,
		rect( XS[ k ] + 10, TOP + SIDE - 64, mode.length * 20 + 36, 54, { fill: C.ground, rx: 8 } ),
		text( XS[ k ] + 28, TOP + SIDE - 26, mode, { size: 36, weight: 700, fill: C.sun } ),
	] );
	const BW = 460, mid = ( k ) => XS[ k ] + SIDE / 2;

	d.add(
		rect( AREA.cx - BW / 2, 596, BW, 80, { fill: C.sun, rx: 14 } ),
		text( AREA.cx, 654, 'JPEG XL', { size: 54, weight: 900, anchor: 'middle', fill: C.ground } ),
		path( `M ${ AREA.cx } 676 V 700 M ${ mid( 0 ) } 716 V 700 H ${ mid( 2 ) } V 716`, { stroke: C.ink, sw: 5 } ),
		column( 0, close.map( css ), 'colour', 'lossy' ),
		column( 1, exact.map( css ), 'normal map', 'lossless' ),
		column( 2, sky.map( ( c ) => css( c.map( ( v ) => encode( Math.min( 1, v ) ) * 255 ) ) ), 'environment', `float: ${ Math.round( most ) }×`, rect( XS[ 2 ] + SUN[ 0 ] * CELL, TOP + SUN[ 1 ] * CELL, CELL, CELL, { stroke: C.sun, sw: 6 } ) ),
		text( AREA.cx, 560, 'not in every browser', { id: 'catch', size: 42, weight: 700, anchor: 'middle', fill: C.warn } ),
		card( [[ 'alpha', 'ALPHA', 'yes', true ], [ 'bits', 'BITS', '32 float', true ], [ 'hdr', 'HDR', 'linear', true ], [ 'use', 'USED FOR', 'all three', true ]] ),
	);

	const lossyAt = d.cue( 'It has a lossy mode' ), lossless = d.cue( 'a lossless mode' ), float = d.cue( 'it can store up to' ), one = d.cue( 'So one format covers' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#catch', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// lossy, lossless, and float
	fade( '#use1, #use2', 0.15, lossyAt );
	fade( '#use0', 0.15, lossless );
	fade( '#use1', 1, lossless );
	chip( 'alpha', d.cue( 'It has alpha' ) );
	fade( '#use1', 0.15, float );
	fade( '#use2', 1, float );
	chip( 'bits', d.cue( 'thirty-two bit' ) );
	chip( 'hdr', d.cue( 'in linear light' ) );

	// one format for all three
	fade( '#use2', 0.15, one );
	chip( 'use', one + 0.3 );
	fade( '#use0', 1, d.cue( 'colour textures' ) );
	fade( '#use1', 1, d.cue( 'exact data' ) );
	fade( '#use2', 1, d.cue( 'true HDR' ) );

	fade( '#catch', 1, d.cue( 'The catch is support' ) );
	fade( '#catch', 0, d.end );

}
