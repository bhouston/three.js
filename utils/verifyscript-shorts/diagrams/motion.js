// The Motion case study: https://verifyscript.org/docs/case-studies/motion

import { C, circle, group, line, path, rect } from '../shared/draw.js';
import { head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// packages/motion-dom/src/render/dom/parse-transform.ts
const skewX = ( v ) => Math.atan( v[ 1 ] ) * 180 / Math.PI;

// packages/motion-dom/src/animation/waapi/easing/supported.ts has this curve for circIn, and the easing function of Motion is the other one
const CIRC_IN = [ 0, 0.65, 0.55, 1 ], circIn = ( p ) => 1 - Math.sin( Math.acos( p ) );

// The value of a Bézier curve of CSS at `x`.
function bezier( [ x1, y1, x2, y2 ], x ) {

	const at = ( a, b, t ) => 3 * a * t * ( 1 - t ) ** 2 + 3 * b * t * t * ( 1 - t ) + t ** 3;
	let low = 0, high = 1;
	for ( let k = 0; k < 40; k ++ ) at( x1, x2, ( low + high ) / 2 ) < x ? low = ( low + high ) / 2 : high = ( low + high ) / 2;
	return at( y1, y2, low );

}

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d ), matrix = [ 1, 0, 1, 1, 0, 0 ];

	if ( skewX( matrix ) !== 0 || Math.atan( matrix[ 2 ] ) * 180 / Math.PI !== 45 ) throw new Error( 'The slant is right.' );
	if ( bezier( CIRC_IN, 0.5 ).toFixed( 3 ) !== '0.863' || circIn( 0.5 ).toFixed( 3 ) !== '0.134' ) throw new Error( 'The easings are not those of the case study.' );

	cover( { bugs: 17, project: 'Motion' } );
	hook( {
		title: 'HOW SLANTED IS IT?',
		source: [ '/**', ' * @requires v.length === 6', ' *   && v[1] === 0 && v[2] === 1', ' * @ensures result === 45', ' */', 'const skewX = (v) =>', '  radToDeg(Math.atan(v[1]));' ],
		rule: [ 3, 3 ], simplified: true,
		output: [ 'v = [1, -0, 1, 1, 1, 1]', [ ' → -0', C.fn ]],
	} );

	// The matrix of skewX( 45deg )
	const reads = d.cue( 'It reads the wrong' ), swapped = d.cue( 'Skew X and' ), nx = ( k ) => 230 + k * 124;

	show( 'skew', reads, { ground: C.ink, title: '45° READS AS 0°', label: 'parseTransform' },
		`<g transform="translate( 540 660 ) skewX( -45 )">${ rect( - 130, - 130, 260, 260, { fill: C.yellow, rx: 8 } ) }</g>`,
		group( 'zero', [ head( 540, 720, '0°', 190, C.red ) ] ),
		matrix.map( ( value, k ) => mono( nx( k ), 960, value, 100, C.paper, { weight: 700 } ) ), mono( 130, 960, '(', 100, C.comment ), mono( 950, 960, ')', 100, C.comment ),
		group( 'read', [ circle( nx( 1 ), 926, 56, { fill: 'none', stroke: C.red, sw: 10 } ), sans( nx( 1 ), 1060, 'read', 48, C.fn ) ] ), group( 'right', [ circle( nx( 2 ), 926, 56, { fill: 'none', stroke: C.good, sw: 10 } ), sans( nx( 2 ) + 20, 1060, 'right', 48, C.good ) ] ),
		stamp( 'swap', 540, 1200, 'X ↔ Y', { size: 170 } ),
	);
	pop( '#read', reads + 0.2 ); pop( '#zero', d.cue( 'and says zero' ) ); pop( '#right', swapped ); pop( '#swap', swapped + 0.5 );

	grid( { contracts: 115, functions: 2447 } );
	why( { proof: '✓ 3,132 tests pass', got: 'These bugs' } );

	// A fade with circIn: the curve that was asked for, and that of the browser
	const two = d.cue( 'Two easings' ), ask = d.cue( 'Ask for a slow' ), gives = d.cue( 'and the browser gives' ), X = ( t ) => 190 + t * 700, Y = ( v ) => 1070 - v * 540;
	const curve = ( id, f, stroke ) => path( `M ${ Array.from( { length: 61 }, ( _, k ) => ( 1 - Math.cos( Math.PI * k / 60 ) ) / 2 ).map( ( t ) => `${ X( t ).toFixed( 1 ) } ${ Y( f( t ) ).toFixed( 1 ) }` ).join( ' L ' ) }`, { id, stroke, sw: 16, draw: true } );

	show( 'ease', two, { ground: C.midnight, title: 'SLOW START? NO.', label: 'supportedWaapiEasing' },
		rect( 190, 530, 700, 540, { fill: '#1b283d' } ), line( 190, 1070, 890, 530, { stroke: '#40516a', sw: 6, dash: '14 14' } ), curve( 'asked', circIn, C.yellow ), curve( 'got', ( t ) => bezier( CIRC_IN, t ), C.fn ),
		group( 'asked-name', [ head( 775, 1052, 'ASKED', 90, C.yellow ) ] ), group( 'got-name', [ head( 282, 612, 'GOT', 90, C.fn ) ] ),
		group( 'halfway', [ mono( 540, 1180, [ 'halfway: ', [ circIn( 0.5 ).toFixed( 2 ), C.yellow ], ' → ', [ bezier( CIRC_IN, 0.5 ).toFixed( 2 ), C.fn ]], 62, C.paper, { weight: 700 } ) ] ),
	);
	tl.draw( '#asked', ask, { duration: 1, ease: 'none' } ); tl.show( '#asked-name', ask + 0.5 ); tl.draw( '#got', gives, { duration: 1, ease: 'none' } ); tl.show( '#got-name', gives + 0.3 ); tl.show( '#halfway', gives + 0.8 );

	// useMotionTemplate: a 0 counts as no value
	const blur = d.cue( 'Animate a blur' ), gone = d.cue( 'and the zero' ), css = d.cue( 'What\'s left' ), template = ( value ) => `blur(${ value || '' }px)`;

	if ( template( 0 ) !== 'blur(px)' ) throw new Error( 'The zero stays.' );

	show( 'blur', blur, { ground: C.paper, title: 'THE MISSING ZERO', label: 'useMotionTemplate' },
		mono( 540, 620, [ 'blur(', [ '${0}', C.red ], 'px)' ], 92, C.ink, { weight: 700 } ), path( 'M 540 690 V 790 M 500 752 L 540 792 L 580 752', { stroke: C.ink, sw: 12 } ),
		plate( 540, 920, template( 0 ).replace( 'px', '   px' ), { w: 900, h: 190, size: 120 } ), group( 'nought', [ circle( 585, 915, 54, { fill: C.red } ), head( 585, 950, '0', 100, C.paper ) ] ),
		group( 'invalid', [ plate( 540, 1160, 'not valid CSS', { w: 760, h: 140, size: 76, fill: C.red } ) ] ),
	);
	tl.to( '#nought', { y: 1100, x: 120, rotation: 200, transformOrigin: '50% 50%', duration: 0.7, ease: 'power2.in' }, gone ); pop( '#invalid', css );

	// The React tree falls
	const scroll = d.cue( 'And map a scroll' ), crash = d.cue( 'and it can crash' ), nodes = [[ 540, 540 ], [ 300, 740 ], [ 780, 740 ], [ 180, 940 ], [ 420, 940 ], [ 660, 940 ], [ 900, 940 ]], parent = [ null, 0, 0, 1, 1, 2, 2 ];

	show( 'tree', scroll, { ground: C.red, title: 'DOWN GOES THE TREE', label: 'useTransform' },
		group( 'links', nodes.slice( 1 ).map( ( [ x, y ], k ) => line( x, y, ...nodes[ parent[ k + 1 ] ], { stroke: C.paper, sw: 8 } ) ) ),
		nodes.map( ( [ x, y ], k ) => group( `node${ k }`, [ circle( x, y, 68, { fill: k === 5 ? C.yellow : C.ink, stroke: C.paper, sw: 8 } ), k === 5 ? head( x, y + 30, '1→0', 66, C.ink ) : '' ] ) ),
		group( 'thrown', [ plate( 540, 1190, 'Offsets must be non-decreasing', { w: 960, h: 120, size: 50 } ) ] ),
	);
	tl.pulse( '#node5', d.cue( 'in reverse' ), { amount: 1.4 } ); tl.show( '#thrown', crash, { duration: 0.15 } ); shake( '#tree', crash );
	tl.to( '#links', { opacity: 0, duration: 0.2 }, crash + 0.3 );
	nodes.forEach( ( _, k ) => tl.to( `#node${ k }`, { y: 1500, rotation: k % 2 ? 160 : - 160, transformOrigin: '50% 50%', duration: 0.9, ease: 'power2.in' }, crash + 0.3 + ( k * 3 % 7 ) * 0.06 ) );

	end();

}
