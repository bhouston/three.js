// The scenes that every case study video has (cover, function, contracts, why, end), and the parts its own scenes are made of.

import fs from 'fs';
import { C, circle, group, line, path, rect, text } from './draw.js';

// How wide the heading font and the code font are, per character and pixel of size.
const HEAD = 0.457, MONO = 0.6;

export const fit = ( content, size, width, advance = HEAD ) => Math.min( size, width / ( String( content ).length * advance ) );
export const head = ( x, y, content, size, fill, opts = {} ) => text( x, y, content, { size, fill, head: true, weight: 900, anchor: 'middle', ...opts } );
export const mono = ( x, y, content, size, fill, opts = {} ) => text( x, y, content, { size, fill, mono: true, anchor: 'middle', ...opts } );
export const sans = ( x, y, content, size, fill, opts = {} ) => text( x, y, content, { size, fill, weight: 800, anchor: 'middle', ...opts } );

// The logo of the site, as an image so that it keeps its own font, centered at `cx`.
const LOCKUP = fs.readFileSync( new URL( '../assets/lockup.svg', import.meta.url ) ).toString( 'base64' );
const logo = ( cx, y, w ) => `<image x="${ cx - w / 2 }" y="${ y }" width="${ w }" height="${ w * 80 / 392 }" href="data:image/svg+xml;base64,${ LOCKUP }" />`;

// A bug that looks up, around ( 0, 0 ) and 80 high.
export const bug = ( fill, eye ) => [
	[ - 18, 4, 26 ].map( ( y, k ) => [ - 1, 1 ].map( ( side ) => path( `M ${ side * 14 } ${ y } L ${ side * 32 } ${ y + ( k - 1 ) * 7 } L ${ side * 40 } ${ y + ( k - 1 ) * 18 }`, { stroke: fill, sw: 6 } ) ) ),
	path( 'M -7 -34 L -16 -52 M 7 -34 L 16 -52', { stroke: fill, sw: 5 } ),
	`<ellipse cx="0" cy="8" rx="22" ry="30" fill="${ fill }" />`, circle( 0, - 26, 14, { fill } ), circle( - 6, - 30, 4, { fill: eye } ), circle( 6, - 30, 4, { fill: eye } ), line( 0, - 10, 0, 36, { stroke: eye, sw: 4 } ),
].flat( Infinity ).join( '' );

// A word on a tilted plate, to be shown with `pop`.
export const stamp = ( id, cx, cy, words, { size = 180, width = 860, fill = C.yellow, ink = C.ink, turn = - 7 } = {} ) => {

	const s = fit( words, size, width - 80 ), w = words.length * s * HEAD + 80;
	return `<g transform="rotate( ${ turn } ${ cx } ${ cy } )">${ group( id, [ rect( cx - w / 2, cy - s * 0.58, w, s * 1.16, { fill } ), head( cx, cy + s * 0.36, words, s, ink ) ] ) }</g>`;

};

// Text on a plate, centered at ( cx, cy ).
export const plate = ( cx, cy, content, { w = 900, h = 120, size = 54, fill = C.ink, ink = C.paper, stroke, font = mono, ...opts } = {} ) => {

	const flat = [ content ].flat().map( ( part ) => Array.isArray( part ) ? part[ 0 ] : part ).join( '' ), s = fit( flat, size, w - 50, font === head ? HEAD : MONO );
	return rect( cx - w / 2, cy - h / 2, w, h, { fill, rx: 8, stroke, sw: stroke ? 6 : undefined } ) + font( cx, cy + s * 0.35, content, s, ink, opts );

};

export const cursor = ( id, x, y, fill = C.ink, edge = C.paper ) => `<g transform="translate( ${ x } ${ y } )">${ group( id, [ path( 'M 0 0 L 0 84 L 22 64 L 38 100 L 56 92 L 40 57 L 68 55 Z', { fill, stroke: edge, sw: 6 } ) ] ) }</g>`;

