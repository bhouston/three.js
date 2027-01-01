// The Pretext case study: https://verifyscript.org/docs/case-studies/pretext

import { C, circle, group, line, path, rect } from '../shared/draw.js';
import { bug, head, plate, sans, stamp, story } from '../shared/scenes.js';

// src/measurement.ts
const parseFontSize = ( font ) => {

	const m = font.match( /(?:^|\D)(\d+(?:\.\d+)?)\s*px/ );
	return m ? parseFloat( m[ 1 ] ) : 16;

};

const ON_PAGE = 63.34, MEASURED = 72.34, BOX = 64; // from the case study: `Nice` and three emoji in Arial of 12 pixels

// An emoji, drawn so that it looks the same everywhere.
const smiley = ( cx, cy, r ) => [ circle( cx, cy, r, { fill: C.yellow, stroke: C.ink, sw: 5 } ), circle( cx - r * 0.34, cy - r * 0.2, r * 0.12 + 1, { fill: C.ink } ), circle( cx + r * 0.34, cy - r * 0.2, r * 0.12 + 1, { fill: C.ink } ), path( `M ${ cx - r * 0.5 } ${ cy + r * 0.2 } Q ${ cx } ${ cy + r * 0.85 } ${ cx + r * 0.5 } ${ cy + r * 0.2 } Z`, { fill: C.ink, stroke: C.ink, sw: 3 } ) ].join( '' );

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );
	const fonts = [ '12px Arial', '12PX Arial', 'calc(24px / 2) Arial' ], sizes = fonts.map( parseFontSize );

	if ( sizes.join() !== '12,16,24' ) throw new Error( `The sizes are ${ sizes }.` );

	cover( { bugs: 1, project: 'Pretext' } );
	hook( {
		title: 'HOW BIG IS THIS FONT?',
		source: [ '/**', ' * @requires font === "12PX Arial"', ' * @ensures result === 12', ' */', 'function parseFontSize(font) {', '  const m = font.match(', '    /(?:^|\\D)(\\d+(?:\\.\\d+)?)\\s*px/)', '  return m', '    ? parseFloat(m[1]) : 16', '}' ],
		rule: [ 2, 2 ],
		output: [ 'font = "12PX Arial"', [ ' → 16', C.fn ]],
	} );

	// Three ways to write one size
	const care = d.cue( 'CSS doesn\'t care' ), code = d.cue( 'This code does' ), falls = d.cue( 'and it falls back' );

	show( 'sizes', care, { ground: C.ink, title: 'ALL THREE ARE 12', label: 'parseFontSize' },
		fonts.map( ( font, k ) => [
			plate( 400, 540 + k * 210, font, { w: 660, h: 140, size: 54, fill: '#2b2421' } ),
			group( `size${ k }`, [ head( 880, 605 + k * 210, sizes[ k ], 190, sizes[ k ] === 12 ? C.good : C.fn ) ] ),
		] ),
		stamp( 'sixteen', 540, 1225, '16 BY DEFAULT', { size: 130 } ),
	);
	pop( '#size0', code ); pop( '#size1', falls ); pop( '#size2', falls + 0.5 ); pop( '#sixteen', d.cue( 'back to 16' ) );

	grid( { contracts: 68, functions: 228 } );
	why( { proof: '✓ 341 tests pass', got: 'This bug got' } );

	// The text in its box, as wide as the page draws it and as wide as Pretext takes it to be
	if ( ! ( ON_PAGE < BOX && MEASURED > BOX ) ) throw new Error( 'The text does not wrap.' );

	const what = d.cue( 'So what does it' ), emoji = d.cue( 'Emoji. On' ), skips = d.cue( 'it skips the' ), wider = d.cue( 'The text seems' ), lines = d.cue( 'and one line becomes' );
	const S = 780 / BOX, left = 150, ruler = ( id, y, width, label, fill ) => group( id, [ line( left, y, left + width * S, y, { stroke: fill, sw: 16 } ), sans( left, y + 62, `${ label }: ${ width } px`, 46, fill, { anchor: 'start' } ) ] );
	const nice = head( left + 10, 660, 'Nice', 190, C.ink, { anchor: 'start' } );

	show( 'emoji', what, { ground: C.paper, title: 'ONE LINE BECOMES TWO', label: 'prepare' },
		rect( left - 10, 480, BOX * S + 20, 240, { stroke: C.ink, sw: 8, id: 'box', fill: '#ffffff' } ), nice,
		[ 0, 1, 2 ].map( ( k ) => group( `e${ k }`, [ smiley( 590 + k * 140, 596, 62 ) ] ) ),
		ruler( 'page', 1020, ON_PAGE, 'on the page', C.ink ), ruler( 'pre', 1150, MEASURED, 'in Pretext', C.red ),
		line( left + BOX * S, 980, left + BOX * S, 1230, { stroke: C.ink, sw: 5, dash: '14 12' } ),
	);
	tl.to( '#e0, #e1, #e2', { keyframes: [ { y: - 26, duration: 0.18 }, { y: 0, duration: 0.25, ease: 'bounce.out' } ], stagger: 0.12 }, emoji );
	tl.show( '#page', d.cue( 'and Pretext corrects' ) ); tl.show( '#pre', Math.max( skips, wider - 1 ) );
	tl.to( '#box', { attr: { height: 420 }, duration: 0.3, ease: 'power2.out' }, lines );
	tl.to( '#e2', { x: 222 - 870, y: 205, duration: 0.45, ease: 'power2.inOut' }, lines );

	// One bug
	const praise = d.cue( 'One bug in this' );

	show( 'praise', praise, { ground: C.midnight, title: '228 FUNCTIONS', label: 'Pretext' },
		`<g transform="translate( 540 790 ) scale( 4.6 )">${ group( 'lonely', [ bug( C.fn, C.midnight ) ] ) }</g>`,
		head( 540, 1190, '1 BUG', 210, C.paper ), stamp( 'wow', 540, 800, 'IMPRESSIVE', { size: 200 } ),
	);
	tl.to( '#lonely', { keyframes: [ 8, - 8, 8, - 8, 0 ].map( ( rotation ) => ( { rotation, duration: 0.18 } ) ), transformOrigin: '50% 50%' }, praise + 0.3 );
	pop( '#wow', d.cue( 'That\'s impressive' ) ); shake( '#praise', d.cue( 'That\'s impressive' ) );

	end();

}
