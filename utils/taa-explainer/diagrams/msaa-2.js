// MSAA arrives in 2001, and its two catches: it shades once, so what is inside a triangle still aliases, and it multiplies the memory.

import { C, SAFE, circle, group, line, panel, rect, text } from '../shared/draw.js';
import { css, moved, sample, view } from '../shared/taa2d.js';
import { EDGE, SAMPLES, pixel, resolve } from './_msaa.js';

// a texture of fine stripes on a triangle that covers the pixel: the centre of the pixel is on a stripe
const BASE = [ 0.4, 0.26, 0.07 ], STRIPE = [ 1, 0.8, 0.4 ], PERIOD = 0.2;
const TEXTURE = { background: [ 0, 0, 0 ], shapes: [
	{ points: [[ - 1, - 1 ], [ 2, - 1 ], [ 2, 2 ], [ - 1, 2 ]], color: BASE },
	...Array.from( { length: 15 }, ( _, i ) => {

		const x = 0.5 + ( i - 7 ) * PERIOD;
		return { points: [[ x - 0.05, - 1 ], [ x + 0.05, - 1 ], [ x + 0.05, 2 ], [ x - 0.05, 2 ]], color: STRIPE };

	} ),
] };

export default function ( d ) {

	const { tl } = d;

	// the years, and the one of MSAA

	const axisY = 262, X = ( year ) => SAFE.x + 30 + ( year - 2000 ) * 150;

	d.add( group( 'era', [
		group( 'axis', [
			line( SAFE.x, axisY, SAFE.right, axisY, { stroke: C.faint, sw: 3 } ),
			Array.from( { length: 12 }, ( _, i ) => line( X( 2000 + i ), axisY - 9, X( 2000 + i ), axisY + 9, { stroke: C.faint, sw: 3 } ) ),
		] ),
		line( X( 2001 ), axisY, X( 2010 ), axisY, { id: 'reign', stroke: C.sun, sw: 10, draw: true } ),
		text( X( 2010 ), axisY - 34, 'MSAA', { id: 'reign-name', size: 44, weight: 900, fill: C.sun, anchor: 'end' } ),
		group( 'year', [
			circle( X( 2001 ), axisY, 13, { fill: C.sun, stroke: C.ground, sw: 4 } ),
			text( X( 2001 ) - 8, axisY - 34, '2001', { size: 60, weight: 900, mono: true, fill: C.sun } ),
		] ),
		text( X( 2001 ) + 180, axisY - 36, 'GeForce 3', { id: 'card', size: 44, weight: 700 } ),
	] ) );

	// the first catch: an edge is smoothed, a texture inside a triangle is not

	const size = 200, px = 150, rowA = 418, rowB = 645;
	const edge = pixel( 'edge', px, rowA, size, EDGE, { msaa: true, count: false } );
	const still = pixel( 'tex', px, rowB, size, TEXTURE, { msaa: true, count: false } );
	const slid = moved( TEXTURE, PERIOD / 2, 0 ), [ sx, sy, sw ] = still.sw, lx = sx + sw + 36;

	d.add( panel( SAFE.x, 330, 834, 540, { id: 'box-1' } ), text( SAFE.x + 34, 388, 'Only edges', { id: 'head-1', size: 40, weight: 900 } ) );
	d.add( edge.svg, group( 'edge-note', [ text( lx, rowA + size / 2 - 6, 'an edge', { size: 30, weight: 700 } ), text( lx, rowA + size / 2 + 32, 'smoothed', { size: 28, weight: 700, fill: C.good } ) ] ) );

	// half a stripe later the centre is between two stripes: the one shade, and the pixel, change
	d.add( still.svg, group( 'tex-b', [
		[[ 0.5, 0.5 ], ...SAMPLES ].map( ( [ x, y ] ) => circle( px + x * size, rowB + y * size, size * 0.042, { fill: css( sample( slid, 0.5, 0.5 ).color ), stroke: C.ink, sw: 2.5 } ) ),
		rect( sx, sy, sw, sw, { fill: css( resolve( slid, true ).color ), stroke: C.dim, sw: 2 } ),
	] ) );
	d.add( group( 'tex-note', [ text( lx, rowB + size / 2 - 6, 'a texture', { size: 30, weight: 700 } ), text( lx, rowB + size / 2 + 32, 'one shade: shimmers', { id: 'tex-flaw', size: 28, weight: 700, fill: C.warn } ) ] ) );

	// the second catch: every sample of every pixel is stored

	const cell = 26, bx = 1050, by = 572, step = 44, v = view( bx, by, cell );

	d.add( panel( 990, 330, 834, 540, { id: 'box-2' } ), text( 1024, 388, 'Memory', { id: 'head-2', size: 40, weight: 900 } ) );
	d.add( [ 3, 2, 1 ].map( ( i ) => rect( bx + i * step, by - i * step, 16 * cell, 9 * cell, { fill: C.panel, stroke: C.warn, sw: 3, cls: 'more' } ) ) );
	d.add( group( 'buffer', [ rect( bx, by, 16 * cell, 9 * cell, { fill: C.ground } ), v.grid( 16, 9, { stroke: C.faint } ), rect( bx, by, 16 * cell, 9 * cell, { stroke: C.ink, sw: 3 } ) ] ) );
	d.add( group( 'times', [ text( bx + 16 * cell + 3 * step + 24, by - 40, '× samples', { size: 40, weight: 900, fill: C.warn } ), text( bx + 16 * cell + 3 * step + 24, by, 'per pixel', { size: 28, fill: C.dim } ) ] ) );

	// the timeline

	// the years start in the middle of the frame, and move up to make room for the catches
	tl.set( '#era', { y: 260 }, 0 ).show( '#axis', 0.2 ).show( '#year', d.cue( '2001' ), { scale: 0.4 } ).show( '#card', d.cue( 'GeForce 3' ), { x: - 16 } );
	tl.set( '#reign', { opacity: 0 }, 0 ).set( '#reign', { opacity: 1 }, d.cue( 'became a common choice' ) ).draw( '#reign', d.cue( 'became a common choice' ), { duration: 1.2 } ).show( '#reign-name', d.cue( 'became a common choice', 0.8 ) );

	const catches = d.cue( 'two catches' );

	tl.to( '#era', { y: 0, opacity: 0.5, duration: 0.5, ease: 'power2.inOut' }, catches - 0.3 ).show( '#box-1, #box-2', catches + 0.1, { y: 16, stagger: 0.2 } );

	const first = d.cue( 'It smooths the edges' );

	tl.show( '#head-1', first, { x: - 16 } ).show( '#edge, #edge-note', first + 0.3 ).draw( '#edge .link', first + 0.3, { duration: 0.4 } );

	const inside = d.cue( 'not shimmering textures' );

	tl.show( '#tex, #tex-note', inside ).draw( '#tex .link', inside, { duration: 0.4 } ).show( '#tex-b', inside + 0.6, { duration: 0.5 } );

	// the texture slides half a stripe to and fro, and the pixel flips with it
	for ( let k = 0, at = inside + 0.6; at < d.duration - 0.6; k ++, at += 0.6 ) {

		tl.to( '#tex-art', { x: k % 2 === 0 ? size * PERIOD / 2 : 0, duration: 0.5, ease: 'power1.inOut' }, at );
		if ( k > 0 ) tl.to( '#tex-b', { opacity: k % 2 === 0 ? 1 : 0, duration: 0.5, ease: 'power1.inOut' }, at );

	}

	const memory = d.cue( 'And it still needs' );

	tl.show( '#head-2', memory, { x: - 16 } ).show( '#buffer', memory + 0.2 );
	tl.show( '.more', d.cue( 'several times the memory' ), { stagger: 0.18, x: - step, y: step } ).show( '#times', d.cue( 'several times the memory', 0.5 ) );

}
