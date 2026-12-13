// A long exposure: the average gets cleaner while nothing moves, and smears as soon as something does.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { blend, moved, render, view } from '../shared/taa2d.js';
import { H, JITTER, W, accum, scene, steps } from './_taa.js';

// The share of each new frame once the shape moves, and how far it moves, in pixels. Drawn, never written.
const ALPHA = 0.15, TRAVEL = 2, MOVES = 8;

export default function ( d ) {

	const { tl } = d, count = accum.length;

	// the exposure that keeps blending while the shape moves on: no reprojection, so it trails behind

	const smear = [ accum[ count - 1 ] ];

	for ( let k = 1; k <= MOVES; k ++ ) smear.push( blend( smear[ k - 1 ], render( moved( scene, TRAVEL * k / MOVES, 0 ), W, H, [ JITTER[ k % count ] ] ), ALPHA ) );

	const cell = 60, w = W * cell, h = H * cell, ix = SAFE.right - w - 60, iy = 215, v = view( ix, iy, cell );

	d.add( steps( ix, iy, cell, [ ...accum, ...smear.slice( 1 ) ], 'img', { stroke: C.bounce, sw: 3 } ) );
	d.add( v.shapes( scene, { id: 'shape', sw: 4 } ) );
	d.add( text( ix + w / 2, iy + h + 44, 'the exposure so far', { id: 'img-note', size: 26, anchor: 'middle', fill: C.dim } ) );

	// the frames gathered, as a bar that fills

	const bx = SAFE.x, by = 400, bw = 600 / count;

	d.add( text( SAFE.x, 230, 'A long exposure', { id: 'head', size: 52, weight: 900 } ) );
	d.add( group( 'bar', [
		text( bx, by - 20, 'frames gathered', { size: 30, fill: C.dim } ),
		accum.map( ( _, k ) => rect( bx + k * bw, by, bw - 6, 64, { stroke: C.faint, sw: 2, rx: 4 } ) ),
		accum.map( ( _, k ) => rect( bx + k * bw, by, bw - 6, 64, { id: `got-${ k }`, fill: C.sun, rx: 4 } ) ),
	] ) );
	d.add( text( bx, by + 130, 'still camera, still scene', { id: 'clean', size: 34, weight: 700, fill: C.good } ) );
	d.add( group( 'moves', [
		text( bx, 690, 'the camera moves', { size: 52, weight: 900, fill: C.warn } ),
		text( bx, 744, 'and the exposure smears', { size: 34, weight: 700, fill: C.warn } ),
	] ) );

	// the timeline: sixteen frames while it is still, then the motion in what is left of the segment

	const from = d.cue( 'a long exposure gathers' ), to = d.cue( 'Now watch', - 0.4 );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#bar', d.cue( 'As long as' ) );
	tl.show( '#shape', d.cue( 'the camera moves', - 0.3 ), { duration: 0.2 } );

	for ( let k = 1; k < count; k ++ ) {

		const t = from + ( to - from ) * ( k - 1 ) / ( count - 2 );

		tl.show( `#img-${ k }`, t, { duration: 0.2 } ).show( `#got-${ k }`, t, { duration: 0.2 } );

	}

	tl.show( '#clean', d.cue( 'gets cleaner' ), { x: - 24 } );

	const go = d.cue( 'the camera moves' ), step = Math.min( 0.14, ( d.duration - 0.25 - go ) / MOVES );

	tl.show( '#moves', go, { x: - 24, duration: 0.3 } );
	tl.to( '#clean, #bar', { opacity: 0.25, duration: 0.3 }, go );
	tl.to( '#shape', { x: TRAVEL * cell, duration: MOVES * step, ease: 'none' }, go );

	for ( let k = 1; k <= MOVES; k ++ ) tl.show( `#img-${ count - 1 + k }`, go + k * step, { duration: 0.08 } );

}
