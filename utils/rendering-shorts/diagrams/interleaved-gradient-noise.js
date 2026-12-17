// A grid of pixels whose greys are interleaved gradient noise (Jimenez), the formula as a pipeline of four steps, and a
// window of three by three pixels that slides over the grid with its nine values on a line from 0 to 1, beside the nine
// values of a seeded random grid. The greys and the values are computed, and that those of the noise are spread is checked.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const N = 12, CELL = 60, GX = 540 - N * CELL / 2, GY = 440, SMALL = 0.72;
const WINDOWS = [[ 1, 1 ], [ 5, 3 ], [ 8, 7 ]], PROBES = [[ 2, 3 ], [ 8, 1 ], [ 5, 6 ], [ 10, 9 ], [ 1, 8 ], [ 7, 4 ]];
const LX0 = 330, LX1 = 950, LINES = [ 1070, 1160 ];

const fract = ( v ) => v - Math.floor( v );
const ign = ( x, y ) => fract( 52.9829189 * fract( 0.06711056 * x + 0.00583715 * y ) );
const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( v * 255 ) ).join( ',' ) })`;

// A seeded generator of numbers in [ 0, 1 ).
function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The nine values of the window at ( x, y ), and the least distance between two of them.
const block = ( value, [ x, y ] ) => Array.from( { length: 9 }, ( _, i ) => value( x + i % 3, y + Math.floor( i / 3 ) ) );
const tightest = ( values ) => Math.min( ...[ ...values ].sort( ( a, b ) => a - b ).map( ( v, i, all ) => i === 0 ? 1 : v - all[ i - 1 ] ) );

export default function ( d ) {

	const { tl } = d, random = mulberry32( 11 ), dice = Array.from( { length: N * N }, () => random() ), rolled = ( x, y ) => dice[ y * N + x ];

	// spread: in every window of the grid, and more than the random values in the windows that are shown
	const all = Array.from( { length: ( N - 2 ) ** 2 }, ( _, i ) => [ i % ( N - 2 ), Math.floor( i / ( N - 2 ) ) ] );
	const mean = ( value ) => all.reduce( ( sum, at ) => sum + tightest( block( value, at ) ), 0 ) / all.length;

	if ( Math.min( ...all.map( ( at ) => tightest( block( ign, at ) ) ) ) < 0.04 ) throw new Error( 'interleaved-gradient-noise: two values of a block are close.' );
	if ( mean( ign ) < mean( rolled ) * 3 ) throw new Error( 'interleaved-gradient-noise: the blocks are not clearly more spread than random ones.' );
	if ( WINDOWS.some( ( at ) => tightest( block( rolled, at ) ) > 0.04 ) ) throw new Error( 'interleaved-gradient-noise: the random values of a window that is shown do not clump.' );

	// the grid: the first and the last picture
	d.add( group( 'grid', [
		Array.from( { length: N * N }, ( _, i ) => rect( GX + ( i % N ) * CELL, GY + Math.floor( i / N ) * CELL, CELL + 0.5, CELL + 0.5, { fill: grey( ign( i % N, Math.floor( i / N ) ) ) } ) ),
		rect( GX + PROBES[ 0 ][ 0 ] * CELL, GY + PROBES[ 0 ][ 1 ] * CELL, CELL, CELL, { id: 'probe', stroke: C.sun, sw: 10 } ),
		rect( GX + WINDOWS[ 0 ][ 0 ] * CELL, GY + WINDOWS[ 0 ][ 1 ] * CELL, CELL * 3, CELL * 3, { id: 'window', stroke: C.sun, sw: 12 } ),
	] ) );

	// the formula, a step at a time
	const steps = [ 'scale x and y, add', 'keep the fraction', 'scale', 'keep the fraction' ], out = Array.from( { length: N * N }, ( _, i ) => ign( i % N, Math.floor( i / N ) ) ).find( ( v ) => v > 0.6 && v < 0.8 ); // of one pixel, a light one

	d.add(
		steps.map( ( name, i ) => group( `step${ i }`, [
			i > 0 ? arrow( 540, 392 + i * 150, 540, 442 + i * 150, { stroke: C.dim, sw: 7, head: 20 } ) : '',
			rect( 190, 450 + i * 150, 700, 100, { fill: C.panel, stroke: i % 2 ? C.sun : C.bounce, sw: 6, rx: 22 } ),
			text( 540, 516 + i * 150, name, { size: 48, weight: 700, anchor: 'middle', fill: i % 2 ? C.sun : C.bounce } ),
		] ) ),
		group( 'out', [
			arrow( 540, 1006, 540, 1052, { stroke: C.dim, sw: 7, head: 20 } ),
			rect( 370, 1064, 120, 120, { fill: grey( out ), stroke: C.ink, sw: 5 } ),
			text( 520, 1142, out.toFixed( 2 ), { size: 60, weight: 700, mono: true } ),
		] ),
	);

	// the nine values of the window, of the noise and of a random grid
	const px = ( v ) => LX0 + v * ( LX1 - LX0 );
	const axis = ( y, name, fill ) => [
		text( 90, y + 14, name, { size: 40, weight: 700, fill } ),
		line( LX0, y, LX1, y, { stroke: C.dim, sw: 5 } ), line( LX0, y - 22, LX0, y + 22, { stroke: C.dim, sw: 5 } ), line( LX1, y - 22, LX1, y + 22, { stroke: C.dim, sw: 5 } ),
	];
	const dots = ( y, value, fill, name ) => block( value, WINDOWS[ 0 ] ).map( ( v, i ) => circle( px( v ), y, 13, { id: `${ name }${ i }`, fill, 'fill-opacity': 0.85, stroke: C.ground, sw: 3 } ) );

	d.add( group( 'values', [
		text( LX0, LINES[ 0 ] - 38, '0', { size: 36, weight: 700, anchor: 'middle', fill: C.dim } ), text( LX1, LINES[ 0 ] - 38, '1', { size: 36, weight: 700, anchor: 'middle', fill: C.dim } ),
		axis( LINES[ 0 ], 'this noise', C.sun ), axis( LINES[ 1 ], 'random', C.warn ),
		dots( LINES[ 0 ], ign, C.sun, 'a' ), dots( LINES[ 1 ], rolled, C.warn, 'b' ),
	] ) );

	const every = d.cue( 'for every pixel' ), jorge = d.cue( 'Jorge' ), take = d.cue( 'Take the pixel\'s x and y' ), result = d.cue( 'The result looks random' ), small = d.cue( 'any small block' );

	tl.set( '#probe, #window, #step0, #step1, #step2, #step3, #out, #values', { opacity: 0 }, 0 );

	// a number for every pixel
	tl.to( '#probe', { opacity: 1, duration: 0.2 }, every );
	PROBES.forEach( ( [ x, y ], i ) => tl.set( '#probe', { attr: { x: GX + x * CELL, y: GY + y * CELL } }, every + i * ( jorge - every ) / PROBES.length ) );
	tl.to( '#probe', { opacity: 0, duration: 0.2 }, jorge );

	// the four steps, and what comes out for one pixel
	tl.to( '#grid', { opacity: 0, duration: 0.3 }, take - 0.3 );
	[ 'Take the pixel\'s x and y', 'keep the fraction', 'scale again', 'and keep the fraction again' ].forEach( ( phrase, i ) => tl.to( `#step${ i }`, { opacity: 1, duration: 0.3 }, d.cue( phrase ) + ( i === 0 ? 0.2 : 0 ) ) );
	tl.to( '#out', { opacity: 1, duration: 0.3 }, ( d.cue( 'and keep the fraction again' ) + result ) / 2 + 0.3 );
	tl.to( '#step0, #step1, #step2, #step3, #out', { opacity: 0, duration: 0.3 }, result + 0.3 );
	tl.to( '#grid', { opacity: 1, duration: 0.3 }, result + 0.6 );

	// the window slides, and its nine values move on the two lines
	tl.to( '#grid', { scale: SMALL, svgOrigin: `540 ${ GY }`, duration: 0.5, ease: 'power2.inOut' }, small - 0.3 );
	tl.to( '#window, #values', { opacity: 1, duration: 0.3 }, small + 0.2 );

	const hop = ( d.end - small ) / WINDOWS.length;

	WINDOWS.slice( 1 ).forEach( ( at, k ) => {

		const when = small + ( k + 1 ) * hop, move = { duration: 0.5, ease: 'power2.inOut' };

		tl.to( '#window', { attr: { x: GX + at[ 0 ] * CELL, y: GY + at[ 1 ] * CELL }, ...move }, when );
		block( ign, at ).forEach( ( v, i ) => tl.to( `#a${ i }`, { attr: { cx: + px( v ).toFixed( 1 ) }, ...move }, when ) );
		block( rolled, at ).forEach( ( v, i ) => tl.to( `#b${ i }`, { attr: { cx: + px( v ).toFixed( 1 ) }, ...move }, when ) );

	} );

	// back to the first picture
	tl.to( '#window, #values', { opacity: 0, duration: 0.3 }, d.duration - 0.7 );
	tl.to( '#grid', { scale: 1, svgOrigin: `540 ${ GY }`, duration: 0.4, ease: 'power2.inOut' }, d.duration - 0.5 );

}
