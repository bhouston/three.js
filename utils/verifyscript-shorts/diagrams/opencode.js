// The OpenCode case study: https://verifyscript.org/docs/case-studies/opencode

import { C, group, rect } from '../shared/draw.js';
import { head, mono, plate, sans, story } from '../shared/scenes.js';

// packages/tui/src/util/locale.ts
const truncateLeft = ( str, len ) => str.length <= len ? str : '…' + str.slice( - ( len - 1 ) );
const titlecase = ( str ) => str.replace( /\b\w/g, ( c ) => c.toUpperCase() );

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( truncateLeft( '\uffffa', 1 ).length !== 3 ) throw new Error( 'The counterexample is another one.' );
	if ( truncateLeft( 'hello', 1 ) !== '…hello' || truncateLeft( 'hello', 3 ) !== '…lo' ) throw new Error( 'The text gets shorter.' );

	cover( { bugs: 18, project: 'OpenCode' } );
	hook( {
		title: 'MAKE IT SHORTER',
		source: [ '/**', ' * @requires len >= 0', ' * @ensures result.length <= len', ' */', 'function truncateLeft(str, len) {', '  if (str.length <= len)', '    return str', '  return "…"', '    + str.slice(-(len - 1))', '}' ],
		rule: [ 2, 2 ],
		output: [ 'len = 1', [ ' → 3 characters', C.fn ]],
	} );

	// hello, in 3 characters and in 1
	const shorten = d.cue( 'Shorten a text' ), longer = d.cue( 'and it gets' ), not = d.cue( 'That\'s not how' );
	const row = ( id, y, len ) => group( id, [ sans( 90, y, `in ${ len }`, 54, C.comment, { anchor: 'start' } ), plate( 620, y - 20, truncateLeft( 'hello', len ), { w: 130 + 90 * truncateLeft( 'hello', len ).length, h: 150, size: 120, fill: truncateLeft( 'hello', len ).length > len ? C.red : '#2b2421' } ) ] );

	show( 'short', shorten, { ground: C.ink, title: '"SHORTER"', label: 'truncateLeft' },
		row( 't5', 580, 5 ), row( 't3', 790, 3 ), row( 't1', 1000, 1 ), group( 'why0', [ mono( 540, 1180, 'slice(-0) cuts nothing', 58, C.yellow ) ] ),
	);
	tl.show( '#t3', shorten + 0.35 ); pop( '#t1', longer ); shake( '#short', longer ); tl.show( '#why0', not );

	grid( { contracts: 217, functions: 2252 } );
	why( { proof: '✓ 1,023 tests pass', got: 'These bugs' } );

	// \b sees a border at every accent
	const words = [ 'don\'t', 'crème', 'brûlée' ], titles = words.map( titlecase );

	if ( titles.join( ' ' ) !== 'Don\'T CrèMe BrûLéE' ) throw new Error( `The title is ${ titles.join( ' ' ) }.` );

	const title = d.cue( 'Title case puts' );
	const big = ( id, y, word, from ) => group( id, [ plate( 540, y, [ ...word ].map( ( letter, k ) => [ letter, k > 0 && letter !== from[ k ] ? C.red : C.ink ] ), { w: 900, h: 230, size: 220, fill: C.paper, font: head } ) ] );

	show( 'title', title, { ground: C.yellow, title: 'TITLE CASE', label: 'titlecase' }, titles.map( ( word, k ) => big( `w${ k }`, 620 + k * 265, word, words[ k ] ) ) );
	pop( '#w0', title + 0.5 ); pop( '#w1', d.cue( 'crème' ) ); pop( '#w2', d.cue( 'brûlée' ) );

	// The lines of the patch and its context are written with LF: a, c (was b) and d
	const patch = d.cue( 'Patch one line' ), part = d.cue( 'and part of it' ), rest = d.cue( 'The rest does not' );
	const ending = ( id, y, name, fill, ink ) => group( id, [ plate( 850, y, name, { w: 260, h: 110, size: 60, fill, ink, weight: 700 } ) ] );

	show( 'lines', patch, { ground: C.midnight, title: 'MIXED LINE ENDINGS', label: 'derive' },
		rect( 70, 480, 940, 580, { fill: '#080f1b', rx: 12 } ), [ 0, 1, 2 ].map( ( k ) => mono( 130, 590 + k * 180, k + 1, 60, '#40516a', { anchor: 'start' } ) ),
		mono( 240, 600, 'a', 110, C.paper, { anchor: 'start' } ), group( 'b', [ mono( 240, 780, 'b', 110, C.paper, { anchor: 'start' } ) ] ), group( 'c', [ mono( 240, 780, 'c', 110, C.yellow, { anchor: 'start' } ) ] ), mono( 240, 960, 'd', 110, C.paper, { anchor: 'start' } ),
		[ 0, 1, 2 ].map( ( k ) => ending( `crlf${ k }`, 570 + k * 180, 'CRLF', '#1b283d', '#9ecbff' ) ), [ 0, 1 ].map( ( k ) => ending( `lf${ k }`, 570 + k * 180, 'LF', C.red, C.paper ) ),
		group( 'mixed', [ head( 540, 1220, 'ONE FILE, TWO KINDS', 110, C.fn ) ] ),
	);
	tl.to( '#b', { opacity: 0, duration: 0.15 }, patch + 0.7 ); pop( '#c', patch + 0.7 ); tl.to( '#crlf0, #crlf1', { opacity: 0, duration: 0.15 }, part + 0.3 ); pop( '#lf0, #lf1', part + 0.3 ); tl.pulse( '#crlf2', rest, { amount: 1.2 } ); tl.show( '#mixed', rest );

	// kok-IN starts with ko
	const speaks = d.cue( 'And if your browser' ), greets = d.cue( 'the site greets' ), both = d.cue( 'They both start' );

	if ( ! 'kok-IN'.toLowerCase().startsWith( 'ko' ) ) throw new Error( 'The letters differ.' );

	show( 'korean', speaks, { ground: C.red, title: 'WRONG LANGUAGE', label: 'detectFromLanguages' },
		sans( 540, 520, 'Accept-Language', 50, C.paper ), plate( 540, 640, [[ 'ko', C.yellow ], 'k-IN' ], { w: 620, h: 180, size: 130 } ), sans( 540, 790, 'Konkani', 56, C.paper ),
		group( 'hello', [ plate( 540, 960, '안녕하세요', { w: 860, h: 220, size: 130, fill: C.paper, ink: C.ink, font: sans } ), sans( 540, 1130, 'Korean', 56, C.paper ) ] ),
		group( 'ko', [ plate( 540, 1240, [[ 'ko', C.yellow ], 'k  =  ', [ 'ko', C.yellow ], ' ?' ], { w: 700, h: 120, size: 76 } ) ] ),
	);
	pop( '#hello', greets ); tl.show( '#ko', both, { y: 20 } );

	end();

}
