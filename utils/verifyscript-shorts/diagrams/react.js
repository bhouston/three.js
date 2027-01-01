// The React case study: https://verifyscript.org/docs/case-studies/react

import { C, circle, group, line, rect } from '../shared/draw.js';
import { head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// An excerpt of packages/react-dom-bindings/src/client/validateDOMNesting.js
function isTagValidWithParent( tag, parentTag ) {

	switch ( tag ) {

		case 'caption': case 'col': case 'colgroup': case 'input': return parentTag !== 'select';
		case 'td': case 'tr': return parentTag == null;

	}

	return true;

}

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( ! isTagValidWithParent( 'caption', 'div' ) || isTagValidWithParent( 'td', 'div' ) ) throw new Error( 'The caption is refused.' );

	cover( { bugs: 5, project: 'React' } );
	hook( {
		title: 'CAN THIS TAG GO HERE?',
		source: [ '/**', ' * @ensures implies(', ' *   tag === "caption"', ' *   && parent === "div", !result)', ' */', 'function isTagValid(tag, parent) {', '  switch (tag) {', '    case "caption":', '    case "col":', '    case "colgroup":', '    case "input":', '      return parent !== "select";', '    case "td":', '      return parent == null;' ],
		rule: [ 1, 3 ], simplified: true,
		output: [ 'tag = "caption", parent = "div"', [ ' → true', C.fn ]],
	} );

	// The cases as shelves: the caption falls to the rule of the input
	const falls = d.cue( 'The caption falls' ), fine = d.cue( 'and React says' ), shelf = ( k ) => 560 + k * 130;

	show( 'falls', falls, { ground: C.ink, title: 'FALLING THROUGH', label: 'isTagValidWithParent' },
		[ 'caption', 'col', 'colgroup', 'input' ].map( ( tag, k ) => [
			mono( 90, shelf( k ) + 16, [[ 'case ', C.yellow ], [ `"${ tag }"`, C.good ], ':' ], 48, C.paper, { anchor: 'start' } ),
			k < 3 ? line( 620, shelf( k ) + 50, 800, shelf( k ) + 50, { stroke: C.edge, sw: 8 } ) : line( 600, shelf( 3 ) + 70, 990, shelf( 3 ) + 70, { stroke: C.yellow, sw: 12 } ),
		] ),
		group( 'ball', [ plate( 890, 540, '<caption>', { w: 250, h: 90, size: 42, fill: C.red } ) ] ),
		group( 'rule2', [ plate( 540, 1130, 'parent !== "select"', { w: 900, h: 110, size: 56, fill: '#2b2421' } ) ] ),
		group( 'fine', [ head( 540, 1290, '"LOOKS FINE TO ME"', 104, C.good ) ] ),
		stamp( 'oops', 540, 760, 'OOPS.', { size: 250 } ),
	);
	tl.to( '#ball', { keyframes: [ 1, 2, 3 ].map( ( k ) => ( { y: k * 130, duration: 0.32, ease: 'bounce.out' } ) ) }, falls + 0.35 );
	tl.show( '#rule2', d.cue( 'the rule for input' ), { y: 20 } );
	tl.show( '#fine', fine, { y: 20 } );
	pop( '#oops', d.cue( 'Oops' ) );

	grid( { contracts: 293, functions: 5778 } );
	why( { proof: '✓ 7,405 tests pass', got: 'These bugs' } );

	// The HTML of the server, what the browser makes of it, and hydration
	const warning = d.cue( 'So you get' ), throws = d.cue( 'the browser throws' ), fails = d.cue( 'and hydration fails' );
	const tree = ( x, title, tags ) => [ rect( x, 500, 450, 480, { fill: '#1b283d', rx: 10 } ), head( x + 225, 590, title, 80, C.paper ), tags.map( ( [ id, tag, indent, fill ], k ) => group( id, [ mono( x + 30 + indent * 34, 680 + k * 76, tag, 42, fill, { anchor: 'start' } ) ] ) ) ];

	show( 'hydrate', warning, { ground: C.midnight, title: 'HYDRATION FAILED', label: 'hydrateRoot' },
		tree( 70, 'REACT', [[ 'r0', '<div>', 0, '#9ecbff' ], [ 'r1', '<caption>', 1, C.yellow ], [ 'r2', 'Title', 2, C.paper ]] ),
		tree( 560, 'BROWSER', [[ 'b0', '<div>', 0, '#9ecbff' ], [ 'b1', '<caption>', 1, C.yellow ], [ 'b2', 'Title', 2, C.paper ]] ),
		group( 'quiet', [ plate( 540, 1080, 'warnings: 0', { w: 620, h: 100, size: 54, fill: '#080f1b' } ) ] ),
		stamp( 'mismatch', 540, 1200, 'NO MATCH', { size: 190, fill: C.red, ink: C.paper } ),
	);
	tl.show( '#quiet', warning + 0.3 );
	tl.to( '#b1', { x: 420, y: 500, rotation: 50, opacity: 0, duration: 0.7, ease: 'power2.in' }, throws + 0.2 );
	tl.to( '#b2', { x: - 34, y: - 76, duration: 0.3 }, throws + 0.8 );
	pop( '#mismatch', fails ); shake( '#hydrate', fails );

	// The second try of a component, visible and hidden
	const again = d.cue( 'A component that fails' ), second = d.cue( 'gets a second try' ), hidden = d.cue( 'unless it' ), stays = d.cue( 'Then it shows' ), reveal = d.cue( 'even after' );
	const card = ( id, y, name ) => [ rect( 70, y, 940, 350, { fill: C.ink, rx: 10 } ), mono( 110, y + 75, `<Activity mode="${ name }">`, 44, C.comment, { anchor: 'start' } ), group( id + '-error', [ plate( 540, y + 210, '1st try: error', { w: 800, h: 130, size: 60, fill: C.red } ) ] ) ];

	show( 'activity', again, { ground: C.yellow, title: 'NO SECOND CHANCE', label: '<Activity>' },
		card( 'v', 470, 'visible' ), group( 'v-ok', [ plate( 540, 680, '2nd try: ok ✓', { w: 800, h: 130, size: 60, fill: C.good, ink: C.ink } ) ] ),
		group( 'hid', [ card( 'h', 860, 'hidden' ), group( 'h-fall', [ plate( 540, 1070, 'fallback', { w: 800, h: 130, size: 60, fill: C.edge } ) ] ), group( 'shown', [ rect( 90, 880, 860, 84, { fill: C.ink } ), mono( 110, 935, '<Activity mode="visible">', 44, C.yellow, { anchor: 'start' } ) ] ) ] ),
		group( 'still', [ head( 540, 1300, 'STILL THE FALLBACK', 110, C.red ) ] ),
	);
	pop( '#v-ok', second ); tl.show( '#hid', hidden, { y: 60 } ); pop( '#h-fall', stays ); tl.show( '#shown', reveal, { duration: 0.2 } ); pop( '#still', reveal + 0.5 );

	// The name in the list of styles without a unit has a capital K
	const style = d.cue( 'And one style' ), pixels = d.cue( 'gets pixels' ), capital = d.cue( 'because of a single' );

	show( 'capital', style, { ground: C.paper, title: 'ONE CAPITAL K', label: 'isUnitlessNumber' },
		sans( 540, 520, 'You write', 46, C.ink ), plate( 540, 610, 'WebkitBoxFlexGroup: 1', { w: 940, size: 62 } ),
		group( 'px', [ sans( 540, 750, 'You get', 46, C.ink ), plate( 540, 840, [ '-webkit-box-flex-group: 1', [ 'px', C.yellow ]], { w: 940, size: 56, fill: C.red } ) ] ),
		group( 'list', [ sans( 540, 990, 'The list of styles without a unit', 46, C.ink ), plate( 540, 1120, [ 'Web', [ 'K', C.red ], 'itBoxFlexGroup' ], { w: 940, h: 150, size: 80, fill: C.yellow, ink: C.ink, weight: 700 } ) ] ),
		group( 'ring', [ circle( 540 + ( 3.5 - 18 / 2 ) * 80 * 0.6, 1120, 50, { fill: 'none', stroke: C.red, sw: 12 } ) ] ),
	);
	pop( '#px', pixels ); tl.show( '#list', capital, { y: 30 } ); pop( '#ring', d.cue( 'capital K' ) );

	end();

}
