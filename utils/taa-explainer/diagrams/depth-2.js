// The trap of the geometry check, seen from above: a car that drives toward the camera changes its depth,
// and only its own motion in depth tells that from a different surface.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { DARK, INK, haltonPoints, render, view } from '../shared/taa2d.js';
import { head } from './_ghost.js';

// the camera looks right: depth is the distance across the frame
const CAM = [ 200, 570 ], WALL = 1740, AXIS = 846;
const LENGTH = 230, WIDTH = 120;

// the centre of the car in this frame, and how far it has come since the last one
const NOW = [ 760, 590 ], MOVE = [ 370, - 100 ], WAS = [ NOW[ 0 ] + MOVE[ 0 ], NOW[ 1 ] + MOVE[ 1 ] ];

// a point of its front in this frame, and the same point a frame ago
const S = [ NOW[ 0 ] - LENGTH / 2, NOW[ 1 ] + 10 ], S0 = [ S[ 0 ] + MOVE[ 0 ], S[ 1 ] + MOVE[ 1 ] ];

// a ray that passes the car in this frame and was stopped by it in the last: where it met the car, and where it meets the wall
const SLOPE = ( WAS[ 1 ] - 35 - CAM[ 1 ] ) / ( WAS[ 0 ] - LENGTH / 2 - CAM[ 0 ] );
const along = ( x ) => [ x, CAM[ 1 ] + ( x - CAM[ 0 ] ) * SLOPE ];
const Q = along( WAS[ 0 ] - LENGTH / 2 ), BEHIND = along( WALL );

const car = ( [ cx, cy ], { id, stroke, dash, fill = C.panel } ) => group( id, [
	rect( cx - LENGTH / 2, cy - WIDTH / 2, LENGTH, WIDTH, { fill, stroke, sw: 5, rx: 26, dash, cls: 'body' } ),
	rect( cx - LENGTH / 2 + 62, cy - WIDTH / 2 + 16, 104, WIDTH - 32, { stroke, sw: 3, rx: 12, dash, cls: 'body' } ),
	[ - 1, 1 ].map( ( side ) => [ - 72, 62 ].map( ( along ) => rect( cx + along - 20, cy + side * ( WIDTH / 2 + 7 ) - 6, 40, 12, { fill: stroke, rx: 4, cls: 'wheel', opacity: dash ? 0.5 : 1 } ) ) ),
] );

// the car as the screen shows it, from the front
const FRONT = { background: DARK, shapes: [ { points: [[ 4.3, 0.8 ], [ 9.7, 0.8 ], [ 11.1, 3.1 ], [ 12.7, 3.5 ], [ 13.1, 6.1 ], [ 0.9, 6.1 ], [ 1.3, 3.5 ], [ 2.9, 3.1 ]], color: INK } ] };

