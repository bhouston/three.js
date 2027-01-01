// The React Three Fiber case study: https://verifyscript.org/docs/case-studies/react-three-fiber

import { C, circle, group, line, rect } from '../shared/draw.js';
import { cursor, head, mono, plate, stamp, story } from '../shared/scenes.js';

// packages/test-renderer/src/helpers/frames.ts
const getFrameDelta = ( deltas, frame ) => deltas[ frame ] || undefined;

// The height of the view of a perspective camera, and what `viewport.height` says: it leaves the zoom out.
const visible = ( fov, distance, zoom ) => 2 * Math.tan( fov * Math.PI / 360 ) * distance / zoom;
const viewport = ( fov, distance ) => visible( fov, distance, 1 );

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( getFrameDelta( [ 0 ], 0 ) !== undefined || getFrameDelta( [ 0.5 ], 0 ) !== 0.5 ) throw new Error( 'The step of 0 is not lost.' );

	cover( { bugs: 11, project: 'React Three Fiber' } );
	hook( {
		title: 'HOW LONG WAS THE FRAME?',
		source: [ '/**', ' * @requires 0 <= frame', ' *   && frame < deltas.length', ' * @requires', ' *   Number.isFinite(deltas[frame])', ' * @ensures', ' *   result === deltas[frame]', ' */', 'function getFrameDelta(', '  deltas, frame) {', '  return deltas[frame] || undefined', '}' ],
		rule: [ 5, 6 ], simplified: true,
		output: [ 'deltas = [-0], frame = 0', [ ' → undefined', C.fn ]],
	} );

	// 0 || undefined
	const zero = d.cue( 'The input is zero' ), lost = d.cue( 'so the step is lost' );

	show( 'zero', zero, { ground: C.ink, title: 'ZERO IS FALSY', label: 'getFrameDelta' },
		group( 'z0', [ head( 540, 850, '0', 420, C.yellow ) ] ),
		group( 'z1', [ mono( 540, 1010, '0 || undefined', 84, C.paper ) ] ),
		group( 'z2', [ plate( 540, 1160, 'undefined', { fill: C.red, size: 110, w: 720, h: 170 } ) ] ),
		stamp( 'classic', 540, 690, 'CLASSIC.', { size: 220 } ),
	);
	pop( '#z0', zero + 0.1 );
	tl.show( '#z1', d.cue( 'Zero counts' ), { y: 20 } );
	tl.to( '#z0', { opacity: 0.15, duration: 0.3 }, lost );
	pop( '#z2', lost );
	pop( '#classic', d.cue( 'Classic' ) );

	grid( { contracts: 32, functions: 514 } );
	why( { proof: '✓ 292 unit tests pass', got: 'These bugs' } );

	// A light that loses its props: the default of its color is white, and it gets 0, which is black
	const remove = d.cue( 'Remove the color' ), back = d.cue( 'and it should go' ), black = d.cue( 'It goes black' );
	const bulb = ( id, cx, fill ) => group( id, [
		group( id + '-glow', [ 250, 205, 165 ].map( ( r ) => circle( cx, 830, r, { fill, 'fill-opacity': 0.16 } ) ) ),
		circle( cx, 830, 120, { fill } ), rect( cx - 52, 930, 104, 50, { fill } ),
		[ 0, 1, 2 ].map( ( k ) => rect( cx - 50, 992 + k * 28, 100, 18, { fill: '#acbbcd', rx: 9 } ) ),
	] );

	show( 'light', remove, { ground: C.midnight, title: 'LIGHTS OUT', label: 'diffProps' },
		group( 'props', [ plate( 540, 520, '<pointLight color="red" intensity={5} />', { size: 40, w: 980, h: 100, fill: '#080f1b' } ) ] ),
		group( 'none', [ plate( 540, 520, '<pointLight />', { size: 40, w: 980, h: 100, fill: '#080f1b' } ) ] ),
		bulb( 'red', 540, '#ff4a3d' ), bulb( 'white', 290, '#ffffff' ),
		group( 'dark', [ circle( 790, 830, 120, { fill: '#000000', stroke: '#40516a', sw: 6 } ), rect( 738, 944, 104, 40, { fill: '#000000', stroke: '#40516a', sw: 6 } ), [ 0, 1, 2 ].map( ( k ) => rect( 740, 992 + k * 28, 100, 18, { fill: '#40516a', rx: 9 } ) ) ] ),
		group( 'should', [ head( 290, 1190, 'SHOULD BE', 90, '#ffffff' ), mono( 290, 1250, 'intensity 1', 40, '#acbbcd' ) ] ),
		group( 'is', [ head( 790, 1190, 'IS', 90, C.fn ), mono( 790, 1250, 'intensity 0', 40, C.fn ) ] ),
	);
	tl.to( '#props, #red', { opacity: 0, duration: 0.25 }, back );
	tl.show( '#none', back, { duration: 0.25 } );
	pop( '#white', back ); tl.show( '#should', back );
	pop( '#dark', black ); tl.show( '#is', black );

	// A plane as large as the viewport, before a camera with a zoom of 2
	const zoom = d.cue( 'Zoom a camera' ), never = d.cue( 'and the viewport never' ), twice = d.cue( 'so your full-screen' );
	const says = viewport( 75, 5 ), is = visible( 75, 5, 2 ), W = 480, H = 320;

	if ( says.toFixed( 2 ) !== '7.67' || is.toFixed( 2 ) !== '3.84' ) throw new Error( 'The heights are not those of the case study.' );

	show( 'zoom', zoom, { ground: C.paper, title: 'TWICE TOO BIG', label: 'useThree().viewport' },
		group( 'plane', [ rect( 540 - W / 2, 790 - H / 2, W, H, { fill: C.yellow } ), [ 1, 2, 3 ].map( ( k ) => [ line( 540 - W / 2 + k * W / 4, 790 - H / 2, 540 - W / 2 + k * W / 4, 790 + H / 2, { stroke: '#af8629', sw: 3 } ), line( 540 - W / 2, 790 - H / 2 + k * H / 4, 540 + W / 2, 790 - H / 2 + k * H / 4, { stroke: '#af8629', sw: 3 } ) ] ) ] ),
		rect( 540 - W / 2, 790 - H / 2, W, H, { stroke: C.ink, sw: 14, rx: 10 } ), group( 'x1', [ plate( 540, 790, 'zoom 1', { w: 240, h: 90, size: 46 } ) ] ), group( 'x2', [ plate( 540, 790, 'zoom 2', { w: 240, h: 90, size: 46, fill: C.red } ) ] ),
		group( 'says', [ mono( 540, 1190, [ 'viewport.height  ', [ says.toFixed( 2 ), C.red ]], 50, C.ink, { weight: 700 } ) ] ),
		group( 'sees', [ mono( 540, 1260, `you see          ${ is.toFixed( 2 ) }`, 50, C.ink, { weight: 700 } ) ] ),
	);
	tl.to( '#x1', { opacity: 0, duration: 0.15 }, d.cue( 'in by two' ) );
	tl.show( '#x2', d.cue( 'in by two' ), { duration: 0.15 } );
	tl.show( '#says', never ); tl.show( '#sees', never + 0.5 );
	tl.to( '#plane', { scale: says / is, transformOrigin: '50% 50%', duration: 0.6, ease: 'power2.inOut' }, twice );

	// A group that captures the pointer: one move, two calls
	const capture = d.cue( 'And capture' ), arrive = d.cue( 'one move can' ), two = d.cue( 'arrive twice' );

	show( 'capture', capture, { ground: C.red, title: 'ONE MOVE, TWO EVENTS', label: 'createEvents' },
		rect( 110, 480, 860, 420, { stroke: C.paper, sw: 6, dash: '18 14', rx: 12 } ), mono( 140, 540, '<group>', 44, C.paper, { anchor: 'start' } ),
		rect( 360, 570, 360, 260, { fill: C.yellow, rx: 12 } ), mono( 540, 718, '<mesh>', 50, C.ink, { weight: 700 } ),
		cursor( 'pointer', 300, 740 ),
		[ 0, 1 ].map( ( k ) => group( `move${ k }`, [ plate( 540, 1000 + k * 130, 'onPointerMove', { w: 720, h: 108, size: 58 } ) ] ) ),
		stamp( 'x2x', 880, 1060, '×2', { size: 190, turn: 8 } ),
	);
	tl.to( '#pointer', { x: 330, y: - 70, duration: 0.6, ease: 'power2.inOut' }, arrive - 0.1 );
	pop( '#move0', arrive + 0.25 ); pop( '#move1', two ); pop( '#x2x', two + 0.25 ); shake( '#capture', two );

	end();

}