const KEYWORDS = /^(function|return|export|const|switch|case|null|undefined|true|false|if|else)$/;

// A line of code in the colors of the site, as the parts of a text. `doc` is for a line of a comment.
export function code( source ) {

	if ( /^\s*(\/\*\*|\*)/.test( source ) ) {

		const [ , star, rest ] = source.match( /^(\s*(?:\/\*\*|\*\/|\*)\s*)(.*)$/ );
		return [[ star, C.comment ], ...( rest.startsWith( '@' ) ? [[ rest.match( /^@\w+/ )[ 0 ], C.yellow ], ...code( rest.replace( /^@\w+/, '' ) ) ] : code( rest ) ) ];

	}

	return [ ...source.matchAll( /`[^`]*`|"[^"]*"|'[^']*'|\/\(\?.*?\/(?=\))|[A-Za-z_$][\w$]*|\d[\d_.]*|\s+|./g ) ].map( ( match ) => {

		const [ word ] = match, next = source[ match.index + word.length ];

		if ( /^(["'`]|\/\()/.test( word ) ) return [ word, C.good ];
		if ( KEYWORDS.test( word ) || /^\d/.test( word ) ) return [ word, C.yellow ];
		if ( /^[A-Za-z_$]/.test( word ) && next === '(' ) return [ word, C.fn ];
		return [ word, C.paper ];

	} );

}

/**
 * The parts of a case study video.
 *
 * @param {Object} d - The diagram, see the README.
 * @return {Object}
 */