export default function ( d ) {

	const { tl } = d;

	// the ray passes over the car of this frame
	if ( along( NOW[ 0 ] - LENGTH / 2 )[ 1 ] > NOW[ 1 ] - WIDTH / 2 - 10 || Q[ 1 ] < WAS[ 1 ] - WIDTH / 2 ) throw new Error( 'depth-2: the ray beside the car.' );

	d.add( head( 'head', 'A subtle trap' ), head( 'fix', 'The fix: velocity in depth', { fill: C.good } ) );

	// the view from above

	d.add( group( 'stage', [
		line( ...CAM, WALL, CAM[ 1 ] - 280, { stroke: C.edge, sw: 2 } ), line( ...CAM, WALL, CAM[ 1 ] + 230, { stroke: C.edge, sw: 2 } ),
		line( WALL, 282, WALL, 808, { stroke: C.dim, sw: 8 } ),
		text( WALL + 20, 580, 'wall', { size: 26, fill: C.dim } ),
		rect( CAM[ 0 ] - 86, CAM[ 1 ] - 30, 52, 60, { fill: C.panel, stroke: C.ink, sw: 4, rx: 8 } ),
		polygon( [[ CAM[ 0 ], CAM[ 1 ] ], [ CAM[ 0 ] - 34, CAM[ 1 ] - 24 ], [ CAM[ 0 ] - 34, CAM[ 1 ] + 24 ]], { fill: C.panel, stroke: C.ink, 'stroke-width': 4, 'stroke-linejoin': 'round' } ),
		text( CAM[ 0 ] - 60, CAM[ 1 ] + 70, 'camera', { size: 26, fill: C.dim, anchor: 'middle' } ),
		arrow( CAM[ 0 ], AXIS, WALL, AXIS, { stroke: C.dim, sw: 3 } ),
		text( CAM[ 0 ], AXIS + 36, 'depth', { size: 26, fill: C.dim } ),
	] ) );

	d.add( group( 'was', [
		car( WAS, { stroke: C.bounce, dash: '12 10', fill: 'none' } ),
		text( WAS[ 0 ] + LENGTH / 2 + 20, WAS[ 1 ] + 10, 'last frame', { size: 30, weight: 700, fill: C.bounce } ),
	] ) );

	// the ray beside the car: it reaches the wall now, and was stopped by the car a frame ago
	d.add( group( 'beside', [
		line( ...CAM, ...BEHIND, { stroke: C.dim, sw: 3 } ),
		circle( ...Q, 11, { fill: C.bounce, stroke: C.ground, sw: 3 } ), circle( ...BEHIND, 11, { fill: C.sun, stroke: C.ground, sw: 3 } ),
	] ) );
	d.add( group( 'beside-no', [
		line( Q[ 0 ] + 16, Q[ 1 ] - 16, BEHIND[ 0 ] - 16, BEHIND[ 1 ] - 16, { stroke: C.warn, sw: 5, dash: '4 12' } ),
		text( 1500, Q[ 1 ] + 4, '≠  still rejected', { size: 36, weight: 900, anchor: 'middle', fill: C.warn } ),
	] ) );

	d.add( car( NOW, { id: 'car', stroke: C.sun } ) );
	d.add( text( NOW[ 0 ], NOW[ 1 ] + WIDTH / 2 + 44, 'this frame', { id: 'is', size: 30, weight: 700, fill: C.sun, anchor: 'middle' } ) );

	// the depth of one point of the car, now and as the last frame stored it
	d.add( group( 'depths', [
		line( ...CAM, ...S, { stroke: C.sun, sw: 3 } ),
		line( S[ 0 ], S[ 1 ], S[ 0 ], AXIS, { stroke: C.sun, sw: 3, dash: '4 10' } ), line( S0[ 0 ], S0[ 1 ], S0[ 0 ], AXIS, { stroke: C.bounce, sw: 3, dash: '4 10' } ),
		circle( ...S, 11, { fill: C.sun, stroke: C.ground, sw: 3 } ), circle( ...S0, 11, { fill: C.bounce, stroke: C.ground, sw: 3 } ),
		circle( S[ 0 ], AXIS, 9, { fill: C.sun } ), circle( S0[ 0 ], AXIS, 9, { fill: C.bounce } ),
		text( S[ 0 ], AXIS + 36, 'now', { size: 26, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( S0[ 0 ], AXIS + 36, 'stored', { id: 'stored', size: 26, weight: 700, anchor: 'middle', fill: C.bounce } ),
	] ) );

	const mx = ( S[ 0 ] + S0[ 0 ] ) / 2, by = AXIS - 26;

	d.add( group( 'naive', [
		path( `M ${ S[ 0 ] + 8 } ${ by - 14 } L ${ S[ 0 ] + 8 } ${ by } L ${ S0[ 0 ] - 8 } ${ by } L ${ S0[ 0 ] - 8 } ${ by - 14 }`, { stroke: C.warn, sw: 4 } ),
		text( mx, by - 22, '≠', { size: 52, weight: 700, mono: true, anchor: 'middle', fill: C.warn } ),
	] ) );
	d.add( text( mx + 34, by - 26, 'reject', { id: 'reject', size: 40, weight: 900, fill: C.warn } ) );

	// the fix: the motion of the point says where it was
	d.add( group( 'motion', [
		line( S[ 0 ] + 14, S[ 1 ] + MOVE[ 1 ] / MOVE[ 0 ] * 14, S0[ 0 ] - 30, S0[ 1 ] - MOVE[ 1 ] / MOVE[ 0 ] * 30, { stroke: C.ground, sw: 12 } ),
		arrow( S[ 0 ] + 14, S[ 1 ] + MOVE[ 1 ] / MOVE[ 0 ] * 14, S0[ 0 ] - 16, S0[ 1 ] - MOVE[ 1 ] / MOVE[ 0 ] * 16, { stroke: C.good, sw: 6, head: 20 } ),
		text( S0[ 0 ] + 22, S[ 1 ] + 40, 'its own motion', { size: 30, weight: 700, fill: C.good } ),
	] ) );
	d.add( group( 'predicted', [
		circle( ...S0, 20, { fill: 'none', stroke: C.good, sw: 5 } ), circle( S0[ 0 ], AXIS, 17, { fill: 'none', stroke: C.good, sw: 5 } ),
		text( S0[ 0 ], AXIS + 36, [[ 'predicted', C.good ], [ ' = stored', C.bounce ]], { size: 26, weight: 700, anchor: 'middle' } ),
	] ) );
	d.add( text( S0[ 0 ] + 28, by - 14, 'keep', { id: 'keep', size: 40, weight: 900, fill: C.good } ) );

	// what the screen shows of the car: one sample a pixel when its history is thrown away, and many when it is kept

	const v = view( 120, 270, 26 ), w = 14 * 26, h = 7 * 26;
	const screen = ( id, image, stroke, label ) => group( id, [
		v.image( image ), rect( 120, 270, w, h, { stroke, sw: 4 } ),
		text( 120 + w + 28, 270 + h / 2 + 14, label, { size: 40, weight: 900, fill: stroke } ),
	] );

	d.add( screen( 'jagged', render( FRONT, 14, 7 ), C.warn, 'jagged' ), screen( 'smooth', render( FRONT, 14, 7, haltonPoints( 16 ) ), C.good, 'history kept' ) );

	// the timeline

	const drives = d.cue( 'also driving toward us' );

	tl.fromTo( '#car', { x: MOVE[ 0 ], y: MOVE[ 1 ] }, { x: 0, y: 0, duration: 1.1, ease: 'power2.inOut' }, drives );
	tl.show( '#was, #is', drives + 1.1 );

	tl.show( '#depths', d.cue( 'depth really does change' ) );
	tl.show( '#naive', d.cue( 'a naive test' ) );

	const thrown = d.cue( 'throws away' );

	tl.show( '#reject', thrown ).to( '#car .body', { stroke: C.warn, duration: 0.3 }, thrown ).to( '#car .wheel', { fill: C.warn, duration: 0.3 }, thrown );
	tl.show( '#jagged', d.cue( 'The car turns jagged' ) );

	const fix = d.cue( 'The fix is' );

	tl.hide( '#head', fix - 0.3 ).show( '#fix', fix, { x: - 24 } );
	tl.show( '#motion', d.cue( 'predict where' ) );
	tl.show( '#predicted', d.cue( 'from its own motion' ) ).hide( '#stored', d.cue( 'from its own motion' ) );
	tl.show( '#beside', d.cue( 'from its own motion', 0.5 ) );

	const compare = d.cue( 'compare against that' );

	tl.hide( '#naive, #reject, #jagged', compare - 0.3 );
	tl.show( '#keep', compare ).to( '#car .body', { stroke: C.sun, duration: 0.3 }, compare ).to( '#car .wheel', { fill: C.sun, duration: 0.3 }, compare ).show( '#smooth', compare );
	tl.show( '#beside-no', compare + 0.6 );

}
