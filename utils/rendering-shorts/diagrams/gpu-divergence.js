// A warp of 32 thread cells at a branch, each coloured by the side its data takes, beside the one instruction stream
// they share: a column of blocks with the blocks of the left side and then those of the right side. A pointer walks the
// stream: on the left blocks the right threads are masked off (dim), on the right blocks the left ones. Two cost bars
// count the blocks executed: a split warp runs both sides, a warp that goes one way runs one. The execution is
// simulated with an active mask per block, and it throws if the split warp does not cost the sum of the two sides.

import { C, group, polygon, rect, text } from '../shared/draw.js';

const WARP = 32, COLS = 8, CELL = 80, X0 = 340, WY = 600;
const SX = 90, SY = 600, SW = 160, SH = 58, SP = 74; // the instruction stream
const STREAM = [ 'all', 'branch', 'left', 'left', 'left', 'right', 'right', 'all' ];
const UNIT = 96, BH = 50, BY = [ 1016, 1142 ]; // the cost bars

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// One program counter for the warp: a block runs with the threads that take it active, and is skipped when none does.
function run( left ) {

	const steps = [];

	STREAM.forEach( ( side, block ) => {

		const active = left.map( ( l ) => side === 'left' ? l : side === 'right' ? ! l : true );
		if ( active.some( Boolean ) ) steps.push( { block, side, active } );

	} );

	return steps;

}

const sides = ( steps ) => steps.filter( ( step ) => step.side === 'left' || step.side === 'right' );

