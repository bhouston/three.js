// The geometry check: the depth of this frame against the depth the last frame stored where the history is fetched.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';
import { css, view } from '../shared/taa2d.js';
import { H, NOW, STEP, head, marks, outlineAt, pixels, run } from './_ghost.js';

const COLS = 14, CELL = 52, TOP = 304, LEFT = 120, RIGHT = 1072;
const GREY = { near: [ 0.86, 0.86, 0.84 ], far: [ 0.27, 0.29, 0.32 ] };

// `COLS` columns of a mask of depths from column `c0`, as greys
const greys = ( depth, c0 ) => depth.map( ( row ) => row.slice( c0, c0 + COLS ).map( ( near ) => near ? GREY.near : GREY.far ) );
const crop = ( list, c0 ) => list.filter( ( [ i ] ) => i >= c0 && i < c0 + COLS ).map( ( [ i, j ] ) => [ i - c0, j ] );

export default function ( d ) {

	const { tl } = d;
	const a = view( LEFT, TOP, CELL ), b = view( RIGHT, TOP, CELL ), w = COLS * CELL, h = H * CELL;
	const square = ( v, [ i, j ], stroke ) => rect( v.X( i ) + 3, v.Y( j ) + 3, CELL - 6, CELL - 6, { stroke, sw: 6 } );

	d.add( head( 'head', '1 · Geometry check' ) );

	d.add( group( 'legend', [
		rect( 1500, 196, 40, 40, { fill: css( GREY.near ), stroke: C.edge, sw: 2 } ), text( 1554, 227, 'near', { size: 26, fill: C.dim } ),
		rect( 1670, 196, 40, 40, { fill: css( GREY.far ), stroke: C.edge, sw: 2 } ), text( 1724, 227, 'far', { size: 26, fill: C.dim } ),
	] ) );

	d.add( text( LEFT, TOP - 18, 'depth, this frame', { id: 'name-a', size: 30, weight: 700, fill: C.sun } ) );
	d.add( text( RIGHT, TOP - 18, 'depth, last frame', { id: 'name-b', size: 30, weight: 700, fill: C.bounce } ) );

	// one pair of depth buffers: the walk, and the figure coming in from the edge of the screen
	const pair = ( id, now, before, c0 ) => [
		group( `${ id }-a`, [ a.image( greys( now.depth, c0 ) ), a.grid( COLS, H, { stroke: C.edge } ), rect( LEFT, TOP, w, h, { stroke: C.sun, sw: 3 } ) ] ),
		group( `${ id }-b`, [ b.image( greys( before.depth, c0 ) ), b.grid( COLS, H, { stroke: C.edge } ), rect( RIGHT, TOP, w, h, { stroke: C.bounce, sw: 3 } ) ] ),
	];

	// a pixel of this frame, where its history is, and what the two depths say
	const readout = ( id, cx, now, before, same ) => group( id, [
		rect( cx - 200, 806, 60, 60, { fill: css( now ? GREY.near : GREY.far ), stroke: C.sun, sw: 4 } ),
		text( cx - 106, 852, same ? '=' : '≠', { size: 52, weight: 700, mono: true, anchor: 'middle', fill: same ? C.good : C.warn } ),
		rect( cx - 72, 806, 60, 60, { fill: css( before ? GREY.near : GREY.far ), stroke: C.bounce, sw: 4 } ),
		text( cx + 20, 852, same ? 'keep' : 'reject', { size: 44, weight: 900, fill: same ? C.good : C.warn } ),
	] );

	// the walk: a pixel of the figure reads its history where the figure was, a pixel of the uncovered wall where it is

	const C0 = 3, walk = run( { frames: NOW } ), now = walk[ NOW ], strip = crop( pixels( now.stale ), C0 );
	const kept = [ 13 - C0, 4 ], lost = [ 9 - C0, 6 ], from = [ kept[ 0 ] - STEP, kept[ 1 ] ];
	const mid = ( v, [ i, j ] ) => [ v.X( i + 0.5 ), v.Y( j + 0.5 ) ];

	d.add( group( 'walk', [
		pair( 'walk', now, walk[ NOW - 1 ], C0 ),
		group( 'kept', [
			square( a, kept, C.good ), square( b, from, C.good ),
			arrow( ...mid( b, kept ), mid( b, from )[ 0 ] + 30, mid( b, from )[ 1 ], { stroke: C.good, sw: 5, head: 16 } ),
			circle( ...mid( b, kept ), 8, { fill: C.good } ),
		] ),
		group( 'lost', [ square( a, lost, C.warn ), square( b, lost, C.warn ) ] ),
		readout( 'same', LEFT + w / 2 + 40, true, true, true ),
		readout( 'differ', RIGHT + w / 2 + 40, false, true, false ),
		marks( a, strip, { id: 'strip' } ),
		text( a.X( strip[ 0 ][ 0 ] ) - 18, a.Y( 1 ) + 40, 'start fresh', { id: 'fresh', size: 30, weight: 700, anchor: 'end', fill: C.warn } ),
	] ) );

	// the edge: the figure was half off the screen a frame ago, so part of it has no history at all

	const edge = run( { frames: 1, from: - 1.5 } ), off = crop( pixels( edge[ 1 ].off ), 0 );
	const lone = [ 1, 5 ], [ ox, oy ] = mid( b, [ lone[ 0 ] - STEP, lone[ 1 ] ] );

	d.add( group( 'edge', [
		pair( 'edge', edge[ 1 ], edge[ 0 ], 0 ),
		b.shapes( outlineAt( - 1.5 ), { stroke: C.bounce, 'stroke-dasharray': '8 8' } ),
		marks( a, off ),
		square( a, lone, C.ink ),
		line( RIGHT, TOP - 4, RIGHT, TOP + h + 4, { stroke: C.bounce, sw: 6 } ),
		arrow( ...mid( b, lone ), ox + 12, oy, { stroke: C.warn, sw: 5, head: 16 } ),
		circle( ...mid( b, lone ), 8, { fill: C.warn } ),
		circle( ox, oy, 12, { fill: C.ground, stroke: C.warn, sw: 5 } ),
		text( RIGHT - 76, TOP + h + 40, 'off screen', { size: 30, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( LEFT + w / 2, 852, 'no history → start fresh', { size: 44, weight: 900, anchor: 'middle', fill: C.warn } ),
	] ) );

	// the timeline

	tl.show( '#name-b, #walk-b', d.cue( 'the last frame\'s depth buffer' ) );
	tl.show( '#kept', d.cue( 'After reprojecting' ) );
	tl.show( '#same', d.cue( 'the depth that was there' ) );
	tl.show( '#lost', d.cue( 'If they disagree' ) ).show( '#differ', d.cue( 'If they disagree', 0.4 ) );
	tl.show( '#strip', d.cue( 'throw the history away' ), { stagger: 0.02 } ).show( '#fresh', d.cue( 'start fresh' ) );

	const edges = d.cue( 'The same goes' );

	tl.hide( '#walk', edges - 0.3 ).show( '#edge', edges );

}
