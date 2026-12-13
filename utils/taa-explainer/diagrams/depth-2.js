// The blind spot of the geometry check, seen from above: a camera chases a car at its speed. The check expects the car
// where it was in the world a frame ago, which is closer to the camera of this frame than the car is.

import { C, group, path, polygon, rect, text } from '../shared/draw.js';
import { DARK, INK, haltonPoints, render, view } from '../shared/taa2d.js';
import { head } from './_ghost.js';

// the camera looks right, along the road. A frame ago it was at CAM and the back of the car at CAR; both have since moved by MOVE
const LANE = 470, CAM = 220, CAR = 780, MOVE = 300, LENGTH = 230, WIDTH = 120;

const car = ( x, { id, stroke, dash, fill = C.panel } ) => group( id, [
	rect( x, LANE - WIDTH / 2, LENGTH, WIDTH, { fill, stroke, sw: 5, rx: 26, dash, cls: 'body' } ),
	rect( x + 62, LANE - WIDTH / 2 + 16, 104, WIDTH - 32, { stroke, sw: 3, rx: 12, dash, cls: 'body' } ),
	[ - 1, 1 ].map( ( side ) => [ 43, 177 ].map( ( along ) => rect( x + along - 20, LANE + side * ( WIDTH / 2 + 7 ) - 6, 40, 12, { fill: stroke, rx: 4, cls: 'wheel', opacity: dash ? 0.5 : 1 } ) ) ),
] );

const camera = ( x, { stroke, dash } ) => [
	rect( x - 86, LANE - 30, 52, 60, { fill: C.panel, stroke, sw: 4, rx: 8, dash } ),
	polygon( [[ x, LANE ], [ x - 34, LANE - 24 ], [ x - 34, LANE + 24 ]], { fill: C.panel, stroke, 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-dasharray': dash } ),
];

// a depth: a bracket from a camera to a surface, with what it is after it
const depth = ( id, from, to, y, label, stroke ) => group( id, [
	path( `M ${ from } ${ y - 16 } L ${ from } ${ y } L ${ to } ${ y } L ${ to } ${ y - 16 }`, { stroke, sw: 5 } ),
	text( to + 24, y + 6, label, { size: 30, weight: 700, fill: stroke } ),
] );

// the car as the screen shows it
const SHAPE = { background: DARK, shapes: [ { points: [[ 4.3, 0.8 ], [ 9.7, 0.8 ], [ 11.1, 3.1 ], [ 12.7, 3.5 ], [ 13.1, 6.1 ], [ 0.9, 6.1 ], [ 1.3, 3.5 ], [ 2.9, 3.1 ]], color: INK } ] };

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', 'The blind spot: moving objects' ), head( 'fix', 'The fix: a surface remembers its own depth', { fill: C.good } ) );

	// a frame ago, and now: the camera and the car have both moved on by the same distance

	d.add( group( 'was', [
		camera( CAM, { stroke: C.bounce, dash: '12 10' } ), car( CAR, { stroke: C.bounce, dash: '12 10', fill: 'none' } ),
		text( CAR + LENGTH / 2, LANE - WIDTH / 2 - 34, 'last frame', { size: 30, weight: 700, fill: C.bounce, anchor: 'middle' } ),
	] ) );

	d.add( group( 'now', [
		camera( CAM + MOVE, { stroke: C.ink } ), car( CAR + MOVE, { id: 'car', stroke: C.sun } ),
		text( CAR + MOVE + LENGTH / 2, LANE - WIDTH / 2 - 34, 'this frame', { id: 'is', size: 30, weight: 700, fill: C.sun, anchor: 'middle' } ),
		text( CAM + MOVE - 60, LANE + 70, 'camera', { size: 26, fill: C.dim, anchor: 'middle' } ),
	] ) );

	// the depths: what the camera saw a frame ago, what the check expects now, what the camera sees now

	d.add( depth( 'seen', CAM, CAR, 660, 'depth of the car, last frame', C.bounce ) );
	d.add( depth( 'expected', CAM + MOVE, CAR, 730, 'expected: closer', C.warn ) );
	d.add( depth( 'own', CAM, CAR, 730, 'remembered by the car', C.good ) );
	d.add( depth( 'is-depth', CAM + MOVE, CAR + MOVE, 800, 'depth of the car, now', C.sun ) );

	d.add( text( 1480, 742, '=  the same', { id: 'same', size: 40, weight: 900, fill: C.ink } ) );
	d.add( text( 1480, 772, '≠  reject', { id: 'reject', size: 40, weight: 900, fill: C.warn } ) );
	d.add( text( 1480, 702, '=  keep', { id: 'keep', size: 40, weight: 900, fill: C.good } ) );

	// where the check looks for the car: its place in the world a frame ago
	d.add( rect( CAR - 14, LANE - WIDTH / 2 - 14, LENGTH + 28, WIDTH + 28, { id: 'spot', stroke: C.warn, sw: 5, rx: 34 } ) );

	// what the screen shows of the car: one sample a pixel when its history is thrown away, and many when it is kept

	const v = view( 1400, 262, 26 ), w = 14 * 26, h = 7 * 26;
	const screen = ( id, image, stroke, label ) => group( id, [
		v.image( image ), rect( 1400, 262, w, h, { stroke, sw: 4 } ),
		text( 1400 + w / 2, 262 + h + 48, label, { size: 40, weight: 900, fill: stroke, anchor: 'middle' } ),
	] );

	d.add( screen( 'jagged', render( SHAPE, 14, 7 ), C.warn, 'jagged' ), screen( 'smooth', render( SHAPE, 14, 7, haltonPoints( 16 ) ), C.good, 'history kept' ) );

	// the timeline

	const chase = d.cue( 'chasing a car' );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#was', chase - 0.4 ).show( '#now', chase + 0.4 );
	tl.fromTo( '#now', { x: - MOVE }, { x: 0, duration: 1.2, ease: 'power2.inOut' }, chase + 0.4 );

	tl.show( '#seen, #is-depth', d.cue( 'its depth does not change' ) ).show( '#same', d.cue( 'its depth does not change', 0.6 ) );

	const stood = d.cue( 'the world stood still' );

	tl.hide( '#same', stood - 0.3 );
	tl.show( '#spot', d.cue( 'where the car was' ), { scale: 1.15 } );
	tl.show( '#expected', d.cue( 'from where the camera is now' ) );

	const thrown = d.cue( 'newly uncovered' );

	tl.show( '#reject', d.cue( 'It is not' ) ).to( '#car .body', { stroke: C.warn, duration: 0.3 }, thrown ).to( '#car .wheel', { fill: C.warn, duration: 0.3 }, thrown );
	tl.show( '#jagged', d.cue( 'The car turns jagged' ) );

	const fix = d.cue( 'The fix is' ), compare = d.cue( 'compare that' );

	tl.hide( '#head', fix - 0.3 ).show( '#fix', fix, { x: - 24 } );
	tl.hide( '#expected, #reject, #spot', fix );
	tl.show( '#own', d.cue( 'remember its own depth' ) );
	tl.hide( '#jagged', compare - 0.3 );
	tl.show( '#keep', d.cue( 'They match' ) ).to( '#car .body', { stroke: C.sun, duration: 0.3 }, d.cue( 'They match' ) ).to( '#car .wheel', { fill: C.sun, duration: 0.3 }, d.cue( 'They match' ) ).show( '#smooth', d.cue( 'keeps its history' ) );

}
