// Three checks, each with what it looks like: white noise added to a good sequence, the offset of a frame
// added to the noise value or to the pixel coordinate, and two images with the same error number.

import { C, circle, group, rect, text } from '../shared/draw.js';
import { hash, ign, lattice, random } from '../shared/noise.js';
import { fract, golden, image, numberLine, range } from './_gold.js';

const X = [ 96, 690, 1284 ], W = 540;

const head = ( i, title ) => [
	group( `n${ i }`, [
		circle( X[ i ] + 34, 222, 32, { fill: 'none', stroke: C.sun, sw: 4 } ),
		text( X[ i ] + 34, 237, String( i + 1 ), { size: 40, weight: 900, mono: true, anchor: 'middle', fill: C.sun } ),
	] ),
	text( X[ i ] + 86, 237, title, { id: `t${ i }`, size: 42, weight: 900 } ),
];

// 1: a sequence, the same with a random number added, and random numbers
const next = random( 11 ), COUNT = 16;
const sequence = range( COUNT, ( i ) => golden( i + 1 ) );
const sum = sequence.map( ( v ) => fract( v + next() ) ), white = range( COUNT, () => next() );

// 2: the four offsets of the frames, added to the noise value of a pixel and to its coordinate
const OFFSETS = [ 0, 0.25, 0.5, 0.75 ], PIXELS = [[ 10, 7 ], [ 123, 45 ], [ 640, 360 ]];
const toValue = ( [ x, y ] ) => OFFSETS.map( ( o ) => fract( ign( x, y ) + o ) );
const toCoordinate = ( [ x, y ] ) => OFFSETS.map( ( o ) => ign( x + o, y + o ) );

// 3: white noise and a lattice, and the error of one value as an estimate of the mean
const PX = 40, STREAK = [ 1 / 1.618034, 0.03 ];
const noise = ( i, j ) => hash( i, j )[ 0 ], streaks = ( i, j ) => lattice( i, j, ...STREAK );
const error = ( value ) => Math.round( 100 * Math.sqrt( range( PX * PX, ( k ) => ( value( k % PX, Math.floor( k / PX ) ) - 0.5 ) ** 2 ).reduce( ( a, b ) => a + b ) / ( PX * PX ) ) );

export default function ( d ) {

	const { tl } = d;

	for ( const pixel of PIXELS ) {

		const even = new Set( toValue( pixel ).map( ( v ) => Math.floor( fract( v - ign( ...pixel ) + 1e-9 ) * 4 ) ) ).size === 4;
		const spread = Math.max( ...toCoordinate( pixel ) ) - Math.min( ...toCoordinate( pixel ) );
		if ( ! even || spread > 0.15 ) throw new Error( 'recipe-2: the offsets do not land as drawn.' );

	}

	if ( Math.abs( error( noise ) - error( streaks ) ) > 1 ) throw new Error( 'recipe-2: the two images differ in error.' );

	d.add( head( 0, 'no extra white noise' ), head( 1, 'offset the value' ), head( 2, 'use your eyes' ) );

	// 1
	const line = ( id, y, label, values, fill ) => group( id, [
		text( X[ 0 ], y - 62, label, { size: 34, weight: 700, fill } ),
		numberLine( X[ 0 ], y, W - 40, values, { r: 10, fill } ),
	] );

	d.add(
		line( 'sequence', 400, 'a good sequence', sequence, C.good ),
		line( 'sum', 560, '+ white noise', sum, C.warn ),
		line( 'white', 720, 'white noise', white, C.dim ),
		text( X[ 0 ], 830, 'the benefit is gone', { id: 'gone', size: 42, weight: 900, fill: C.warn } ),
	);

	const add = d.cue( 'Do not add extra' ), summed = d.cue( 'the sum is white noise' );

	tl.show( '#n0, #n1, #n2', 0.3, { stagger: 0.25 } );
	tl.show( '#t0', add, { y: 16 } );
	tl.show( '#sequence', d.cue( 'on top of a good sequence' ) - 0.6 );
	tl.show( '#sum', summed - 0.5 );
	tl.show( '#white', summed + 0.5 );
	tl.show( '#gone', d.cue( 'the benefit is gone' ), { y: 16 } );

	// 2
	const lines = ( id, y, label, values, fill ) => group( id, [
		text( X[ 1 ], y - 62, label, { size: 34, weight: 700, fill } ),
		PIXELS.map( ( pixel, k ) => numberLine( X[ 1 ], y + k * 62, W - 40, values( pixel ), { r: 11, parts: 4, fill } ) ),
	] );

	d.add(
		lines( 'value', 400, 'added to the value', toValue, C.good ),
		lines( 'coordinate', 660, 'added to the coordinate', toCoordinate, C.warn ),
		text( X[ 1 ] + W - 40, 850, 'four frames, three pixels', { id: 'what', size: 28, fill: C.dim, anchor: 'end' } ),
	);

	tl.show( '#t1', d.cue( 'Add the per frame offset' ), { y: 16 } );
	tl.show( '#value, #what', d.cue( 'to the noise value' ) );
	tl.show( '#coordinate', d.cue( 'not to the pixel coordinate' ) );

	// 3
	const SIZE = 250, RIGHT = X[ 2 ] + W - SIZE;

	d.add(
		group( 'images', [
			image( X[ 2 ], 320, SIZE, PX, noise ), image( RIGHT, 320, SIZE, PX, streaks ),
			rect( X[ 2 ], 320, SIZE, SIZE, { stroke: C.faint, sw: 2 } ), rect( RIGHT, 320, SIZE, SIZE, { stroke: C.faint, sw: 2 } ),
		] ),
		group( 'errors', [
			text( X[ 2 ] + SIZE / 2, 630, `error ${ error( noise ) }%`, { size: 36, weight: 700, mono: true, anchor: 'middle' } ),
			text( RIGHT + SIZE / 2, 630, `error ${ error( streaks ) }%`, { size: 36, weight: 700, mono: true, anchor: 'middle' } ),
		] ),
		text( X[ 2 ] + W, 720, 'visible streaks', { id: 'visible', size: 42, weight: 900, fill: C.warn, anchor: 'end' } ),
	);

	tl.show( '#t2', d.cue( 'And judge noise' ), { y: 16 } );
	tl.show( '#images', d.cue( 'with your eyes' ) );
	tl.show( '#errors', d.cue( 'an error number' ) );
	tl.show( '#visible', d.cue( 'structure can hide' ), { y: 16 } );

}
