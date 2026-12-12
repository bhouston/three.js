// The render and the history buffer, the same size. Does the history have to be?

import { C, group, rect, text } from '../shared/draw.js';
import { DARK, INK, average, haltonPoints, render, view } from '../shared/taa2d.js';
import { head } from './_up.js';

const W = 12, H = 8, CELL = 56, TOP = 330, LX = 110, RX = 1120, STEPS = 8;

export default function ( d ) {

	const { tl } = d;
	const scene = { background: DARK, shapes: [ { points: [[ 1.2, 7.3 ], [ 4.4, 0.7 ], [ 11.2, 5.1 ]], color: INK } ] };
	const jitter = haltonPoints( STEPS ), frames = jitter.map( ( offset ) => render( scene, W, H, [ offset ] ) );
	const left = view( LX, TOP, CELL ), right = view( RX, TOP, CELL ), w = W * CELL, h = H * CELL;

	d.add( head( 'Why the same size?' ) );

	// the render: one jittered sample in every pixel, a different one each frame

	d.add( group( 'render', [
		text( LX, TOP - 26, 'render', { size: 40, weight: 700, fill: C.sun } ),
		frames.map( ( image, f ) => group( null, [
			left.image( image ),
			Array.from( { length: W * H }, ( _, i ) => left.dot( i % W + jitter[ f ][ 0 ], Math.floor( i / W ) + jitter[ f ][ 1 ], { r: 4, fill: C.sun, stroke: C.ground, sw: 1 } ) ),
		], { cls: f > 0 ? 'frame' : undefined } ) ),
		left.grid( W, H, { stroke: C.edge } ),
		rect( LX, TOP, w, h, { stroke: C.sun, sw: 3 } ),
		text( LX + w / 2, TOP + h + 48, 'w × h', { size: 34, mono: true, anchor: 'middle', fill: C.sun, cls: 'size' } ),
	] ) );

	// the history: the average of the frames so far

	d.add( group( 'history', [
		text( RX, TOP - 26, 'history buffer', { id: 'history-name', size: 40, weight: 700, fill: C.bounce } ),
		group( 'buffer', [
			frames.map( ( _, f ) => right.image( average( frames.slice( 0, f + 1 ) ), { cls: f > 0 ? 'frame' : undefined } ) ),
			right.grid( W, H, { stroke: C.edge } ),
			rect( RX, TOP, w, h, { stroke: C.bounce, sw: 3 } ),
		] ),
		text( RX + w / 2, TOP + h + 48, 'w × h', { id: 'same', size: 34, mono: true, anchor: 'middle', fill: C.bounce, cls: 'size' } ),
		text( RX + w / 2, TOP + h + 84, '?', { id: 'ask', size: 64, weight: 900, mono: true, anchor: 'middle', fill: C.bounce } ),
	] ) );

	d.add( text( ( LX + w + RX ) / 2, TOP + h / 2 - 20, 'many samples', { id: 'many', size: 30, weight: 700, anchor: 'middle' } ), text( ( LX + w + RX ) / 2, TOP + h / 2 + 22, 'over time', { id: 'time', size: 30, anchor: 'middle', fill: C.dim } ) );
	d.add( text( ( LX + w + RX ) / 2, TOP + h + 52, '=', { id: 'equal', size: 52, weight: 900, mono: true, anchor: 'middle' } ) );

	// the timeline

	const gather = d.cue( 'gathers many samples' ), why = d.cue( 'why does the history buffer' ), size = d.cue( 'the same size' );

	tl.show( '#many, #time', gather );
	tl.show( '#render .frame', gather, { duration: 0.1, stagger: ( why - gather ) / STEPS } ).show( '#history .frame', gather + 0.1, { duration: 0.2, stagger: ( why - gather ) / STEPS } );

	tl.show( '#head', why, { x: - 24 } ).pulse( '#history-name', why, { amount: 1.08 } );
	tl.show( '.size, #equal', size, { y: 12 } ).hide( '#many, #time', size );

	// the size of the history comes loose
	const loose = Math.min( size + 1, d.duration - 1.6 );

	tl.hide( '#same, #equal', loose ).show( '#ask', loose + 0.2, { scale: 0.4 } );
	tl.to( '#buffer', { keyframes: [ { scale: 1.07 }, { scale: 0.9 }, { scale: 1.05 } ], transformOrigin: '50% 50%', duration: 1.5, ease: 'power1.inOut' }, loose );

}
