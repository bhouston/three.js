// The lattice: x times a constant plus y times another, keep the fraction. It is a plane wave, so the pixels along
// its fronts get nearly the same value. Then a small tile of noise, repeated: every pixel has a twin one tile away.

import { C, SAFE, group, line, rect, text } from '../shared/draw.js';
import { hash, lattice, phi } from '../shared/noise.js';
import { outline, pixels, swatch } from './_pix.js';

export default function ( d ) {

	const { tl } = d;
	const X = SAFE.x, Y = 230, CELL = 28, COLS = 32, ROWS = 22, W = COLS * CELL, H = ROWS * CELL;
	const R = 1050; // the left of the column of words
	const A = 1 / phi( 2 ), B = 1 / phi( 2 ) ** 2; // the constants of lattice()

	// the pixel of the worked example, and a chain of pixels three left and four down of each other: nearly along a front
	const PX = 5, PY = 3, sum = PX * A + PY * B;
	const chain = [ 0, 1, 2, 3, 4 ].map( ( k ) => [ 22 - 3 * k, 2 + 4 * k ] );

	// the fronts of the wave, A x + B y = c, cut to the grid
	const front = ( c, opts ) => {

		const y0 = Math.max( 0, ( c - A * COLS ) / B ), y1 = Math.min( ROWS, c / B );
		return line( X + ( c - B * y0 ) / A * CELL, Y + y0 * CELL, X + ( c - B * y1 ) / A * CELL, Y + y1 * CELL, opts );

	};

	const T = 8, tiled = ( i, j ) => hash( i % T, j % T )[ 0 ];

	const c0 = A * ( chain[ 0 ][ 0 ] + 0.5 ) + B * ( chain[ 0 ][ 1 ] + 0.5 );

	d.add(
		group( 'lat', [
			rect( X, Y, W, H, { stroke: C.edge, sw: 2 } ),
			text( X, Y - 18, 'x →', { size: 28, fill: C.dim, mono: true } ),
			pixels( X, Y, COLS, ROWS, CELL, ( i, j ) => lattice( i, j ), { id: 'values' } ),
			outline( X, Y, CELL, PX, PY, 1, 1, { id: 'one' } ),
			group( 'fronts', [ - 14, - 7, 7, 14 ].map( ( k ) => front( c0 + k, { stroke: C.sun, sw: 3, opacity: 0.55, dash: '10 10' } ) ) ),
			group( 'along', [
				front( c0, { stroke: C.sun, sw: 5 } ),
				chain.map( ( [ i, j ] ) => outline( X, Y, CELL, i, j ) ),
			] ),
		] ),

		text( R, 222, 'A lattice', { id: 'head', size: 52, weight: 900 } ),
		group( 'formula', [
			text( R, 318, [ [ String( PX ), C.sun ], ' × a' ], { id: 'fx', size: 44, mono: true } ),
			text( R + 160, 318, [ '+ ', [ String( PY ), C.sun ], ' × b' ], { id: 'fy', size: 44, mono: true } ),
			text( R, 392, [ '= ', [ String( Math.floor( sum ) ), C.dim ], [ fract2( sum ), C.sun ] ], { id: 'fsum', size: 44, mono: true } ),
			group( 'keep', [
				swatch( R + 210, 352, 52, sum - Math.floor( sum ), { label: false } ),
				text( R + 290, 390, 'keep the fraction', { size: 30, fill: C.sun } ),
			] ),
		] ),
		text( R, 500, 'A plane wave', { id: 'wave', size: 40, weight: 700, fill: C.sun } ),
		group( 'same', chain.map( ( [ i, j ], k ) => swatch( R + k * 92, 548, 68, lattice( i, j ), { cls: 'sw', stroke: C.sun } ) ) ),
		text( R, 720, 'nearly the same ray', { id: 'ray', size: 30 } ),
		text( R, 812, 'Banding', { id: 'band', size: 52, weight: 900, fill: C.warn } ),
		text( R, 862, 'streaks along the lattice', { id: 'streaks', size: 30, fill: C.warn } ),

		// a small tile of noise, stamped across the screen: every pixel has a twin one tile away
		group( 'tile1', [ pixels( X, Y, T, T, CELL, tiled ), rect( X, Y, T * CELL, T * CELL, { stroke: C.sun, sw: 5 } ) ] ),
		group( 'tiled', [
			pixels( X, Y, COLS, ROWS, CELL, tiled ),
			[ 1, 2, 3 ].map( ( k ) => line( X + k * T * CELL, Y, X + k * T * CELL, Y + H, { stroke: C.sun, sw: 2, opacity: 0.6, dash: '8 8' } ) ),
			[ 1, 2 ].map( ( k ) => line( X, Y + k * T * CELL, X + W, Y + k * T * CELL, { stroke: C.sun, sw: 2, opacity: 0.6, dash: '8 8' } ) ),
			rect( X, Y, T * CELL, T * CELL, { stroke: C.sun, sw: 5 } ),
		] ),
		group( 'twins', [ 0, 1, 2, 3 ].flatMap( ( a ) => [ 0, 1, 2 ].filter( ( b ) => 3 + b * T < ROWS ).map( ( b ) => outline( X, Y, CELL, 2 + a * T, 3 + b * T, 1, 1, { stroke: C.warn, sw: 5 } ) ) ) ),
		group( 'tilewords', [
			text( R, 222, 'A small tile', { size: 52, weight: 900 } ),
			text( R, 290, 'the same block, repeated', { size: 30, fill: C.sun } ),
		] ),
		text( R, 352, 'an exact twin, one tile away', { id: 'twinword', size: 30, fill: C.warn } ),
		group( 'zoom', [
			pixels( R, 400, 144, 80, 5, tiled ),
			text( R, 400 + 80 * 5 + 56, 'A grid', { size: 52, weight: 900, fill: C.warn } ),
		] ),
	);

	tl.show( '#head', d.cue( 'a lattice' ), { y: 12 } );
	tl.show( '#one', d.cue( 'multiply x' ) );
	tl.show( '#fx', d.cue( 'multiply x' ) );
	tl.show( '#fy', d.cue( 'y by another' ) );
	tl.show( '#fsum', d.cue( 'add them' ) );
	tl.show( '#keep', d.cue( 'keep the fraction' ) );
	tl.show( '#values', d.cue( 'a lattice' ) + 0.2, { duration: 0.8 } );

	tl.to( '#formula', { opacity: 0.35, duration: 0.4 }, d.cue( 'plane wave' ) );
	tl.hide( '#one', d.cue( 'plane wave' ) );
	tl.show( '#wave', d.cue( 'plane wave' ), { y: 12 } );
	tl.show( '#fronts', d.cue( 'plane wave' ) + 0.2 );
	tl.show( '#along', d.cue( 'Along one direction' ) );
	tl.show( '.sw', d.cue( 'the value barely changes' ), { stagger: 0.12 } );
	tl.show( '#ray', d.cue( 'nearly the same ray' ) );
	tl.show( '#band', d.cue( 'banding' ), { y: 12 } );
	tl.show( '#streaks', d.cue( 'streaks' ) );

	const tile = d.cue( 'A small tile' );

	tl.hide( '#lat, #head, #formula, #wave, #same, #ray, #band, #streaks', tile - 0.2 );
	tl.show( '#tile1', tile );
	tl.show( '#tilewords', tile, { y: 12 } );
	tl.show( '#tiled', d.cue( 'repeated across' ), { duration: 0.8 } );
	tl.show( '#twins, #twinword', d.cue( 'exact twin' ) );
	tl.show( '#zoom', d.cue( 'from further back' ), { duration: 0.8 } );

}

// the fraction of a number as ".48"
const fract2 = ( v ) => ( v - Math.floor( v ) ).toFixed( 2 ).slice( 1 );
