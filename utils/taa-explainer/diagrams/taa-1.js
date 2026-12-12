// The accumulation buffer again: sixteen jittered renders for one image is too slow, but a game renders all the time.

import { C, SAFE, arrow, group, line, rect, text } from '../shared/draw.js';
import { H, PILE, W, accum, picture, pile, plain } from './_taa.js';

export default function ( d ) {

	const { tl } = d;

	// sixteen renders, averaged into one image

	const cell = 34, w = W * cell, h = H * cell, deep = 15 * PILE.dx, x0 = 265, y0 = 290;
	const x1 = x0 + w + deep + 370, mid = y0 + ( h + 15 * PILE.dy ) / 2;

	d.add( group( 'acc', [
		text( SAFE.x, 230, 'The accumulation buffer', { id: 'head', size: 52, weight: 900 } ),
		pile( x0, y0, cell, 'pile' ),
		text( x0 + ( w + deep ) / 2, 818, '16 jittered renders', { id: 'pile-note', size: 30, anchor: 'middle', fill: C.dim } ),
		group( 'mean', [
			arrow( x0 + w + deep + 50, mid, x1 - 50, mid, { sw: 4, head: 18 } ),
			text( ( x0 + w + deep + x1 ) / 2, mid - 24, 'average', { size: 30, weight: 700, anchor: 'middle' } ),
			picture( x1, mid - h / 2, cell, accum[ 15 ], { stroke: C.bounce, sw: 3 } ),
			text( x1 + w / 2, 818, '1 smooth image', { size: 30, anchor: 'middle', fill: C.dim } ),
		] ),
		text( ( x0 + w + deep + x1 ) / 2, mid + 62, 'too slow', { id: 'slow', size: 40, weight: 900, anchor: 'middle', fill: C.warn } ),
	] ) );

	// the frames of a game, one after the other

	const small = 21.5, fw = W * small, fh = H * small, count = 6, pitch = ( SAFE.w - fw ) / ( count - 1 ), top = 400;

	d.add( group( 'game', [
		text( SAFE.x, 230, '60 frames a second', { id: 'sixty', size: 52, weight: 900 } ),
		group( 'row', Array.from( { length: count }, ( _, i ) => group( null, [
			picture( SAFE.x + i * pitch, top, small, plain ),
			text( SAFE.x + i * pitch + fw / 2, top + fh + 44, `frame ${ i + 1 }`, { size: 26, anchor: 'middle', fill: C.dim, mono: true } ),
		], { cls: 'frame' } ) ) ),
		rect( SAFE.x, top, fw, fh, { id: 'now', stroke: C.sun, sw: 5 } ),
		group( 'axis', [
			arrow( SAFE.x, top + fh + 110, SAFE.right, top + fh + 110, { stroke: C.dim, sw: 3 } ),
			Array.from( { length: count }, ( _, i ) => line( SAFE.x + i * pitch + fw / 2, top + fh + 98, SAFE.x + i * pitch + fw / 2, top + fh + 122, { stroke: C.dim, sw: 3 } ) ),
			text( SAFE.right, top + fh + 160, 'time', { size: 26, anchor: 'end', fill: C.dim } ),
		] ),
	] ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#pile .card', d.cue( 'render the scene sixteen times' ), { stagger: 0.09, x: - 20, y: - 14, duration: 0.3 } );
	tl.show( '#pile-note', d.cue( 'with tiny nudges' ) );
	tl.show( '#mean', d.cue( 'and average' ), { x: - 24 } );
	tl.show( '#slow', d.cue( 'far too slow' ), { scale: 0.7 } );

	const game = d.cue( 'But a game' );

	tl.hide( '#acc', game - 0.3 );
	tl.show( '#row .frame', game, { stagger: 0.16, x: 30, duration: 0.3 } );
	tl.show( '#axis', game + 0.3 );
	tl.show( '#sixty', d.cue( 'sixty times' ), { x: - 24 } );

	// the frame being rendered moves along the row
	tl.show( '#now', game, { duration: 0.2 } );
	for ( let i = 1; i < count; i ++ ) tl.to( '#now', { x: i * pitch, duration: 0.12, ease: 'power2.out' }, game + i * 0.16 );

}
