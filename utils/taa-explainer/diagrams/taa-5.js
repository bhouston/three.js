// The history buffer: one running result, into which a share α of each new frame is blended, so older frames fade.

import { C, SAFE, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';
import { blend } from '../shared/taa2d.js';
import { H, W, frames, pile, steps } from './_taa.js';

// The share of the new frame in the pictures and the bars. It is drawn, never written: on screen it is α.
const ALPHA = 0.25;
const WARM = 6, LOOPS = 14, BARS = 10;

export default function ( d ) {

	const { tl } = d;

	// the history after each frame, from one that has already run for a while

	const frame = ( k ) => frames[ k % frames.length ], history = [ frame( 0 ) ];

	for ( let k = 1; k <= WARM + LOOPS; k ++ ) history.push( blend( history[ k - 1 ], frame( k ), ALPHA ) );

	const current = Array.from( { length: LOOPS }, ( _, n ) => frame( WARM + n + 1 ) );
	const before = history.slice( WARM, WARM + LOOPS ), after = history.slice( WARM + 1, WARM + LOOPS + 1 );

	// sixteen stored frames, which is what it is not

	d.add( group( 'stored', [
		pile( 675, 300, 30, 'pile' ),
		text( SAFE.cx, 300 + H * 30 + 210, '16 stored frames', { size: 30, anchor: 'middle', fill: C.dim } ),
		group( 'no', [ line( 645, 290, 1275, 740, { stroke: C.warn, sw: 10 } ), line( 1275, 290, 645, 740, { stroke: C.warn, sw: 10 } ) ] ),
	] ) );

	// current frame and history go into the blend, and what comes out is the history of the next frame

	const cell = 22, w = W * cell, h = H * cell, x0 = 130, yc = 250, yh = 572, bx = 600, by = 510, x1 = 770, y1 = by - h / 2, low = 836;

	d.add( group( 'history', [ text( x0, yh - 16, 'history', { size: 30, weight: 700, fill: C.bounce } ), steps( x0, yh, cell, before, 'old', { stroke: C.bounce, sw: 4 } ) ] ) );
	d.add( group( 'current', [ text( x0, yc - 16, 'current frame', { size: 30, weight: 700, fill: C.sun } ), steps( x0, yc, cell, current, 'cur', { stroke: C.sun, sw: 4 } ) ] ) );

	d.add( group( 'blend', [
		arrow( x0 + w + 16, yc + h / 2, bx - 50, by - 44, { stroke: C.sun, sw: 4 } ),
		arrow( x0 + w + 16, yh + h / 2, bx - 50, by + 44, { stroke: C.bounce, sw: 4 } ),
		text( x0 + w + 110, yc + h / 2 + 20, 'α', { size: 44, weight: 700, mono: true, fill: C.sun } ),
		text( x0 + w + 110, yh + h / 2 + 4, '1 − α', { size: 44, weight: 700, mono: true, fill: C.bounce } ),
		circle( bx, by, 62, { fill: C.panel, stroke: C.ink, sw: 3 } ),
		text( bx, by + 10, 'blend', { size: 30, weight: 700, anchor: 'middle' } ),
		arrow( bx + 62, by, x1 - 16, by, { sw: 4 } ),
	] ) );

	d.add( group( 'next', [
		text( x1, y1 - 16, 'new history', { size: 30, weight: 700, fill: C.bounce } ),
		steps( x1, y1, cell, after, 'new', { stroke: C.bounce, sw: 4 } ),
		path( `M ${ x1 + w / 2 } ${ y1 + h + 14 } L ${ x1 + w / 2 } ${ low } L ${ x0 + w / 2 } ${ low }`, { id: 'loop', stroke: C.bounce, sw: 4 } ),
		arrow( x0 + w / 2, low, x0 + w / 2, yh + h + 12, { stroke: C.bounce, sw: 4 } ),
		text( ( x0 + x1 + w ) / 2, low + 40, 'next frame', { size: 26, anchor: 'middle', fill: C.dim } ),
	] ) );

	// how much each frame still counts in the history: each one before it by a factor of 1 − α less

	const left = 1150, base = 600, tall = 300, pitch = ( SAFE.right - left ) / BARS, bw = pitch - 16;

	d.add( group( 'weights', [
		text( left, 234, 'weight in the history · α = 0.25', { size: 30, weight: 700 } ),
		line( left - 10, base, SAFE.right, base, { stroke: C.dim, sw: 3 } ),
		Array.from( { length: BARS }, ( _, k ) => rect( left + k * pitch, base - tall * ( 1 - ALPHA ) ** k, bw, tall * ( 1 - ALPHA ) ** k, { fill: k === 0 ? C.sun : C.bounce, rx: 4, cls: 'bar' } ) ),
		text( left + bw / 2, base - tall - 16, 'α', { size: 40, weight: 700, anchor: 'middle', mono: true, fill: C.sun } ),
		text( left + 2.2 * pitch, base - tall + 30, '× (1 − α) each frame', { id: 'decay', size: 30, mono: true, fill: C.bounce } ),
		text( left, base + 40, 'this frame', { size: 26, fill: C.sun } ),
		text( SAFE.right, base + 40, 'older frames', { size: 26, anchor: 'end', fill: C.dim } ),
		arrow( left + 150, base + 31, SAFE.right - 180, base + 31, { stroke: C.faint, sw: 2 } ),
	] ) );

	d.add(
		text( left, 760, '1 colour history', { id: 'one', size: 48, weight: 900, fill: C.bounce } ),
		text( left, 822, 'the effect of many samples', { id: 'many', size: 34, weight: 700 } ),
	);

	// the timeline

	tl.show( '#no', d.cue( 'sixteen frames' ), { scale: 0.6, duration: 0.3 } );

	const keep = d.cue( 'We keep one' );

	tl.hide( '#stored', keep - 0.3 );
	tl.show( '#history', keep, { y: 16 } );
	tl.show( '#current', d.cue( 'Each frame' ), { y: - 16 } );
	tl.show( '#blend', d.cue( 'we blend' ) );
	tl.show( '#next', d.cue( 'we blend', 0.5 ) );
	tl.show( '#weights', d.cue( 'older frames' ) ).show( '#weights .bar', d.cue( 'older frames', 0.2 ), { stagger: 0.1, y: 20, duration: 0.3 } );
	tl.show( '#one', d.cue( 'One extra' ), { x: - 24 } );
	tl.show( '#many', d.cue( 'the effect of many' ), { x: - 24 } );

	// each turn of the loop: a new current frame, the blend of it, and that as the history of the next turn
	const first = d.cue( 'we blend', 1.2 ), turn = ( d.duration - 0.3 - first ) / ( LOOPS - 1 );

	for ( let n = 1; n < LOOPS; n ++ ) {

		const t = first + ( n - 1 ) * turn;

		tl.show( `#cur-${ n }, #old-${ n }`, t, { duration: 0.15 } ).show( `#new-${ n }`, t + turn * 0.4, { duration: 0.15 } );

	}

}
