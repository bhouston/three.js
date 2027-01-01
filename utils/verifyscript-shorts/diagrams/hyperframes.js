// The HyperFrames case study: https://verifyscript.org/docs/case-studies/hyperframes

import { C, circle, group, line, path, rect } from '../shared/draw.js';
import { cursor, head, mono, plate, sans, stamp, story } from '../shared/scenes.js';

// packages/parsers/src/gsapParserAcorn.ts
const restValue = ( prop ) => prop === 'opacity' || prop.startsWith( 'scale' ) ? 1 : 0;

// packages/core/src/storyboard/parseStoryboard.ts
const seconds = ( value ) => Number.parseFloat( /(\d+(?:\.\d+)?)/.exec( value )[ 1 ] );

// packages/core/src/audioAutomation.ts: the progress of a curve that is bent through ( viaX, viaY )
function shapeVia( x, viaX, viaY ) {

	const dx = viaX - 0.5, dy = viaY - 0.5, edge = 0.999;
	const needX = dx > 0 ? dx / ( edge - viaX ) : dx < 0 ? - dx / ( viaX - ( 1 - edge ) ) : 0, needY = dy > 0 ? dy / ( edge - viaY ) : dy < 0 ? - dy / ( viaY - ( 1 - edge ) ) : 0;
	const w = Math.min( 1e6, Math.max( 1, needX, needY ) ), cx = viaX + dx / w, cy = viaY + dy / w;
	const spread = 2 - 2 * w, a = x * spread - 1 + 2 * w * cx, b = - x * spread - 2 * w * cx, t = conicParam( a, b, x ), rest = 1 - t, denominator = rest * rest + 2 * w * t * rest + t * t;
	return denominator > 0 ? ( 2 * w * cy * t * rest + t * t ) / denominator : x;

}

function conicParam( a, b, c ) {

	if ( Math.abs( a ) < 1e-12 ) return Math.abs( b ) < 1e-12 ? c : - c / b;
	const root = Math.sqrt( Math.max( 0, b * b - 4 * a * c ) );
	return [ ( - b + root ) / ( 2 * a ), ( - b - root ) / ( 2 * a ) ].filter( ( t ) => t >= - 1e-9 && t <= 1 + 1e-9 ).map( ( t ) => Math.min( 1, Math.max( 0, t ) ) )[ 0 ] ?? c;

}

