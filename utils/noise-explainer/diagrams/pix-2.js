// The hash function: integers in, their bits scrambled, a value out that has nothing to do with the input, so a grid
// of it is white noise. Then the one-liner on a sine, far from the origin where its patterns show, and PCG in four dimensions.

import { C, SAFE, arrow, group, rect, text } from '../shared/draw.js';
import { hash, lattice, pcg4d, sineHash } from '../shared/noise.js';
import { pixels, swatch } from './_pix.js';

// Where the sine one-liner is drawn: only millions of pixels from the origin does single precision run out and a pattern show.
const FAR = 3000000;

const bits = ( value, from ) => ( value >>> 0 ).toString( 2 ).padStart( 32, '0' ).slice( from, from + 16 );

export default function ( d ) {

	const { tl } = d;
	const X = SAFE.x, GY = 250, N = 48, CELL = 10, G = N * CELL, GL = 840, GR = 1344;

	// two pixels one bit apart, and what the hash makes of them
	const column = ( x, px, py, other ) => {

		const out = pcg4d( px, py, 0, 0x9e3779b9 )[ 0 ], xb = bits( px, 16 ), ob = bits( other, 16 );
		const marked = [ ...xb ].map( ( bit, i ) => [ bit, bit === ob[ i ] ? C.ink : C.sun ] );

		return [
			group( null, [
				text( x, 300, `pixel ( ${ px }, ${ py } )`, { size: 30, weight: 700 } ),
				text( x, 352, [ [ 'x ', C.dim ], ...marked ], { size: 30, mono: true } ),
				text( x, 396, [ [ 'y ', C.dim ], bits( py, 16 ) ], { size: 30, mono: true } ),
			], { cls: 'in' } ),
			group( null, [
				arrow( x + 162, 500, x + 162, 548, { stroke: C.sun } ),
				text( x + 36, 590, bits( out, 0 ), { size: 30, mono: true, fill: C.sun } ),
			], { cls: 'out' } ),
			swatch( x + 128, 622, 68, out / 2 ** 32, { cls: 'val' } ),
		];

	};

	// four integers in, four values out
	const IN = [ 4, 3, 1, 2 ], OUT = pcg4d( ...IN ).map( ( v ) => v / 2 ** 32 ), slot = ( k ) => X + k * 172;
	const QC = 12, Q = 24 * QC, QX = 1024, QY = 226, QS = Q + 44;

	d.add(
		text( X, 222, 'Hash function', { id: 'head', size: 52, weight: 900 } ),
		group( 'flow', [
			column( X, 4, 3, 5 ),
			column( X + 374, 5, 3, 4 ),
			group( 'scramble', [
				arrow( X + 162, 414, X + 162, 438, { stroke: C.sun } ),
				arrow( X + 536, 414, X + 536, 438, { stroke: C.sun } ),
				rect( X, 440, 698, 58, { fill: C.panel, stroke: C.sun, sw: 2.5, rx: 12 } ),
				text( X + 349, 479, 'scramble the bits', { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ),
			] ),
		] ),

		group( 'lat', [
			pixels( GL, GY, N, N, CELL, ( i, j ) => lattice( i, j ) ),
			text( GL, GY + G + 44, 'lattice', { size: 30, fill: C.dim } ),
		] ),
		group( 'hash', [
			pixels( GR, GY, N, N, CELL, ( i, j ) => hash( i, j )[ 0 ] ),
			text( GR, GY + G + 44, 'hash', { id: 'hashname', size: 30, fill: C.dim } ),
		] ),
		text( GR, GY + G + 100, 'White noise', { id: 'white', size: 40, weight: 700, fill: C.sun } ),

		// the sine one-liner
		group( 'sine', [
			pixels( GL, GY, N, N, CELL, ( i, j ) => sineHash( FAR + i, FAR + j ) ),
			text( GL, GY + G + 44, 'sine one-liner', { size: 30, fill: C.dim } ),
		] ),
		text( X, 340, 'The sine one-liner', { id: 'sinehead', size: 40, weight: 700 } ),
		text( X, 290, 'one of the first popular noise functions', { id: 'popular', size: 28, fill: C.dim } ),
		group( 'sinecode', [
			rect( X, 380, 690, 124, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			text( X + 24, 430, 'fract( sin( dot( p, vec2( 12.9898,', { size: 30, mono: true } ),
			text( X + 24, 474, '  78.233 ) ) ) * 43758.5453 )', { size: 30, mono: true } ),
		] ),
		text( X, 590, 'differs between GPUs', { id: 'gpus', size: 40, weight: 700, fill: C.warn } ),
		text( X, 680, 'breaks down', { id: 'patterns', size: 40, weight: 700, fill: C.warn } ),
		text( X, 724, 'far from the origin', { id: 'far', size: 28, fill: C.dim } ),

		// the pick
		text( X, 300, 'Jarzynski & Olano, 2020', { id: 'credit', size: 40, weight: 700 } ),
		text( X, 440, 'PCG', { id: 'pcg', size: 120, weight: 900, fill: C.good } ),
		group( 'four', [
			group( 'ins', IN.map( ( v, k ) => [
				rect( slot( k ), 520, 152, 64, { fill: C.panel, stroke: C.edge, sw: 2, rx: 10 } ),
				text( slot( k ) + 76, 564, String( v ), { size: 36, mono: true, anchor: 'middle' } ),
			] ) ),
			group( 'box', [
				IN.map( ( v, k ) => arrow( slot( k ) + 76, 592, slot( k ) + 76, 618, { stroke: C.good } ) ),
				rect( X, 620, 668, 58, { fill: C.panel, stroke: C.good, sw: 2.5, rx: 12 } ),
				text( X + 334, 659, 'one hash', { size: 30, weight: 700, anchor: 'middle', fill: C.good } ),
			] ),
			group( 'outs', [
				OUT.map( ( v, k ) => [ arrow( slot( k ) + 76, 686, slot( k ) + 76, 712, { stroke: C.good } ), swatch( slot( k ) + 44, 716, 64, v ) ] ),
				text( X, 868, 'one value per dimension', { id: 'per', size: 30, fill: C.good } ),
			] ),
		] ),
		group( 'quad', [ 0, 1, 2, 3 ].map( ( k ) => [
			pixels( QX + ( k % 2 ) * QS, QY + ( k >> 1 ) * QS, 24, 24, QC, ( i, j ) => pcg4d( i, j, 1, 2 )[ k ] / 2 ** 32 ),
			text( QX + ( k % 2 ) * QS, QY + ( k >> 1 ) * QS + Q + 32, `dimension ${ k + 1 }`, { size: 26, fill: C.dim } ),
		] ) ),
	);

	tl.show( '#head', 0.3, { y: 12 } );
	tl.show( '.in', d.cue( 'It takes integers' ), { stagger: 0.25 } );
	tl.show( '#scramble', d.cue( 'scrambles their bits' ) );
	tl.show( '.out', d.cue( 'the output' ), { stagger: 0.25 } );
	tl.show( '.val', d.cue( 'no visible relation' ), { stagger: 0.25 } );
	tl.show( '#hash', d.cue( 'Neighboring pixels' ), { duration: 0.8 } );
	tl.show( '#white', d.cue( 'white noise' ), { y: 12 } );

	const sine = d.cue( 'One of the first' );

	tl.hide( '#flow, #lat, #white', d.cue( 'Not every hash' ) );
	tl.show( '#sinehead, #popular', sine, { y: 12 } );
	tl.show( '#sinecode', d.cue( 'built on a sine' ), { y: 12 } );
	tl.show( '#sine', sine + 0.3, { duration: 0.8 } );
	tl.show( '#patterns, #far', d.cue( 'breaks down' ) );
	tl.show( '#gpus', d.cue( 'differs between GPUs' ) );

	const pick = d.cue( 'Jarzynski and Olano' );

	tl.hide( '#sinehead, #popular, #sinecode, #patterns, #far, #gpus, #sine', pick - 0.3 );
	tl.show( '#credit', pick, { y: 12 } );
	tl.show( '#pcg', d.cue( 'PCG' ), { scale: 0.8 } );
	tl.to( '#hashname', { textContent: 'PCG', fill: C.good, duration: 0.01 }, d.cue( 'PCG' ) );

	tl.show( '#ins', d.cue( 'four integers in' ), { y: - 12 } );
	tl.show( '#box', d.cue( 'four integers in' ) + 0.5 );
	tl.hide( '#hash', d.cue( 'gives four out' ) - 0.3 );
	tl.show( '#outs', d.cue( 'gives four out' ) );
	tl.show( '#quad', d.cue( 'gives four out' ) + 0.3, { duration: 0.8 } );
	tl.show( '#per', d.cue( 'one hash for four' ) );

}
