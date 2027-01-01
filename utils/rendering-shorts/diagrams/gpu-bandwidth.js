// A bottleneck: memory above, a wide block of arithmetic cells below, and between them a pipe as wide as one value. The
// block has as many cells as the operations the arithmetic can do in the time one value is fetched (three dozen in this
// model), so the pipe is that many times narrower. Then the time of a pass, value by value: a long wait for bytes and a
// short burst of maths. Then four tricks, each as its bytes before and after, counted from the formats: a normal of
// three 32-bit floats as two 16-bit numbers, an RGBA pixel at half precision, a four by four RGBA8 block as a 128-bit
// block, and a texel that is computed and not read.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

const RATIO = 36; // operations done in the time one value is fetched: "dozens", the model of the picture
const OPS = 8, VALUES = 6; // the operations a pass does on a value, and the values of the pass that is shown
const COLS = 12, ROWS = 3, CELL = 75, X0 = 90, W = 900, MY = 880;

// The bytes of a thing before and after a trick, from the bits of its format.
const TRICKS = [
	{ name: 'normal', before: 3 * 32 / 8, after: 2 * 16 / 8 }, // three floats, or two 16-bit numbers
	{ name: 'half float', before: 4 * 32 / 8, after: 4 * 16 / 8 }, // an RGBA pixel of a buffer
	{ name: '4 × 4 block', before: 4 * 4 * 4 * 8 / 8, after: 128 / 8 }, // sixteen RGBA8 texels, or one compressed block
	{ name: 'maths, no read', before: 4 * 8 / 8, after: 0 }, // an RGBA8 texel that is computed
];

