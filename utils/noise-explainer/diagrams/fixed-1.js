// Frame times step in single precision against a 32 bit integer: the same samples early on, and from
// frame one million a coarse grid in floating point, where the whole turns have used up the bits.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { kronecker, phi } from '../shared/noise.js';
import { GOLD, fract, numberLine, on, range, ring } from './_gold.js';

const COUNT = 32, LATE = 1000000;
const STEP = Math.fround( 1 / phi( 1 ) );

// The sample of a frame: the product rounded to single precision, and the low 32 bits of an integer product.
const float = ( frame ) => fract( Math.fround( Math.fround( frame ) * STEP ) );
const fixed = ( frame ) => kronecker( frame, GOLD );

// How many of the 24 bits of a single precision number count whole turns at a frame.
const turns = ( frame ) => Math.floor( Math.log2( frame * STEP ) ) + 1;

const SX = 500, SW = 600, RIGHT = 1824, CELL = 19;

// A word of `n` bits: the first `whole` of them count whole turns, the rest are the sample.
const bits = ( y, n, whole, fill ) => range( n, ( i ) => rect( RIGHT - ( n - i ) * CELL + 2, y, CELL - 4, 44, { fill: i < whole ? C.faint : fill, rx: 3 } ) );

function row( id, y, label, samples, word, fill, parts = 1 ) {

	return group( id, [
		text( SX, y - 73, label, { size: 28, fill: C.dim } ),
		numberLine( SX, y, SW, samples, { r: 8, fill, parts } ),
		word,
	] );

}

export default function ( d ) {

	const { tl } = d;
	const early = range( COUNT, ( i ) => 1 + i ), late = range( COUNT, ( i ) => LATE + i );
	const left = new Set( late.map( float ) ).size;

	if ( left > COUNT / 2 || new Set( late.map( fixed ) ).size !== COUNT ) throw new Error( 'fixed-1: the samples do not collide as drawn.' );

	// floating point
	d.add( group( 'float', [
		text( 96, 235, 'floating point', { size: 52, weight: 900, fill: C.warn } ),
		text( 96, 325, 'frame × step', { size: 38, weight: 700, mono: true } ),
	] ) );

	d.add( row( 'float-early', 335, 'frames 1 to 32', early.map( float ), bits( 290, 24, turns( COUNT ), C.sun ), C.sun ) );
	d.add( row( 'float-late', 495, 'from frame 1,000,000', late.map( float ), bits( 450, 24, turns( LATE ), C.sun ), C.warn, left ) );
	d.add( text( RIGHT, 268, '24 bits', { id: 'word', size: 28, fill: C.dim, anchor: 'end' } ) );

	d.add( group( 'legend', [
		text( RIGHT - 24 * CELL, 540, 'whole turns', { size: 28, fill: C.dim } ),
		text( RIGHT, 540, 'sample', { size: 28, fill: C.sun, anchor: 'end' } ),
	] ) );

	d.add( text( 96, 485, `${ left } values left`, { id: 'left', size: 44, weight: 900, fill: C.warn } ) );

	tl.show( '#float', 0.3 );
	tl.show( '#float-early, #word', d.cue( 'Multiplying the frame number' ) );
	tl.show( '#float-late, #legend', d.cue( 'as the frame number grows' ) );
	tl.show( '#left', d.cue( 'the samples turn coarse' ), { y: 16 } );
	tl.pulse( '#left', d.cue( 'start to collide' ) );

	// a 32 bit integer: the circle is the whole range of it
	const CX = 215, CY = 770, R = 88;
	const dropped = ( y ) => [
		rect( 1130, y, 70, 44, { stroke: C.faint, sw: 3, dash: '8 7', rx: 3 } ),
		line( 1138, y + 36, 1192, y + 8, { stroke: C.faint, sw: 3 } ),
	];

	d.add( line( 96, 580, RIGHT, 580, { id: 'rule', stroke: C.edge, sw: 3 } ) );

	d.add( group( 'int', [
		text( 96, 655, '32 bit integer', { size: 52, weight: 900, fill: C.good } ),
		ring( CX, CY, R ),
	] ) );

	d.add( row( 'int-early', 715, 'frames 1 to 32', early.map( fixed ), bits( 670, 32, 0, C.good ), C.good ) );
	d.add( row( 'int-late', 865, [ 'from frame 1,000,000', [ ' · as precise', C.good ]], late.map( fixed ), [ bits( 820, 32, 0, C.good ), dropped( 820 ) ], C.good ) );
	d.add( text( RIGHT, 648, '32 bits kept', { id: 'kept', size: 28, fill: C.good, anchor: 'end' } ) );

	d.add( group( 'overflow', [
		dropped( 670 ),
		text( 1200, 648, 'overflow', { size: 28, fill: C.dim, anchor: 'end' } ),
		late.map( ( frame ) => circle( ...on( CX, CY, R, fixed( frame ) ), 6, { fill: C.good } ) ),
		text( CX + R + 28, CY - 6, 'overflow', { size: 28, fill: C.dim } ),
		text( CX + R + 28, CY + 30, '= a turn', { size: 28, fill: C.dim } ),
	] ) );

	tl.show( '#rule, #int', d.cue( 'So store the step' ) );
	tl.show( '#int-early, #kept', d.cue( 'One integer multiply' ) );
	tl.show( '#overflow', d.cue( 'the overflow is' ) );
	tl.show( '#int-late', d.cue( 'at frame one million' ) );

}