export default function ( d ) {

	const { tl } = d, { show, pop, cover, hook, grid, why, end } = story( d );

	if ( restValue( 'autoAlpha' ) !== 0 || restValue( 'opacity' ) !== 1 || seconds( '500ms' ) !== 500 ) throw new Error( 'The values are right.' );

	cover( { bugs: 15, project: 'HyperFrames' } );
	hook( {
		title: 'WHERE DOES A FADE END?',
		source: [ '/**', ' * @ensures implies(', ' *   prop === "autoAlpha",', ' *   result === 1)', ' */', 'function restValue(prop) {', '  return prop === "opacity"', '    || prop.startsWith("scale")', '    ? 1 : 0;', '}' ],
		rule: [ 1, 3 ],
		output: [ 'prop = "autoAlpha"', [ ' → 0', C.fn ]],
	} );

	// The keyframes that are read from a fade
	const fade = d.cue( 'The fade with' ), into = d.cue( 'So it fades' ), invisible = d.cue( 'to invisible' );

	show( 'fade', fade, { ground: C.ink, title: 'FADE IN. TO WHAT?', label: 'parseGsapScript' },
		rect( 290, 490, 500, 420, { stroke: C.comment, sw: 8, dash: '20 16', rx: 20 } ), group( 'ghost', [ rect( 310, 510, 460, 380, { fill: C.yellow, rx: 14 } ), head( 540, 760, 'HELLO', 180, C.ink ) ] ),
		line( 160, 1050, 920, 1050, { stroke: C.edge, sw: 14 } ), circle( 160, 1050, 24, { id: 'playhead', fill: C.yellow } ),
		[[ 160, '0%' ], [ 920, '100%' ]].map( ( [ x, name ] ) => [ mono( x, 1130, name, 46, C.comment ), mono( x, 1195, `alpha ${ restValue( 'autoAlpha' ) }`, 46, C.fn, { weight: 700 } ) ] ),
		stamp( 'tada', 540, 700, 'TA-DA!', { size: 230 } ),
	);
	tl.to( '#ghost', { opacity: 0, duration: 0.5 }, fade + 0.3 ); tl.to( '#playhead', { attr: { cx: 920 }, duration: Math.max( 0.6, invisible - into ), ease: 'none' }, into ); pop( '#tada', invisible + 0.2 );

	grid( { contracts: 480, functions: 9565 } );
	why( { proof: '✓ 12,054 tests pass', got: 'These bugs' } );

	// 500ms is read as 500 seconds
	const write = d.cue( 'Write five hundred' ), get = d.cue( 'and you get five' ), long = d.cue( 'That\'s a long' ), value = seconds( '500ms' );

	show( 'duration', write, { ground: C.yellow, title: 'A VERY LONG SCENE', label: 'parseStoryboard' },
		plate( 540, 560, [ 'duration: ', [ '500ms', C.yellow ]], { w: 860, h: 140, size: 72 } ),
		group( 'secs', [ head( 540, 900, '0', 330, C.red, { id: 'secs-n' } ), sans( 540, 990, 'seconds', 64, C.ink ) ] ),
		group( 'minutes', [ plate( 540, 1150, `${ Math.floor( value / 60 ) } min ${ value % 60 } s`, { w: 760, h: 180, size: 150, font: head } ) ] ),
	);
	tl.show( '#secs', get, { duration: 0.2 } ); tl.count( '#secs-n', get, 0, value, { duration: 0.9 } ); pop( '#minutes', long );

	// The volume from 1 to 0, bent down to 0: the lowest value is moved to 0.001
	const volume = ( t ) => 1 - shapeVia( t, 0.5, 0.001 ), samples = Array.from( { length: 101 }, ( _, k ) => volume( k / 100 ) ), loudest = Math.max( ...samples );

	if ( Math.abs( volume( 0.25 ) - 1.12425 ) > 0.001 ) throw new Error( `The volume is ${ volume( 0.25 ) }.` );

	const bend = d.cue( 'Bend a volume' ), louder = d.cue( 'and first it gets' ), X = ( t ) => 130 + t * 820, Y = ( v ) => 1080 - v * 420;

	show( 'volume', bend, { ground: C.midnight, title: 'LOUDER THAN LOUD', label: 'sampleAutomationLane' },
		line( 130, Y( 0 ), 950, Y( 0 ), { stroke: '#40516a', sw: 8 } ), line( 130, Y( 1 ), 950, Y( 1 ), { stroke: '#9ecbff', sw: 6, dash: '18 14' } ), sans( 950, Y( 1 ) - 24, 'full volume', 42, '#9ecbff', { anchor: 'end' } ),
		path( `M ${ X( 0 ) } ${ Y( 1 ) } ${ samples.map( ( v, k ) => `L ${ X( k / 100 ).toFixed( 1 ) } ${ Y( v ).toFixed( 1 ) }` ).join( ' ' ) }`, { id: 'wave', stroke: C.yellow, sw: 16, draw: true } ),
		group( 'max', [ head( 540, 1265, `${ Math.round( loudest * 100 ) }%`, 190, C.fn ) ] ),
	);
	tl.draw( '#wave', bend + 0.5, { duration: 1.6 } ); pop( '#max', louder + 0.5 );

	// A click beside an image of 100 by 100, in the middle of a box of 400 by 300
	const click = d.cue( 'And click next' ), hit = d.cue( 'and you can still' ), none = d.cue( 'None of those' ), pixel = [ Math.floor( 10 * 100 / 400 ), Math.floor( 10 * 100 / 300 ) ];

	if ( pixel.join() !== '2,3' ) throw new Error( `The pixel is ${ pixel }.` );

	show( 'click', click, { ground: C.red, title: 'GHOST CLICK', label: 'mapPointToImagePixel' },
		rect( 140, 480, 800, 600, { stroke: C.paper, sw: 6, dash: '20 16', rx: 6 } ), rect( 440, 680, 200, 200, { fill: C.yellow } ), sans( 540, 796, 'image', 48, C.ink ),
		group( 'ripple', [ circle( 180, 520, 50, { fill: 'none', stroke: C.yellow, sw: 12 } ) ] ), cursor( 'arrow', 180, 520 ),
		group( 'pixel', [ plate( 540, 1180, `hit pixel ${ pixel.join( ', ' ) }`, { w: 780, h: 130, size: 72 } ) ] ),
		stamp( 'none', 540, 1000, 'NOT IN THIS VIDEO', { size: 130 } ),
	);
	tl.fromTo( '#arrow', { x: 160, y: 130 }, { x: 0, y: 0, duration: 0.5, ease: 'power2.out' }, click + 0.2 ); tl.show( '#ripple', hit - 0.4, { duration: 0.15, scale: 0.3 } ); pop( '#pixel', hit ); pop( '#none', none );

	end();

}