export function story( d ) {

	const { tl } = d;

	// A scene fills the frame, and slides in over the one before it.
	const scene = ( id, ground, at, ...svg ) => {

		d.add( group( id, [ rect( 0, 0, 1082, 1920, { fill: ground } ), ...svg ] ) );
		if ( at > 0 ) tl.fromTo( '#' + id, { x: 1090, opacity: 1 }, { x: 0, duration: 0.35, ease: 'power3.out' }, at - 0.2 ).set( '#' + id, { opacity: 0 }, 0 );

	};

	const pop = ( selector, at, opts = {} ) => tl.fromTo( selector, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2)', ...opts }, at );
	const shake = ( selector, at ) => tl.to( selector, { keyframes: [ - 14, 14, - 9, 9, 0 ].map( ( x ) => ( { x, duration: 0.06 } ) ) }, at );

	// A scene about a bug: its title, and the function that has it.
	const show = ( id, at, { ground, title, label }, ...svg ) => {

		const dark = ground !== C.paper && ground !== C.yellow;
		scene( id, ground, at, head( 540, 340, title, fit( title, 160, 950 ), dark ? C.paper : C.ink ), mono( 540, 410, label, 42, dark ? C.yellow : C.red ), ...svg );

	};

	// The cover: the count, as many bugs, and the name of the project.
	const cover = ( { bugs, project } ) => {

		const end = d.cue( 'Here\'s one' ), left = bugs < 10 ? 440 : 690, width = 1000 - left, words = `${ bugs === 1 ? 'BUG' : 'BUGS' } IN ${ project.toUpperCase() }`, long = words.length > 20, height = long ? 500 : 560;
		const columns = Math.max( 1, Math.round( Math.sqrt( bugs * width / height ) ) ), rows = Math.ceil( bugs / columns ), cell = Math.min( width / columns, height / rows ), size = Math.min( 4.4, cell / 88 );
		const places = Array.from( { length: bugs }, ( _, k ) => [ left + ( k % columns + 0.5 ) * width / columns + ( k * 37 % 5 - 2 ) * cell * 0.07, 495 + ( Math.floor( k / columns ) + 0.5 ) * height / rows + ( k * 53 % 7 - 3 ) * cell * 0.05, bugs === 1 ? 20 : ( k * 97 ) % 360 ] );

		scene( 'cover', C.yellow, 0,
			head( 540, 300, 'FORMAL VERIFICATION', 112, C.ink ),
			head( 540, 425, 'FOUND', 124, C.ink ),
			places.map( ( [ x, y, angle ], k ) => `<g transform="translate( ${ x.toFixed( 1 ) } ${ y.toFixed( 1 ) } ) rotate( ${ angle } ) scale( ${ size.toFixed( 3 ) } )">${ group( `bug${ k }`, [ bug( C.ink, C.yellow ) ] ) }</g>` ),
			group( 'count', [ head( bugs < 10 ? 110 : 60, 990, String( bugs ), 640, C.red, { anchor: 'start' } ) ] ),
			long ? [ head( 540, 1135, bugs === 1 ? 'BUG IN' : 'BUGS IN', 110, C.ink ), head( 540, 1270, project.toUpperCase(), fit( project, 140, 950 ), C.ink ) ] : head( 540, 1250, words, fit( words, 150, 970 ), C.ink ),
			logo( 540, 1580, 640 ),
		);
		places.forEach( ( _, k ) => {

			tl.to( `#bug${ k }`, { keyframes: [ 6, - 6, 6, - 6, 6, - 6, 6, 0 ].map( ( rotation ) => ( { rotation, duration: 0.12 } ) ), transformOrigin: '50% 50%' }, 0.2 + ( k % 5 ) * 0.1 );
			tl.to( `#bug${ k }`, { y: - 1500 / size, duration: 1.1, ease: 'power2.in' }, end - 1.3 + ( k % 7 ) * 0.05 );

		} );
		tl.pulse( '#count', d.cue( `${ bugs } bug` ), { amount: 1.06 } );

	};

	// The function, its contract, and the output of VerifyScript. `source` are its lines, `rule` the first and the last line of the contract that fails.
	const hook = ( { title, source, rule: [ from, to ], output, simplified = false, command = 'vsc check', failure = 'Postcondition failed' } ) => {

		const one = d.cue( 'Here\'s one' ), contract = d.cue( 'We write a contract' ), rule = d.cue( 'in a comment:', 0.5 ), prove = d.cue( 'VerifyScript tries' ), broken = d.cue( 'Instead, it finds' ), input = d.cue( 'that breaks it.' );
		const doc = source.filter( ( row ) => /^\s*(\/\*\*|\*)/.test( row ) ).length, step = Math.min( 74, 680 / source.length ), size = Math.min( step * 0.7, 900 / ( Math.max( ...source.map( ( row ) => row.length ) ) * MONO ) );
		const top = 400 + ( 720 - step * source.length ) / 2, y = ( row ) => top + ( row + 0.68 ) * step;
		const row = ( k ) => mono( 84, y( k ), code( source[ k ] ), size, C.paper, { anchor: 'start' } );
		const result = ( k, content, fill, weight ) => mono( 62, 1188 + k * 66, content, fit( [ content ].flat( 2 ).join( '' ), 44, 1030, 0.7 ), fill, { anchor: 'start', weight } );

		scene( 'code', C.ink, one,
			head( 60, 330, title, fit( title, 120, 950 ), C.yellow, { anchor: 'start' } ),
			rect( 50, 400, 980, 720, { id: 'panel', fill: '#2b2421', stroke: C.edge, sw: 4, rx: 8 } ),
			rect( 62, top + from * step + 2, 956, ( to - from + 1 ) * step, { id: 'rule', fill: C.yellow, 'fill-opacity': 0.16 } ),
			source.slice( 0, doc ).map( ( _, k ) => group( `doc${ k }`, [ row( k ) ], { cls: 'doc' } ) ),
			group( 'body', source.slice( doc ).map( ( _, k ) => row( doc + k ) ) ),
			simplified ? text( 1010, 1096, 'simplified', { size: 32, fill: C.comment, anchor: 'end' } ) : '',
			rect( 50, 404, 980, 10, { id: 'scan', fill: C.yellow } ),
			group( 'terminal', [
				result( 0, [[ '$ ', C.yellow ], command ], C.paper ),
				group( 'proving', [ result( 1, 'proving…', C.comment ) ] ),
				group( 'failed', [ result( 1, failure, C.fn, 700 ) ] ),
				group( 'input', [ result( 2, output, C.paper, 700 ) ] ),
			] ),
		);
		tl.fromTo( '#body', { y: - doc * step / 2 }, { y: 0, duration: 0.45, ease: 'power2.inOut' }, contract );
		tl.show( '.doc', contract + 0.4, { duration: 0.2, stagger: 0.14, x: - 30 } );
		tl.show( '#rule', Math.max( rule, contract + 0.5 + doc * 0.14 ), { duration: 0.25 } );
		tl.show( '#terminal', prove, { duration: 0.2 } );
		tl.fromTo( '#scan', { opacity: 0 }, { opacity: 0.9, duration: 0.1 }, prove + 0.1 );
		tl.to( '#scan', { keyframes: [ 690, 0, 690, 0 ].map( ( to ) => ( { y: to, duration: ( broken - prove - 0.3 ) / 4, ease: 'sine.inOut' } ) ) }, prove + 0.2 );
		tl.to( '#scan, #proving', { opacity: 0, duration: 0.1 }, broken );
		tl.show( '#failed', broken, { duration: 0.1 } );
		tl.to( '#rule', { fill: C.red, attr: { 'fill-opacity': 0.75 }, duration: 0.2 }, broken );
		shake( '#panel', broken );
		tl.show( '#input', input, { duration: 0.2, y: 20 } );

	};

	// The functions with a contract, a square for each.
	const grid = ( { contracts, functions } ) => {

		const all = d.cue( 'We put contracts' ), columns = Math.ceil( Math.sqrt( contracts * 1.2 ) ), rows = Math.ceil( contracts / columns ), cell = Math.min( 901 / columns, 745 / rows ), left = 540 - columns * cell / 2 + cell * 0.09;

		scene( 'grid', C.ink, all,
			group( undefined, [ head( 90, 450, contracts, 310, C.yellow, { id: 'contracts', anchor: 'start' } ) ] ),
			[[ 320, 'FUNCTIONS', 112 ], [ 420, 'UNDER CONTRACT', 68 ]].map( ( [ y, words, size ] ) => head( contracts < 100 ? 420 : 560, y, words, size, C.paper, { anchor: 'start' } ) ),
			text( contracts < 100 ? 422 : 562, 470, `of ${ functions.toLocaleString( 'en-US' ) } in the project`, { size: 36, fill: C.comment } ),
			Array.from( { length: columns }, ( _, x ) => group( undefined, Array.from( { length: rows }, ( _, r ) => r * columns + x < contracts ? rect( left + x * cell, 540 + r * cell, cell * 0.82, cell * 0.82, { fill: C.yellow } ) : '' ), { cls: 'column' } ) ),
		);
		tl.count( '#contracts', all + 0.1, 0, contracts, { duration: 1.2 } );
		tl.fromTo( '.column', { opacity: 0.12 }, { opacity: 1, duration: 0.15, stagger: 1.1 / columns }, all + 0.15 );

	};

	// Why: the three reasons of the homepage. `proof` is what the last one shows, and `got` the phrase at which the bugs get through.
	const why = ( { proof, got } ) => {

		const at = d.cue( 'Why bother' ), reasons = [ d.cue( 'A test checks' ), d.cue( 'AI makes' ), d.cue( 'And it finds the bugs your' ) ], top = ( k ) => 430 + k * 302;
		const lines = [[ 'A TEST CHECKS ONE INPUT.', 'A PROOF COVERS THEM ALL.' ], [ 'AI MAKES IT PRACTICAL.' ], [ 'IT FINDS THE BUGS', 'YOUR TESTS MISS.' ]];
		const step = ( id, x, w, label, fill, ink ) => group( id, [ rect( x, top( 1 ) + 146, w, 84, { fill, rx: 6 } ), sans( x + w / 2, top( 1 ) + 201, label, 33, ink ) ] );

		scene( 'why', C.yellow, at,
			head( 540, 370, 'WHY BOTHER?', 180, C.ink ),
			lines.map( ( reason, k ) => group( `reason${ k }`, [
				rect( 50, top( k ), 980, 282, { fill: C.ink, rx: 8 } ),
				head( 136, top( k ) + 212, k + 1, 230, C.yellow ),
				reason.map( ( words, row ) => head( 230, top( k ) + 92 + row * 84, words, 72, row === 1 ? C.yellow : C.paper, { anchor: 'start' } ) ),
			] ) ),
			group( 'inputs', Array.from( { length: 24 }, ( _, k ) => circle( 244 + k * 32, top( 0 ) + 232, 12, { fill: k === 9 ? C.good : C.edge, cls: k === 9 ? 'tested' : 'rest' } ) ) ),
			step( 'agent', 230, 320, 'agent: contracts', C.paper, C.ink ), step( 'checks', 630, 360, 'VerifyScript: proof', C.yellow, C.ink ),
			group( 'then', [ head( 590, top( 1 ) + 214, '›', 90, C.paper ) ] ),
			group( 'tests', [ text( 230, top( 2 ) + 246, proof.startsWith( '✓' ) ? [[ '✓', C.good ], proof.slice( 1 ) ] : proof, { size: fit( proof, 44, 440, 0.53 ), weight: 800, fill: C.paper } ) ] ),
			group( 'sneak', [ 0, 1, 2 ].map( ( k ) => `<g transform="translate( ${ 745 + k * 100 } ${ top( 2 ) + 228 } ) rotate( 90 )">${ bug( C.fn, C.ink ) }</g>` ) ),
		);
		reasons.forEach( ( time, k ) => pop( `#reason${ k }`, time - 0.1 ) );
		tl.show( '#inputs', reasons[ 0 ] + 0.2 );
		tl.to( '.rest', { fill: C.yellow, duration: 0.1, stagger: 0.03 }, d.cue( 'covers them' ) );
		pop( '#agent', d.cue( 'your agent' ) );
		tl.show( '#then', d.cue( 'VerifyScript checks' ) - 0.1 );
		pop( '#checks', d.cue( 'VerifyScript checks' ) );
		tl.show( '#tests', d.cue( 'tests miss', 0.4 ) );
		tl.fromTo( '#sneak', { opacity: 0, x: - 60 }, { opacity: 1, x: 0, duration: 0.9, ease: 'power2.out' }, d.cue( got ) );

	};

	// The end: the line of the homepage, the logo and the address.
	const end = () => {

		const at = d.cue( 'Write a contract in a comment. Get' ), name = d.cue( 'VerifyScript dot org' );

		d.captionsEnd = at;
		scene( 'end', C.yellow, at,
			[[ 'WRITE A CONTRACT', C.ink ], [ 'IN A COMMENT.', C.ink ], [ 'GET AN INPUT', C.red ], [ 'THAT BREAKS IT.', C.red ]].map( ( [ words, fill ], k ) => group( `l${ k }`, [ head( 540, 370 + k * 148, words, 136, fill ) ] ) ),
			group( 'logo', [ logo( 540, 950, 940 ) ] ),
			group( 'url', [ rect( 90, 1220, 900, 120, { fill: C.ink } ), mono( 540, 1299, 'https://verifyscript.org', 56, C.yellow, { weight: 700 } ) ] ),
		);
		[ at + 0.05, d.cue( 'in a comment. Get' ), d.cue( 'Get an input' ), d.cue( 'that breaks it. VerifyScript dot' ) ].forEach( ( time, k ) => tl.show( `#l${ k }`, time, { y: 40, duration: 0.25 } ) );
		pop( '#logo', name - 0.15 );
		tl.show( '#url', name + 0.4, { y: 30 } );

	};

	return { scene, show, pop, shake, cover, hook, grid, why, end };

}