export default function ( d ) {

	const { tl } = d;

	if ( COLS * ROWS !== RATIO || RATIO < 24 ) throw new Error( 'gpu-bandwidth: the block is not dozens of operations per value.' );

	// the pass: every value is waited for, then worked on. The unit of time is one operation.
	const spans = [];
	let t = 0;

	for ( let v = 0; v < VALUES; v ++ ) {

		spans.push( { kind: 'wait', start: t, end: t += RATIO } );
		spans.push( { kind: 'maths', start: t, end: t += OPS } );

	}

	const total = t, sum = ( kind ) => spans.filter( ( span ) => span.kind === kind ).reduce( ( a, span ) => a + span.end - span.start, 0 );
	const waited = sum( 'wait' ), worked = sum( 'maths' );

	if ( waited < 3 * worked ) throw new Error( 'gpu-bandwidth: the pass is not mostly waiting on bytes.' );
	if ( TRICKS.some( ( trick ) => trick.after >= trick.before || ! Number.isInteger( trick.before ) ) ) throw new Error( 'gpu-bandwidth: a trick does not shrink the bytes.' );

	const on = ( selector, at, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, at ), off = ( selector, at, duration = 0.3 ) => tl.to( selector, { opacity: 0, duration }, at );

	// the bottleneck: the pipe is one value wide, the block is RATIO operations wide
	const pipe = W / RATIO, cell = ( q ) => [ X0 + q % COLS * CELL, MY + Math.floor( q / COLS ) * CELL ];

	d.add( group( 'neck', [
		text( X0, 596, 'memory', { id: 'lab-mem', size: 46, weight: 700, fill: C.bounce } ),
		rect( X0, 620, W, 120, { fill: C.panel, stroke: C.bounce, sw: 5, rx: 12 } ),
		Array.from( { length: 40 }, ( _, q ) => rect( X0 + 20 + q % 20 * 43.2, 636 + Math.floor( q / 20 ) * 48, 36, 36, { fill: C.faint, rx: 5 } ) ),
		rect( 540 - pipe / 2, 742, pipe, MY - 742, { fill: C.bounce, 'fill-opacity': 0.3 } ),
		[ - 1, 1 ].map( ( side ) => line( 540 + side * ( pipe / 2 + 3 ), 742, 540 + side * ( pipe / 2 + 3 ), MY, { stroke: C.bounce, sw: 6 } ) ),
		circle( 540, 752, 9, { id: 'dot', fill: C.ink } ),
		text( 540 + pipe / 2 + 30, 826, '1 value', { id: 'lab-val', size: 42, weight: 700 } ),
		Array.from( { length: RATIO }, ( _, q ) => rect( cell( q )[ 0 ] + 4, cell( q )[ 1 ] + 4, CELL - 8, CELL - 8, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ) ),
		Array.from( { length: RATIO }, ( _, q ) => rect( cell( q )[ 0 ] + 14, cell( q )[ 1 ] + 14, CELL - 28, CELL - 28, { fill: C.sun, rx: 8, cls: 'op' } ) ),
		text( X0, MY + ROWS * CELL + 62, 'maths', { id: 'lab-maths', size: 46, weight: 700, fill: C.sun } ),
	] ) );

	// the time of the pass, as it runs and in total
	const hue = { wait: C.bounce, maths: C.sun }, px = W / total;

	d.add( group( 'pass', [
		text( X0, 676, 'one pass', { size: 46, weight: 700 } ),
		spans.map( ( span ) => rect( X0 + span.start * px + 2, 700, ( span.end - span.start ) * px - 4, 110, { fill: hue[ span.kind ], 'fill-opacity': span.kind === 'wait' ? 0.45 : 1, rx: 6 } ) ),
		group( 'tot', [
			rect( X0 + 2, 910, worked * px - 4, 110, { fill: hue.maths, rx: 6 } ),
			rect( X0 + worked * px + 2, 910, waited * px - 4, 110, { id: 'tot-wait', fill: hue.wait, 'fill-opacity': 0.45, rx: 6 } ),
			text( X0, 1078, 'maths', { size: 46, weight: 700, fill: C.sun } ),
		] ),
		text( X0 + W, 1078, 'waiting on bytes', { id: 'lab-wait', size: 46, weight: 700, anchor: 'end', fill: C.bounce } ),
	] ) );

	// the tricks: the bytes before, and the bytes after
	const most = Math.max( ...TRICKS.map( ( trick ) => trick.before ) ), per = W / most;

	d.add( TRICKS.map( ( trick, r ) => {

		const y = 600 + r * 148;

		return group( 'tr' + r, [
			text( X0, y + 40, trick.name, { size: 44, weight: 700 } ),
			text( X0 + W, y + 40, [[ String( trick.before ), C.dim ], [ ' → ', C.dim ], [ `${ trick.after } bytes`, C.good ]], { size: 44, weight: 700, anchor: 'end' } ),
			rect( X0, y + 58, trick.before * per, 34, { fill: C.faint, rx: 5 } ),
			trick.after > 0 ? rect( X0, y + 98, trick.after * per, 34, { id: 'after' + r, fill: C.good, rx: 5 } ) : '',
		] );

	} ) );

	const rows = TRICKS.map( ( _, r ) => '#tr' + r ).join( ', ' );

	tl.set( `#pass, #tot, #lab-wait, #dot, #lab-val, ${ rows }`, { opacity: 0 }, 0 );

	// a value comes down the pipe, and dozens of operations are done on it
	const dozens = d.cue( 'Dozens of operations' ), so = d.cue( 'So most rendering' );

	const drop = ( at ) => {

		tl.to( '.op', { opacity: 0.1, duration: 0.2 }, at - 0.3 );
		tl.set( '#dot', { attr: { cy: 752 } }, at - 0.05 );
		on( '#dot', at, 0.1 );
		tl.to( '#dot', { attr: { cy: MY - 12 }, duration: 0.5, ease: 'none' }, at );
		off( '#dot', at + 0.5, 0.1 );
		tl.to( '.op', { opacity: 1, duration: 0.08, stagger: 0.55 / RATIO }, at + 0.5 );

	};

	on( '#lab-val', dozens );
	drop( dozens );
	drop( dozens + 1.4 );

	// the pass waits on bytes
	off( '#neck', so - 0.1 );
	on( '#pass', so + 0.2 );
	on( '#tot', d.cue( 'limited by maths' ) );
	on( '#lab-wait', d.cue( 'limited by how many' ) );
	tl.pulse( '#lab-wait', d.cue( 'how many bytes' ), { amount: 1.12 } );

	// the tricks, one at a time
	const first = d.cue( 'packing normals' );

	off( '#pass', first - 0.5 );
	[ first, d.cue( 'using half-precision' ), d.cue( 'compressing textures' ), d.cue( 'doing more maths' ) ].forEach( ( at, r ) => on( '#tr' + r, at - 0.1 ) );

	// back to the first picture
	const gpu = d.cue( 'On a GPU' );

	off( rows, gpu - 0.3 );
	tl.set( '#lab-val', { opacity: 0 }, gpu - 0.1 );
	on( '#neck', gpu );
	tl.pulse( '#lab-maths', d.cue( 'maths is cheap' ), { amount: 1.2 } );
	tl.pulse( '#lab-mem', d.cue( 'Memory is the bill' ), { amount: 1.2 } );

}
