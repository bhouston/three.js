// The pi case study: https://verifyscript.org/docs/case-studies/pi

import { C, circle, group, line, rect } from '../shared/draw.js';
import { head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// packages/coding-agent/src/core/tools/truncate.ts
function formatSize( bytes ) {

	if ( bytes < 1024 ) return `${ bytes }B`;
	if ( bytes < 1024 * 1024 ) return `${ ( bytes / 1024 ).toFixed( 1 ) }KB`;
	return `${ ( bytes / ( 1024 * 1024 ) ).toFixed( 1 ) }MB`;

}

// packages/tui/src/components/stack.ts: `distribute`, for panels that start at 0
function distribute( weights, amount ) {

	const sizes = weights.map( () => 0 ), total = weights.reduce( ( a, b ) => a + b );
	let remaining = amount;

	while ( remaining > 0 ) weights.forEach( ( weight, k ) => {

		const delta = Math.min( remaining, Math.max( 1, Math.floor( remaining * weight / total ) ) );
		if ( remaining > 0 ) [ sizes[ k ], remaining ] = [ sizes[ k ] + delta, remaining - delta ];

	} );

	return sizes;

}

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d ), sizes = distribute( [ 1, 1 ], 80 );

	if ( formatSize( 1048575 ) !== '1024.0KB' || formatSize( 1048576 ) !== '1.0MB' ) throw new Error( 'The size is right.' );
	if ( sizes.join() !== '53,27' ) throw new Error( `The panels have ${ sizes } columns.` );

	cover( { bugs: 25, project: 'pi' } );
	hook( {
		title: 'HOW BIG IS THE FILE?', command: 'vsc test', failure: 'formatSize failed',
		source: [ '/**', ' * @requires 1048000 <= bytes', ' *   && bytes < 1048576', ' * @ensures result !== "1024.0KB"', ' */', 'function formatSize(bytes) {', '  if (bytes < 1024)', '    return `${bytes}B`;', '  if (bytes < 1024 * 1024)', '    return `${(bytes / 1024)', '      .toFixed(1)}KB`;' ],
		rule: [ 3, 3 ], simplified: true,
		output: [ 'bytes = 1048575', [ ' → "1024.0KB"', C.fn ]],
	} );

	// The unit is picked, then the number is rounded
	const below = d.cue( 'Just below a' ), rounds = d.cue( 'it rounds up' ), after = d.cue( 'after it picked' );

	show( 'size', below, { ground: C.ink, title: 'PICK, THEN ROUND', label: 'formatSize' },
		sans( 540, 520, '1,048,575 bytes', 60, C.comment ), group( 'exact', [ head( 540, 740, '1023.999 KB', 190, C.paper ) ] ),
		group( 'rounded', [ head( 540, 740, '1024.0 KB', 220, C.fn ) ] ),
		group( 'one', [ sans( 540, 900, 'one byte more', 52, C.comment ), head( 540, 1120, '1.0 MB', 240, C.good ) ] ),
	);
	tl.to( '#exact', { opacity: 0, duration: 0.15 }, rounds ); pop( '#rounded', rounds ); shake( '#size', rounds ); tl.show( '#one', after, { y: 30 } );

	grid( { contracts: 191, functions: 2004 } );
	why( { proof: '✓ 3,742 tests pass', got: 'These bugs' } );

	// Two panels of equal weight in 80 columns
	const panels = d.cue( 'Two panels' ), gets = d.cue( 'One gets 53' ), W = 940, x = 70, share = ( columns ) => W * columns / 80;

	show( 'panels', panels, { ground: C.yellow, title: 'HALF AND HALF', label: 'HStack.render' },
		rect( x - 10, 500, W + 20, 560, { fill: C.ink, rx: 14 } ), [ 0, 1, 2 ].map( ( k ) => circle( x + 30 + k * 40, 540, 12, { fill: [ C.red, C.yellow, C.good ][ k ] } ) ),
		rect( x + 10, 580, W / 2 - 20, 460, { id: 'p0', fill: '#473a34', rx: 6 } ), rect( x + W / 2 + 10, 580, W / 2 - 20, 460, { id: 'p1', fill: C.fn, rx: 6 } ),
		group( 'size0', [ head( x + W / 4, 860, 40, 220, C.paper, { id: 'n0' } ) ] ), group( 'size1', [ head( x + W * 3 / 4, 860, 40, 220, C.ink, { id: 'n1' } ) ] ),
		group( 'weights', [ mono( 540, 1125, 'grow: 1   grow: 1', 64, C.ink, { weight: 700 } ) ] ),
		stamp( 'equal', 540, 1235, '"EQUAL"', { size: 130, fill: C.red, ink: C.paper } ),
	);
	tl.to( '#p0', { attr: { width: share( sizes[ 0 ] ) - 20 }, duration: 0.5, ease: 'back.out(1.6)' }, gets );
	tl.to( '#p1', { attr: { x: x + share( sizes[ 0 ] ) + 10, width: share( sizes[ 1 ] ) - 20 }, duration: 0.5, ease: 'back.out(1.6)' }, gets );
	tl.to( '#size0', { x: share( sizes[ 0 ] ) / 2 - W / 4, duration: 0.5 }, gets ); tl.to( '#size1', { x: share( sizes[ 0 ] ) + share( sizes[ 1 ] ) / 2 - W * 3 / 4, duration: 0.5 }, gets );
	tl.count( '#n0', gets, 40, sizes[ 0 ], { duration: 0.5 } ); tl.count( '#n1', gets, 40, sizes[ 1 ], { duration: 0.5 } ); pop( '#equal', gets + 1 );

	// "foo " in the file, and "foo" after the space at its end is removed
	const text = 'foo bar\nfood\n';

	if ( text.split( 'foo ' ).length - 1 !== 1 || text.split( 'foo '.trimEnd() ).length - 1 !== 2 ) throw new Error( 'The counts differ from those of the case study.' );

	const edit = d.cue( 'Ask for an edit' ), once = d.cue( 'It\'s in the file' ), twice = d.cue( 'but pi finds' ), refuses = d.cue( 'and refuses' ), ch = 84;
	const mark = ( id, row, length, stroke ) => group( id, [ rect( 190, 695 + row * 150, length * ch, 130, { fill: stroke, 'fill-opacity': 0.55, rx: 8 } ) ] );

	show( 'edit', edit, { ground: C.midnight, title: 'NOT UNIQUE?', label: 'the edit tool' },
		plate( 540, 540, [ 'find ', [ '"foo "', C.yellow ]], { w: 760, h: 120, size: 66, fill: '#1b283d' } ), rect( 90, 660, 900, 360, { fill: '#080f1b', rx: 12 } ),
		mark( 'exact1', 0, 4, '#2f7d4a' ), mark( 'trim1', 0, 3, C.red ), mark( 'trim2', 1, 3, C.red ),
		[ 'foo bar', 'food' ].map( ( row, k ) => mono( 190, 800 + k * 150, row, 140, C.paper, { anchor: 'start' } ) ),
		group( 'found1', [ head( 540, 1125, 'FOUND: 1', 110, C.good ) ] ), group( 'found2', [ head( 540, 1125, 'FOUND: 2', 110, C.fn ) ] ),
		stamp( 'refused', 540, 1235, 'EDIT REFUSED', { size: 130, turn: - 4, fill: C.red, ink: C.paper } ),
	);
	tl.show( '#exact1, #found1', once ); tl.to( '#exact1, #found1', { opacity: 0, duration: 0.15 }, twice ); tl.show( '#trim1, #trim2', twice + 0.1, { stagger: 0.2 } ); tl.show( '#found2', twice + 0.2 ); pop( '#refused', refuses ); shake( '#edit', refuses );

	// 2 and a half, and the text of the terminal
	const write = d.cue( 'And write two' ), shows = d.cue( 'The terminal shows' );

	show( 'half', write, { ground: C.paper, title: 'TWO AND A HALF', label: 'renderLatex' },
		head( 430, 760, '2', 330, C.ink ), head( 620, 640, '1', 170, C.ink ), line( 560, 664, 680, 664, { stroke: C.ink, sw: 14 } ), head( 620, 810, '2', 170, C.ink ),
		group( 'shown', [ plate( 540, 985, '21/2', { w: 700, h: 250, size: 200 } ) ] ), stamp( 'ten', 540, 1235, `THAT'S ${ 21 / 2 }`, { size: 150, fill: C.red, ink: C.paper } ),
	);
	pop( '#shown', shows ); pop( '#ten', shows + 0.9 );

	end();

}
