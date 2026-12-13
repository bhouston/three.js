// At rest the weight of the new frame falls to 1 / n: a running average, which after 64 frames is 64× supersampling.

import { C, group, line, rect, text } from '../shared/draw.js';
import { view } from '../shared/taa2d.js';
import { FRAMES, GRID, STILL, accumulated, chip, decay, equal, error, fixed, head, jitter, reweigh, weights } from './_up.js';

export default function ( d ) {

	const { tl } = d;
	const v = view( 96, 290, 56 ), chart = weights( 660, 330, 1164, 210 );

	d.add( head( 'Trust the history more' ) );
	d.add( chip( 1824, 176, 'motion ≈ 0', { id: 'rest', color: C.good, anchor: 'end' } ), chip( 1824, 176, 'camera moves', { id: 'moves', color: C.warn, anchor: 'end' } ) );

	// the running average after every frame, over the history the fixed blend left, and the samples of one pixel on the edge

	const [ pi, pj ] = [ 5, 3 ];

	d.add( group( 'scene', [
		v.image( fixed( 300 ) ),
		accumulated.map( ( image ) => v.image( image, { cls: 'state' } ) ),
		v.grid( GRID, GRID, { stroke: C.edge } ),
		v.shapes( STILL, { sw: 2.5 } ),
		rect( v.X( pi ), v.Y( pj ), v.cell, v.cell, { id: 'pixel', stroke: C.sun, sw: 3 } ),
		jitter.map( ( [ x, y ] ) => v.dot( pi + x, pj + y, { r: 2.5, fill: C.sun, cls: 'tap' } ) ),
	] ) );

	d.add( group( 'held', [
		text( 196, 800, '1', { id: 'n', size: 44, weight: 900, mono: true, anchor: 'end', fill: C.sun } ),
		text( 212, 798, 'still frames', { size: 30, fill: C.dim } ),
	] ) );

	// the weights, and what they become

	d.add( chart.svg );
	d.add( text( 1824, 300, [ 'weight = ', [ '1 / n', C.sun ]], { id: 'rule', size: 40, weight: 700, mono: true, anchor: 'end' } ) );
	d.add( text( 1242, 440, 'an exact running average', { id: 'name', size: 40, weight: 700, anchor: 'middle', fill: C.bounce } ) );

	// the error of the image after every frame, to scale

	const top = 656, h = 104, bottom = top + h, worst = error( accumulated[ 0 ] );

	d.add( group( 'error', [
		text( 660, top - 26, 'error', { size: 30, fill: C.warn } ),
		accumulated.map( ( image, n ) => rect( chart.x( n ) + 2, bottom - error( image ) / worst * h, chart.slot - 4, error( image ) / worst * h, { fill: C.warn, cls: 'eb' } ) ),
		line( 660, bottom + 2, 1824, bottom + 2, { stroke: C.faint, sw: 3 } ),
		text( 660, bottom + 38, '1 frame', { size: 26, fill: C.dim } ),
		text( 1824, bottom + 38, '64 frames', { size: 26, fill: C.dim, anchor: 'end' } ),
	] ) );

	d.add( text( 96, 876, [ '64 frames = ', [ '64× supersampling', C.good ]], { id: 'super', size: 40, weight: 900 } ) );
	d.add( chip( 1824, 832, 'Unreal TSR · Blender EEVEE', { id: 'cite', color: C.dim, anchor: 'end', size: 26, h: 52 } ) );
	d.add( chip( 1824, 832, 'accumulation buffer, 1990', { id: 'callback', color: C.dim, anchor: 'end', size: 26, h: 52 } ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#rest', d.cue( 'When motion is near zero' ), { x: 24 } );

	// less of each new frame, and in the limit the same share of every frame
	reweigh( tl, chart, ( k ) => decay( k, 0.04 ), d.cue( 'they blend in less' ), { duration: 1.2 } );
	reweigh( tl, chart, equal, d.cue( 'Taken to the limit' ), { duration: 1.2 } );
	tl.show( '#rule', d.cue( 'one over the number' ), { x: 24 } );
	tl.show( '#name', d.cue( 'exact running average' ), { y: 12 } );

	// the count to 64: a frame, a sample, an image and its error at every step
	const start = d.cue( 'After sixty four' ), step = ( d.cue( 'true sixty four' ) - 0.4 - start ) / ( FRAMES - 1 );

	tl.show( '#held, #pixel, #error', start );
	tl.count( '#n', start, 1, FRAMES, { duration: step * ( FRAMES - 1 ), ease: 'none' } );
	tl.show( '#scene .state', start, { duration: 0.05, stagger: step } );
	tl.show( '#scene .tap', start, { duration: 0.1, stagger: step } );
	tl.show( '#error .eb', start, { duration: 0.1, stagger: step } );

	tl.show( '#super', d.cue( 'true sixty four' ), { x: - 24 } );
	tl.show( '#cite', d.cue( 'Temporal Super Resolution' ), { y: - 12 } ).hide( '#cite', d.cue( 'accumulation buffer from 1990' ) - 0.3 );
	tl.show( '#callback', d.cue( 'accumulation buffer from 1990' ), { y: - 12 } );

	// the camera moves: back to the fixed blend
	const moves = d.cue( 'The moment the camera moves' ), snap = d.cue( 'it snaps back' );

	tl.hide( '#rest', moves - 0.2 ).show( '#moves', moves, { scale: 0.6 } );
	tl.hide( '#rule, #name, #pixel, #scene .tap', snap - 0.2 );
	reweigh( tl, chart, decay, snap, { duration: 0.35 } );
	tl.count( '#n', snap, FRAMES, 1, { duration: 0.35, ease: 'none' } );
	tl.to( '#super, #callback, #error', { opacity: 0.3, duration: 0.3 }, snap );

}