export default function ( d ) {

	const { tl } = d, random = mulberry32( 11 );

	// the data of each thread decides its side: half of the warp each way
	const values = Array.from( { length: WARP }, () => random() ), sorted = [ ...values ].sort( ( a, b ) => a - b );
	const threshold = ( sorted[ WARP / 2 - 1 ] + sorted[ WARP / 2 ] ) / 2, left = values.map( ( v ) => v < threshold );

	const split = sides( run( left ) ), allLeft = sides( run( left.map( () => true ) ) ), allRight = sides( run( left.map( () => false ) ) );

	if ( left.filter( Boolean ).length !== WARP / 2 ) throw new Error( 'gpu-divergence: the warp is not split in half.' );
	if ( split.length !== allLeft.length + allRight.length ) throw new Error( 'gpu-divergence: a split warp does not cost both sides.' );
	if ( allLeft.some( ( step ) => step.side !== 'left' ) || allRight.some( ( step ) => step.side !== 'right' ) ) throw new Error( 'gpu-divergence: a coherent warp runs both sides.' );
	if ( split.some( ( step ) => step.active.some( ( a, t ) => a !== ( step.side === 'left' ? left[ t ] : ! left[ t ] ) ) ) ) throw new Error( 'gpu-divergence: a thread runs the side it did not take.' );

	const hue = { left: C.sun, right: C.bounce };
	const on = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, t ), off = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 0, duration }, t );

	// the stream: common blocks, the branch, the blocks of each side
	const block = ( side, k ) => {

		const y = SY + k * SP, tinted = hue[ side ] !== undefined, mark = tinted ? C.ground : C.dim;

		return group( 'blk' + k, [
			rect( SX, y, SW, SH, { fill: tinted ? hue[ side ] : C.panel, stroke: tinted ? hue[ side ] : side === 'branch' ? C.ink : C.faint, sw: 4, rx: 10 } ),
			side === 'branch' ? polygon( [[ SX + SW / 2, y + 9 ], [ SX + SW / 2 + 34, y + SH / 2 ], [ SX + SW / 2, y + SH - 9 ], [ SX + SW / 2 - 34, y + SH / 2 ]], { fill: C.ink } ) : [ rect( SX + 18, y + 22, 36, 14, { fill: mark, rx: 4 } ), rect( SX + 66, y + 22, 76, 14, { fill: mark, rx: 4 } ) ],
		], { cls: side === 'right' ? 'else' : undefined } );

	};

	const swatch = ( x, side ) => [ rect( x, 538, 44, 44, { fill: hue[ side ], rx: 8 } ), text( x + 56, 575, side, { size: 42, weight: 700 } ) ];

	d.add(
		STREAM.map( block ),
		rect( SX - 11, SY - 11, SW + 22, SH + 22, { id: 'ptr', stroke: C.ink, sw: 7, rx: 18 } ),
		swatch( X0, 'left' ), swatch( X0 + 160, 'right' ),
		text( 980, 575, 'divergence', { id: 'lab-div', size: 44, weight: 700, anchor: 'end', fill: C.warn } ),
	);

	// the warp: every cell in the colour of its side, and the same warp with every thread going left
	const cell = ( t, opts ) => rect( X0 + t % COLS * CELL + 4, WY + Math.floor( t / COLS ) * CELL + 4, CELL - 8, CELL - 8, { rx: 10, ...opts } );

	d.add(
		left.map( ( _, t ) => cell( t, { fill: C.panel, stroke: C.edge, sw: 4 } ) ),
		left.map( ( l, t ) => cell( t, { fill: hue[ l ? 'left' : 'right' ], cls: l ? 'ta' : 'tb' } ) ),
		group( 'coh', left.map( ( _, t ) => cell( t, { fill: hue.left } ) ) ),
	);

	// the cost: a unit per block of a side that was executed
	const row = ( id, k, name, steps, fill ) => group( 'row' + id, [
		text( X0, BY[ k ] - 16, name, { size: 40, weight: 700 } ),
		rect( X0, BY[ k ], split.length * UNIT, BH, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
		steps.map( ( step, u ) => rect( X0 + u * UNIT + 5, BY[ k ] + 5, UNIT - 10, BH - 10, { id: `u${ id }${ u }`, fill: hue[ step.side ], rx: 5, cls: 'unit' } ) ),
		text( 980, BY[ k ] + BH - 1, steps.length, { id: 'cnt' + id, size: 68, weight: 700, mono: true, anchor: 'end', fill } ),
	] );

	d.add(
		row( 'Split', 0, 'split', split, C.warn ), row( 'Same', 1, 'same way', allLeft, C.good ),
		text( 980, BY[ 0 ] - 16, 'switched off', { id: 'note', size: 38, weight: 700, anchor: 'end', fill: C.dim } ),
	);

	const move = ( k, t ) => tl.to( '#ptr', { y: k * SP, duration: 0.3, ease: 'power2.inOut' }, t );

	tl.set( '#ptr, #note, #coh', { opacity: 0 }, 0 );
	off( '#rowSplit, #rowSame, #lab-div', 0.8 );
	tl.pulse( '#blk1', d.cue( 'if statement' ) - 0.2, { amount: 1.2 } );

	// one stream for all of them
	on( '#ptr', d.cue( 'They all share' ) );
	move( 1, d.cue( 'instruction stream' ) );

	// both sides, one after the other, the other threads masked off
	const both = d.cue( 'runs both sides' ), other = d.cue( 'one after the other' ) + 0.6, half = d.cue( 'If half the warp' );
	const times = [ both, both + 0.5, both + 1, other, other + 1.1 ];

	tl.set( '.unit, #cntSplit, #cntSame', { opacity: 0 }, both - 0.6 );
	on( '#rowSplit', both - 0.4 );

	split.forEach( ( step, u ) => {

		const t = times[ u ];

		if ( u === 0 || split[ u - 1 ].side !== step.side ) {

			tl.to( step.side === 'left' ? '.tb' : '.ta', { opacity: 0.12, duration: 0.3 }, t );
			tl.to( step.side === 'left' ? '.ta' : '.tb', { opacity: 1, duration: 0.3 }, t );

		}

		move( step.block, t );
		on( '#uSplit' + u, t + 0.15, 0.2 );

	} );

	on( '#note', d.cue( 'switching off' ) );

	// half and half: both are paid for
	move( STREAM.length - 1, half - 0.5 );
	tl.to( '.ta, .tb', { opacity: 1, duration: 0.3 }, half - 0.5 );
	off( '#note', half - 0.5 );
	off( '#ptr', half );
	on( '#cntSplit', d.cue( 'you pay for both' ) );
	tl.pulse( '#cntSplit', d.cue( 'you pay for both' ) + 0.3, { amount: 1.25 } );

	// every thread the same way: one side
	const same = d.cue( 'If every thread' ), div = d.cue( 'divergence' );

	on( '#coh, #rowSame', same );
	tl.to( '.else', { opacity: 0.2, duration: 0.3 }, same + 0.2 );
	tl.set( '#ptr', { y: SP }, same - 0.1 );
	on( '#ptr', same + 0.1 );

	allLeft.forEach( ( step, u ) => {

		move( step.block, same + 0.5 + u * 0.4 );
		on( '#uSame' + u, same + 0.65 + u * 0.4, 0.2 );

	} );

	move( STREAM.length - 1, same + 0.5 + allLeft.length * 0.4 );
	on( '#cntSame', d.cue( 'you pay for one' ) );
	tl.pulse( '#cntSame', d.cue( 'you pay for one' ) + 0.3, { amount: 1.25 } );

	// the split warp again: the first picture
	off( '#coh, #ptr', div - 0.4 );
	tl.to( '.else', { opacity: 1, duration: 0.3 }, div - 0.4 );
	on( '#lab-div', div );
	tl.pulse( '#cntSame', d.cue( 'slow on a GPU' ), { amount: 1.25 } );
	tl.pulse( '#cntSplit', d.cue( 'split a warp' ), { amount: 1.25 } );

}
