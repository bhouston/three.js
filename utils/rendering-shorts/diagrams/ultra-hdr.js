// An Ultra HDR JPEG, computed on a small generated HDR scene (linear values, the lamp far above 1). The base image is
// the scene brought under white, block by block, and stored as 8-bit sRGB; the gain map, at half the resolution, stores
// in 8 bits the log2 of how much brighter the scene is, between no gain and the largest. Recombining them as
// base x 2^gain gives the scene back, and the bar is the recovered value of the brightest pixel against white.
// Below, the spec card of the image-format shorts.

import { C, AREA, group, rect, text } from '../shared/draw.js';

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const N = 8, M = N / 2, CELL = 33, SIDE = N * CELL, XS = [ AREA.x, AREA.cx - SIDE / 2, AREA.right - SIDE ], TOP = 600;
const LAMP = [ 2, 1 ]; // the block of the gain map that holds the lamp

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( encode( Math.min( 1, v ) ) * 255 ) ).join( ',' ) })`;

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

	const { tl } = d, random = mulberry32( 3 );

	// the scene, in linear light: an evening sky over a floor, and a lamp whose glow spills around it
	const boost = ( bx, by ) => bx === LAMP[ 0 ] && by === LAMP[ 1 ] ? 14 : Math.abs( bx - LAMP[ 0 ] ) <= 1 && Math.abs( by - LAMP[ 1 ] ) <= 1 ? 2.2 : 1;
	const scene = Array.from( { length: N * N }, ( _, i ) => {

		const x = i % N, y = Math.floor( i / N ), grain = 0.85 + 0.3 * random(), light = boost( Math.floor( x / 2 ), Math.floor( y / 2 ) );
		const c = y < 6 ? [ 0.1 + 0.05 * y, 0.14 + 0.06 * y, 0.38 + 0.03 * y ] : [ 0.3, 0.22, 0.14 ];

		return ( light > 10 ? [ 0.9, 0.82, 0.6 ] : c ).map( ( v ) => v * grain * light );

	} );

	const block = ( i ) => Math.floor( Math.floor( i / N ) / 2 ) * M + Math.floor( i % N / 2 );

	// how much brighter than white each block of the scene is, and the most
	const gains = Array.from( { length: M * M }, ( _, b ) => Math.max( 1, ...scene.filter( ( _, i ) => block( i ) === b ).flat() ) ), most = Math.log2( Math.max( ...gains ) );

	// what the file holds: the base image and the gain map, 8 bits each
	const base = scene.map( ( c, i ) => c.map( ( v ) => Math.round( encode( v / gains[ block( i ) ] ) * 255 ) ) );
	const map = gains.map( ( g ) => Math.round( Math.log2( g ) / most * 255 ) );

	// the scene, recovered
	const hdr = base.map( ( c, i ) => c.map( ( v ) => decode( v / 255 ) * 2 ** ( map[ block( i ) ] / 255 * most ) ) );
	const error = Math.max( ...hdr.map( ( c, i ) => Math.max( ...c.map( ( v, k ) => Math.abs( v - scene[ i ][ k ] ) / Math.max( 0.1, scene[ i ][ k ] ) ) ) ) );
	const peak = Math.max( ...hdr.flat() ), times = Math.round( peak );

	if ( error > 0.05 ) throw new Error( `ultra-hdr: base x gain is ${ error.toFixed( 3 ) } away from the scene.` );
	if ( peak < 4 || base.flat().some( ( v ) => v > 255 ) ) throw new Error( 'ultra-hdr: the highlights are not many times brighter than white.' );

	const grey = ( v ) => `rgb(${ v },${ v },${ v })`;
	const frame = ( k ) => rect( XS[ k ], TOP, SIDE, SIDE, { stroke: C.ink, sw: 4 } );
	const name = ( k, content, opts = {} ) => text( XS[ k ] + SIDE / 2, TOP + SIDE + 50, content, { size: 38, weight: 700, anchor: 'middle', ...opts } );
	const sign = ( x, content ) => text( x, TOP + SIDE / 2 + 22, content, { size: 64, weight: 900, anchor: 'middle', fill: C.sun } );
	const BY = 944, unit = AREA.w / ( times + 1 ); // the bar of brightness: pixels for one white

	d.add(
		rect( AREA.x - 20, 560, AREA.w + 40, 500, { fill: C.ground, opacity: 0.9, rx: 16 } ), // the grid of the theme is kept away from the pictures
		group( 'base', [
			base.map( ( c, i ) => rect( XS[ 0 ] + i % N * CELL, TOP + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill: `rgb(${ c.join( ',' ) })` } ) ),
			frame( 0 ), name( 0, '8-bit JPEG', { id: 'n-base' } ),
		] ),
		group( 'gain', [
			map.map( ( g, b ) => rect( XS[ 1 ] + b % M * 2 * CELL, TOP + Math.floor( b / M ) * 2 * CELL, 2 * CELL + 0.6, 2 * CELL + 0.6, { fill: grey( g ) } ) ),
			frame( 1 ), name( 1, 'gain map', { id: 'n-gain' } ), sign( ( XS[ 0 ] + SIDE + XS[ 1 ] ) / 2, '×' ),
		] ),
		group( 'here', [
			rect( XS[ 1 ] + LAMP[ 0 ] * 2 * CELL, TOP + LAMP[ 1 ] * 2 * CELL, 2 * CELL, 2 * CELL, { stroke: C.sun, sw: 8 } ),
			rect( XS[ 0 ] + LAMP[ 0 ] * 2 * CELL, TOP + LAMP[ 1 ] * 2 * CELL, 2 * CELL, 2 * CELL, { stroke: C.sun, sw: 8 } ),
			name( 1, `× ${ Math.round( gains[ LAMP[ 1 ] * M + LAMP[ 0 ] ] ) } here`, { fill: C.sun } ),
		] ),
		group( 'hdr', [
			hdr.map( ( c, i ) => rect( XS[ 2 ] + i % N * CELL, TOP + Math.floor( i / N ) * CELL, CELL + 0.6, CELL + 0.6, { fill: css( c ) } ) ),
			hdr.map( ( c, i ) => Math.max( ...c ) > 1 ? rect( XS[ 2 ] + i % N * CELL + 4, TOP + Math.floor( i / N ) * CELL + 4, CELL - 8, CELL - 8, { stroke: C.sun, sw: 5 } ) : '' ),
			frame( 2 ), name( 2, 'HDR' ), sign( ( XS[ 1 ] + SIDE + XS[ 2 ] ) / 2, '=' ),
		] ),
		group( 'bar', [
			rect( AREA.x, BY, AREA.w, 60, { fill: C.panel, stroke: C.edge, sw: 4 } ),
			`<rect id="fill" x="${ AREA.x }" y="${ BY }" width="${ ( peak * unit ).toFixed( 1 ) }" height="60" fill="${ C.sun }" />`,
			rect( AREA.x, BY, unit, 60, { fill: '#ffffff' } ),
			text( AREA.x + peak * unit - 16, BY + 44, `${ times } × white`, { id: 'times', size: 40, weight: 700, anchor: 'end', fill: C.ground } ),
			text( AREA.x, BY + 104, 'white', { size: 36, weight: 700 } ),
		] ),
		card( [[ 'alpha', 'ALPHA', 'no', false ], [ 'bits', 'BITS', '8 + map', true ], [ 'hdr', 'HDR', 'gain map', true ], [ 'use', 'USED FOR', 'env maps', true ]] ),
	);

	const main = d.cue( 'The main image' ), tucked = d.cue( 'Tucked in beside' ), every = d.cue( 'For every pixel' ), combine = d.cue( 'Combine the two' ), many = d.cue( 'with highlights' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );
	const chip = ( key, at ) => {

		fade( '#v-' + key, 1, at );
		tl.pulse( '#v-' + key, at, { amount: 1.3 } );

	};

	tl.set( '#here', { opacity: 0 }, 0 );
	fade( '#v-alpha, #v-bits, #v-hdr, #v-use', 0, 1.8 );

	// an ordinary JPEG, and a gain map beside it
	fade( '#gain, #hdr, #bar', 0, main - 0.3 );
	tl.pulse( '#n-base', main + 0.4, { amount: 1.15 } );
	fade( '#gain', 1, tucked + 0.8 );
	chip( 'bits', d.cue( 'called a gain map' ) );
	fade( '#n-gain', 0, every );
	fade( '#here', 1, every + 0.2 );

	// base times gain
	fade( '#here', 0, combine - 0.3 );
	fade( '#n-gain, #hdr', 1, combine );
	tl.set( '#fill', { attr: { width: + unit.toFixed( 1 ) } }, combine );
	tl.set( '#times', { opacity: 0 }, combine );
	fade( '#bar', 1, many - 0.4 );
	tl.to( '#fill', { attr: { width: + ( peak * unit ).toFixed( 1 ) }, duration: 1, ease: 'power2.out' }, many );
	fade( '#times', 1, many + 0.8 );
	tl.pulse( '#n-base', d.cue( 'The file stays' ) + 0.3, { amount: 1.15 } );

	chip( 'hdr', d.cue( 'That makes it' ) );
	chip( 'use', d.cue( 'environment maps' ) );
	chip( 'alpha', d.cue( 'It has no alpha' ) );

}
