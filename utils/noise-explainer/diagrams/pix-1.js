// The lattice: x times a constant plus y times another, keep the fraction. It is a plane wave, so the pixels along
// its fronts get nearly the same value. Then the incorrect setup's tile of it, 32 by 32, with its seams.

import { C, SAFE, group, line, polygon, rect, text } from '../shared/draw.js';
import { lattice, oneSource, phi } from '../shared/noise.js';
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

	// the tile, and the enlarged corner where four of them meet
	const H8 = 32 * CELL / 2, ZX = R, ZY = 350, ZC = 30;
	const mark = ( x, y, dx, dy ) => polygon( [ [ x, y ], [ x - dx * 26 - dy * 13, y - dy * 26 - dx * 13 ], [ x - dx * 26 + dy * 13, y - dy * 26 + dx * 13 ] ], { fill: C.warn } );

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

		// the tile: two across, with its seams
		group( 'tile', [
			pixels( X, Y, 64, 44, CELL / 2, ( i, j ) => oneSource( i, j )[ 0 ] ),
			rect( X, Y, 32 * CELL / 2, 32 * CELL / 2, { stroke: C.sun, sw: 4 } ),
			group( 'seams', [
				mark( X + W / 2, Y, 0, 1 ), mark( X + W / 2, Y + H, 0, - 1 ),
				mark( X, Y + H8, 1, 0 ), mark( X + W, Y + H8, - 1, 0 ),
				rect( X + 24 * CELL / 2, Y + 24 * CELL / 2, 16 * CELL / 2, 16 * CELL / 2, { stroke: C.warn, sw: 4 } ),
			] ),
		] ),
		group( 'tilewords', [
			text( R, 222, 'A small tile', { size: 52, weight: 900 } ),
			text( R, 290, '32 × 32, repeating', { size: 30, fill: C.sun } ),
		] ),
		// the corner where four tiles meet, enlarged
		group( 'zoom', [
			pixels( ZX, ZY, 16, 16, ZC, ( i, j ) => oneSource( 24 + i, 24 + j )[ 0 ], { frame: false } ),
			rect( ZX, ZY, 16 * ZC, 16 * ZC, { stroke: C.warn, sw: 4 } ),
			mark( ZX + 8 * ZC, ZY, 0, 1 ), mark( ZX + 8 * ZC, ZY + 16 * ZC, 0, - 1 ),
			mark( ZX, ZY + 8 * ZC, 1, 0 ), mark( ZX + 16 * ZC, ZY + 8 * ZC, - 1, 0 ),
		] ),
		text( ZX + 16 * ZC + 40, ZY + 8 * ZC + 18, 'Seams', { id: 'seamword', size: 52, weight: 900, fill: C.warn } ),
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
	tl.show( '#tile', tile );
	tl.show( '#tilewords', tile, { y: 12 } );
	tl.show( '#seams, #zoom', d.cue( 'adds seams' ) );
	tl.show( '#seamword', d.cue( 'adds seams' ), { y: 12 } );

}

// the fraction of a number as ".48"
const fract2 = ( v ) => ( v - Math.floor( v ) ).toFixed( 2 ).slice( 1 );
