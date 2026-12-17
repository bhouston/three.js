// A warp: a block of 32 thread cells under one decoder, fed by an instruction stream drawn as a column of blocks. One
// block is fetched, the decoder fans it out to every lane, and all 32 cells fire at once, each on its own data value
// (its colour). Before it, a grid of pixels shaded one at a time and then grouped into warps of 32; after it, one
// decoder for 32 lanes beside one decoder per core. A small machine is simulated: every warp decodes an instruction
// once and all of its threads execute it, and it throws if the threads do not stay in lockstep on distinct data.

import { C, group, line, path, polygon, rect, text } from '../shared/draw.js';

const WARP = 32, COLS = 8, ROWS = 4; // the threads of a warp, as a block of cells
const GX = 16, GY = 12, SHOWN = 2; // the pixels of the grid, and the warp that is looked at closely
const X0 = 340, CELL = 80, WY = 770, PIX = 40, PY = 610;
const SX = 90, SY = 600, SW = 160, SH = 58, SP = 74, BLOCKS = 8; // the instruction stream

// The program: three instructions, each a function of the value of a thread.
const PROGRAM = [ ( x ) => x * x, ( x ) => 1 - x, ( x ) => x * x * ( 3 - 2 * x ) ];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

export default function ( d ) {

	const { tl } = d, random = mulberry32( 3 ), threads = GX * GY, warps = threads / WARP;

	// the data of each pixel, and the warp it is in: blocks of eight by four pixels
	const data = Array.from( { length: threads }, ( _, q ) => Math.min( 0.97, Math.max( 0.03, 0.5 + 0.42 * Math.sin( q % GX * 0.55 + Math.floor( q / GX ) * 0.9 ) + ( random() - 0.5 ) * 0.12 ) ) );
	const warpOf = ( q ) => Math.floor( Math.floor( q / GX ) / ROWS ) * ( GX / COLS ) + Math.floor( q % GX / COLS );

	// the machine: a warp has one program counter, so an instruction is decoded once and executed by its 32 threads
	const states = [ data ], trace = data.map( () => [] );
	let decodes = 0, executed = 0;

	for ( let pc = 0; pc < PROGRAM.length; pc ++ ) {

		const next = states[ pc ].slice();

		for ( let w = 0; w < warps; w ++ ) {

			const op = PROGRAM[ pc ];
			decodes ++;

			for ( let q = 0; q < threads; q ++ ) {

				if ( warpOf( q ) !== w ) continue;

				next[ q ] = op( states[ pc ][ q ] );
				trace[ q ].push( pc );
				executed ++;

			}

		}

		states.push( next );

	}

	const members = Array.from( { length: threads }, ( _, q ) => q ).filter( ( q ) => warpOf( q ) === SHOWN );

	if ( members.length !== WARP || executed / decodes !== WARP ) throw new Error( 'gpu-warps: an instruction is not decoded once for 32 threads.' );
	if ( members.some( ( q ) => trace[ q ].join() !== trace[ members[ 0 ] ].join() ) ) throw new Error( 'gpu-warps: the threads of the warp are not in lockstep.' );
	if ( states.some( ( state ) => new Set( members.map( ( q ) => state[ q ].toFixed( 4 ) ) ).size !== WARP ) ) throw new Error( 'gpu-warps: two threads of the warp share a value.' );

	const colour = ( v ) => `hsl(${ Math.round( 225 - 185 * v ) },75%,${ Math.round( 32 + 33 * v ) }%)`;
	const on = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 1, duration }, t ), off = ( selector, t, duration = 0.3 ) => tl.to( selector, { opacity: 0, duration }, t );

	// the instruction stream: a column of blocks, the current one lit, and the wire from it to the decoder
	const bars = ( k, a, b ) => [ rect( SX + 18, SY + k * SP + 22, 36, 14, { fill: a, rx: 4 } ), rect( SX + 66, SY + k * SP + 22, 76, 14, { fill: b, rx: 4 } ) ];

	d.add(
		group( 'stream', [
			text( SX, 574, 'instructions', { size: 36, weight: 700, fill: C.dim } ),
			Array.from( { length: BLOCKS }, ( _, k ) => [ rect( SX, SY + k * SP, SW, SH, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ), bars( k, C.dim, C.faint ) ] ),
		] ),
		PROGRAM.map( ( _, k ) => [
			group( 'cur' + k, [ rect( SX, SY + k * SP, SW, SH, { fill: C.panel, stroke: C.sun, sw: 7, rx: 10 } ), bars( k, C.sun, C.ink ) ] ),
			group( 'wire' + k, [ path( `M ${ SX + SW + 8 } ${ SY + k * SP + SH / 2 } H 295 V 640 H 320`, { stroke: C.sun, sw: 6 } ), polygon( [[ 338, 640 ], [ 318, 627 ], [ 318, 653 ]], { fill: C.sun } ) ] ),
		] ),
	);

	// the warp: a decoder, a lane to every column, and 32 cells that each hold a value
	const cellAt = ( t ) => [ X0 + t % COLS * CELL, WY + Math.floor( t / COLS ) * CELL ];
	const lanes = ( stroke ) => Array.from( { length: COLS }, ( _, c ) => line( X0 + c * CELL + CELL / 2, 680, X0 + c * CELL + CELL / 2, WY + ( ROWS - 0.5 ) * CELL, { stroke, sw: 5 } ) );
	const decoder = ( stroke, fill ) => [ rect( X0, 600, COLS * CELL, 80, { fill: C.panel, stroke, sw: 6, rx: 12 } ), text( X0 + COLS * CELL / 2, 654, 'decoder', { size: 42, weight: 700, anchor: 'middle', fill } ) ];

	d.add( group( 'W', [
		lanes( C.edge ), group( 'fanOn', lanes( C.sun ) ),
		decoder( C.edge, C.dim ), group( 'decOn', decoder( C.sun, C.sun ) ),
		members.map( ( _, t ) => rect( cellAt( t )[ 0 ] + 4, cellAt( t )[ 1 ] + 4, CELL - 8, CELL - 8, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ) ),
		states.map( ( state, s ) => group( 'v' + s, members.map( ( q, t ) => rect( cellAt( t )[ 0 ] + 16, cellAt( t )[ 1 ] + 16, CELL - 32, CELL - 32, { fill: colour( state[ q ] ), rx: 8 } ) ) ) ),
		group( 'cellsOn', members.map( ( _, t ) => rect( cellAt( t )[ 0 ] + 4, cellAt( t )[ 1 ] + 4, CELL - 8, CELL - 8, { stroke: C.sun, sw: 6, rx: 10 } ) ) ),
	] ) );

	// the pixels, grouped into warps
	const pixel = ( q, fill, cls ) => rect( X0 + q % GX * PIX + 2, PY + Math.floor( q / GX ) * PIX + 2, PIX - 4, PIX - 4, { fill, cls, rx: 4 } );
	const outline = ( w, opts ) => rect( X0 + w % ( GX / COLS ) * COLS * PIX + 1, PY + Math.floor( w / ( GX / COLS ) ) * ROWS * PIX + 1, COLS * PIX - 2, ROWS * PIX - 2, { rx: 6, ...opts } );

	d.add( group( 'P', [
		data.map( ( _, q ) => pixel( q, C.panel ) ),
		states.map( ( state, s ) => group( 'p' + s, state.map( ( v, q ) => pixel( q, colour( v ) ) ) ) ),
		group( 'scan', states[ PROGRAM.length ].map( ( v, q ) => pixel( q, colour( v ), 'sc' ) ) ),
		Array.from( { length: warps }, ( _, w ) => outline( w, { stroke: C.ink, sw: 5, cls: 'ol' } ) ),
		outline( SHOWN, { id: 'olOne', stroke: C.sun, sw: 9 } ),
	] ) );

	d.add(
		text( X0, 1162, 'warp', { id: 'lab-warp', size: 52, weight: 700, fill: C.sun } ),
		text( X0 + 138, 1162, 'wavefront', { id: 'lab-wave', size: 44, weight: 700, fill: C.bounce } ),
		text( 980, 1162, `${ WARP } threads`, { id: 'lab-32', size: 44, weight: 700, anchor: 'end' } ),
	);

	// one decoder for the 32 lanes of a warp, and one decoder per core
	const N = 16, UP = 54, UX = 108, last = states[ PROGRAM.length ];
	const unit = ( t, y ) => rect( UX + t % N * UP + 4, y, UP - 8, UP - 8, { fill: colour( last[ members[ t ] ] ), rx: 6 } );

	d.add( group( 'D', [
		text( UX, 644, `${ decodes / warps / PROGRAM.length } decoder`, { size: 46, weight: 700, fill: C.good } ),
		text( UX + N * UP, 644, 'per warp', { size: 42, weight: 700, anchor: 'end', fill: C.dim } ),
		Array.from( { length: N }, ( _, c ) => line( UX + c * UP + UP / 2, 716, UX + c * UP + UP / 2, 820, { stroke: C.good, sw: 4 } ) ),
		rect( UX, 664, N * UP, 52, { fill: C.panel, stroke: C.good, sw: 6, rx: 10 } ),
		members.map( ( _, t ) => unit( t, t < N ? 740 : 794 ) ),
		group( 'Dcore', [
			text( UX, 950, `${ executed / warps / PROGRAM.length } decoders`, { size: 46, weight: 700, fill: C.warn } ),
			text( UX + N * UP, 950, 'per core', { size: 42, weight: 700, anchor: 'end', fill: C.dim } ),
			members.map( ( _, t ) => {

				const x = UX + t % N * UP, y = t < N ? 974 : 1078;
				return [ line( x + UP / 2, y + 30, x + UP / 2, y + 40, { stroke: C.warn, sw: 4 } ), rect( x + 5, y, UP - 10, 30, { fill: C.panel, stroke: C.warn, sw: 4, rx: 5 } ), unit( t, y + 38 ) ];

			} ),
		] ),
	] ) );

	tl.set( '#P, #D, #Dcore, #cur0, #cur1, #wire0, #wire1, #v0, #v1, #v2, #p0, #p1, #p2, #p3, .sc, .ol, #olOne, #lab-wave', { opacity: 0 }, 0 );

	// how it looks: one pixel at a time
	off( '#W, #cur2, #wire2, #lab-warp, #lab-32', 0.8 );
	on( '#P', 1 );
	tl.to( '.sc', { opacity: 1, duration: 0.05, stagger: 1.5 / threads }, 1.2 );
	off( '#scan', d.cue( 'It doesn' ) + 0.1 );

	// how it is: lockstep groups of 32
	on( '#p0', d.cue( 'A GPU runs threads' ) );
	tl.to( '.ol', { opacity: 1, duration: 0.3, stagger: 0.12 }, d.cue( 'lockstep groups' ) );
	on( '#olOne, #lab-32', d.cue( 'typically 32' ) );
	on( '#lab-warp', d.cue( 'warps or wavefronts' ) );
	on( '#lab-wave', d.cue( 'wavefronts' ) );

	// one warp: an instruction is fetched, and every cell executes it at once
	const fetch = d.cue( 'One instruction is fetched' ), exec = d.cue( 'executes it' ), next = d.cue( 'at the same moment' ), own = d.cue( 'each on its own data' );

	off( '#P', fetch - 0.5 );
	tl.set( '#v3, #decOn, #fanOn, #cellsOn', { opacity: 0 }, fetch - 0.25 );
	tl.set( '#v0', { opacity: 1 }, fetch - 0.25 );
	on( '#W', fetch - 0.2 );
	on( '#cur0', fetch + 0.1 );
	on( '#wire0', fetch + 0.5 );
	on( '#decOn', d.cue( 'fetched' ) );
	on( '#fanOn', d.cue( 'every thread in the group' ) );
	on( '#cellsOn', exec, 0.15 );
	on( '#v1', exec + 0.1, 0.2 );

	// and the next one
	off( '#cur0, #wire0, #cellsOn, #decOn, #fanOn', next, 0.2 );
	on( '#cur1', next + 0.3, 0.2 );
	on( '#wire1, #decOn', next + 0.5, 0.2 );
	on( '#fanOn', own - 0.15, 0.15 );
	on( '#cellsOn', own, 0.15 );
	on( '#v2', own + 0.1, 0.2 );

	// one decoder, not one per core
	const how = d.cue( 'how a GPU gets' ), love = d.cue( 'also why GPUs' );

	off( '#W, #stream, #cur1, #wire1, #lab-warp, #lab-wave, #lab-32', how - 0.5 );
	on( '#D', how - 0.1 );
	on( '#Dcore', d.cue( 'without thousands' ) );

	// every warp of the grid, stepping through the same stream
	off( '#D', love - 0.4 );
	tl.set( '#olOne', { opacity: 0 }, love - 0.2 );
	on( '#P, #stream, #lab-warp, #lab-32', love - 0.1 );

	[ d.cue( 'love work' ), d.cue( 'every thread does' ), d.cue( 'the same thing' ) ].forEach( ( t, k ) => {

		if ( k > 0 ) off( '#cur' + ( k - 1 ), t - 0.3, 0.2 );
		on( '#cur' + k, t - 0.3, 0.2 );
		on( '#p' + ( k + 1 ), t, 0.2 );

	} );

	// back to the first picture
	const back = d.cue( 'everything that follows' );

	off( '#P', back );
	tl.set( '#v3, #decOn, #fanOn, #cellsOn', { opacity: 1 }, back + 0.3 );
	on( '#W, #wire2', back + 0.4 );

}
