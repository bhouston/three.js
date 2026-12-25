// The last frame and this frame as two grids of pixels, with a block of pixels that moved between them. One pixel of
// the block in this frame, its motion vector, the pixel that vector leads back to in the last frame, and the two
// colours blended. Then a pixel over eight frames: every frame alone is noisy, and their running average settles.
// The block, the vector, the blend and the average of seeded noisy samples are computed.

import { C, arrow, circle, group, rect, text } from '../shared/draw.js';

const N = 8, CELL = 52, SIZE = N * CELL, TOP = 640, LEFT = [ 90, 574 ]; // the last frame and this frame
const WAS = [ 1, 3 ], MOTION = [ 3, - 1 ], BLOCK = 3; // the corner of the block in the last frame, and how it moved
const BASE = [ 41, 230, 255 ];
const FRAMES = 8, SWATCH = 96, GAP = 16;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const css = ( level ) => `rgb(${ BASE.map( ( v ) => Math.round( Math.min( 1, level ) * v ) ).join( ',' ) })`;

// How bright the surface of the block is at one of its pixels: it is the same surface in both frames.
const surface = ( u, v ) => 0.4 + 0.1 * ( ( u * 2 + v ) % 4 );

export default function ( d ) {

	const { tl } = d, random = mulberry32( 2 );

	// what this frame renders: the surface, with the noise of one sample
	const noisy = Array.from( { length: BLOCK * BLOCK }, ( _, k ) => surface( k % BLOCK, Math.floor( k / BLOCK ) ) * ( 1 + 0.9 * ( random() * 2 - 1 ) ) );

	const frame = ( left, corner, level, name ) => [
		rect( left - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
		...Array.from( { length: N * N }, ( _, k ) => {

			const i = k % N, j = Math.floor( k / N ), u = i - corner[ 0 ], v = j - corner[ 1 ], inside = u >= 0 && u < BLOCK && v >= 0 && v < BLOCK;
			return rect( left + i * CELL + 2, TOP + j * CELL + 2, CELL - 4, CELL - 4, { fill: inside ? css( level( u, v ) ) : C.ground, rx: 4 } );

		} ),
		text( left + SIZE / 2, TOP - 30, name, { size: 44, weight: 700, anchor: 'middle' } ),
	];

	// the pixel in the middle of the block in this frame, and where its motion vector leads back to
	const now = [ WAS[ 0 ] + MOTION[ 0 ] + 1, WAS[ 1 ] + MOTION[ 1 ] + 1 ], before = [ now[ 0 ] - MOTION[ 0 ], now[ 1 ] - MOTION[ 1 ] ];
	const centre = ( left, [ i, j ] ) => [ left + ( i + 0.5 ) * CELL, TOP + ( j + 0.5 ) * CELL ];
	const local = [ before[ 0 ] - WAS[ 0 ], before[ 1 ] - WAS[ 1 ] ];

	if ( local.some( ( v ) => v < 0 || v >= BLOCK ) ) throw new Error( 'temporal-reprojection: the motion vector does not lead back to the block.' );

	const old = surface( ...local ), fresh = noisy[ 1 + BLOCK ], blended = ( old + fresh ) / 2;

	if ( Math.abs( fresh - old ) < 0.15 ) throw new Error( 'temporal-reprojection: the new sample does not differ from the old colour.' );

	const ring = ( id, at, opts ) => circle( ...at, 36, { id, fill: 'none', stroke: C.ink, sw: 7, ...opts } );

	// an arrow between two pixels, from ring to ring
	const between = ( left, from, to, opts ) => {

		const a = centre( left, from ), b = centre( left, to ), length = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), u = [ ( b[ 0 ] - a[ 0 ] ) / length, ( b[ 1 ] - a[ 1 ] ) / length ];
		return arrow( a[ 0 ] + u[ 0 ] * 40, a[ 1 ] + u[ 1 ] * 40, b[ 0 ] - u[ 0 ] * 44, b[ 1 ] - u[ 1 ] * 44, { stroke: C.sun, sw: 10, head: 28, ...opts } );

	};

	d.add( group( 'frames', [
		frame( LEFT[ 0 ], WAS, surface, 'last frame' ),
		frame( LEFT[ 1 ], [ WAS[ 0 ] + MOTION[ 0 ], WAS[ 1 ] + MOTION[ 1 ] ], ( u, v ) => noisy[ u + v * BLOCK ], 'this frame' ),
		group( 'vector', [ ring( null, centre( LEFT[ 1 ], before ), { stroke: C.dim, dash: '12 10' } ), between( LEFT[ 1 ], before, now ) ] ),
		ring( 'here', centre( LEFT[ 1 ], now ) ),
		group( 'back', [ ring( null, centre( LEFT[ 0 ], now ), { stroke: C.dim, dash: '12 10' } ), between( LEFT[ 0 ], now, before ) ] ),
		ring( 'there', centre( LEFT[ 0 ], before ) ),
	] ) );

	// the two colours and their blend
	const swatch = ( x, level, label, fill ) => [ rect( x, 1098, 96, 96, { fill: css( level ), stroke: C.ink, sw: 5, rx: 8 } ), text( x + 112, 1162, label, { size: 44, weight: 700, fill } ) ];

	d.add(
		group( 'old', swatch( 90, old, 'old' ) ),
		group( 'new', [ text( 310, 1164, '+', { size: 56, weight: 700, anchor: 'middle' } ), swatch( 356, fresh, 'new' ) ] ),
		group( 'mix', [ text( 606, 1164, '=', { size: 56, weight: 700, anchor: 'middle' } ), swatch( 652, blended, 'blend', C.good ) ] ),
	);

	// one pixel over the frames: each sample alone, and the average of all of them so far
	const level = surface( 1, 1 ), samples = Array.from( { length: FRAMES }, () => level * ( 1 + 0.9 * ( random() * 2 - 1 ) ) );
	const average = samples.map( ( _, k ) => samples.slice( 0, k + 1 ).reduce( ( a, b ) => a + b ) / ( k + 1 ) );
	const error = ( values ) => values.reduce( ( a, v ) => a + Math.abs( v - level ), 0 ) / values.length;

	if ( error( average.slice( FRAMES / 2 ) ) * 3 > error( samples ) || Math.abs( average.at( - 1 ) - level ) * 4 > error( samples ) ) throw new Error( 'temporal-reprojection: the average does not settle.' );

	const x0 = 540 - ( FRAMES * SWATCH + ( FRAMES - 1 ) * GAP ) / 2;
	const row = ( y, values, cls, name, fill ) => [
		text( x0, y - 28, name, { size: 44, weight: 700, fill } ),
		...values.map( ( v, k ) => rect( x0 + k * ( SWATCH + GAP ), y, SWATCH, SWATCH, { fill: css( v ), stroke: C.edge, sw: 4, rx: 8, cls } ) ),
	];

	d.add( group( 'rows', [
		row( 690, samples, 'sample', 'each frame alone', C.warn ),
		row( 950, average, 'sum', 'all frames so far', C.good ),
		rect( x0 + ( FRAMES - 1 ) * ( SWATCH + GAP ) - 8, 942, SWATCH + 16, SWATCH + 16, { id: 'settled', stroke: C.good, sw: 8, rx: 12 } ),
	] ) );

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const builds = d.cue( 'Now each frame builds' ), span = ( d.cue( 'It is the foundation' ) - builds ) / FRAMES;

	tl.set( '#old, #new, #mix, #rows, .sample, .sum, #settled', { opacity: 0 }, 0 );

	// the motion vector, built up
	off( '#vector, #here, #back, #there', d.cue( 'most of what you see' ) );
	on( '#here', d.cue( 'For every pixel' ) );
	on( '#vector', d.cue( 'how its surface moved' ) );
	on( '#back', d.cue( 'Follow it backward' ) );
	on( '#there', d.cue( 'you land on' ) );
	on( '#old', d.cue( 'Read the colour there' ) );
	on( '#new', d.cue( 'blend it with' ) );
	on( '#mix', d.cue( 'the new one' ) );

	// the frames stack
	off( '#frames, #old, #new, #mix', builds - 0.3 );
	on( '#rows', builds );
	tl.to( '.sample', { opacity: 1, duration: 0.2, stagger: span }, builds );
	tl.to( '.sum', { opacity: 1, duration: 0.2, stagger: span }, builds + 0.15 );
	on( '#settled', d.cue( 'It is the foundation' ) );

	// back to the first picture
	off( '#rows', d.end - 0.3 );
	on( '#frames', d.end );

}
