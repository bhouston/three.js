// The second way: glass and particles are drawn after TAA, over the finished frame, with no anti-aliasing of their own.

import { C, SAFE, arrow, group, panel, tag, text } from '../shared/draw.js';
import { head } from './_ghost.js';

export default function ( d ) {

	const { tl } = d, w = 440, h = 180, top = 330, low = 620, mid = SAFE.x + w + 110, out = SAFE.right - 400;

	const box = ( id, x, y, name, note, accent ) => group( id, [
		panel( x, y, w, h, { accent } ),
		text( x + 40, y + 82, name, { size: 44, weight: 900, fill: accent } ),
		text( x + 40, y + 134, note, { size: 28, fill: C.dim } ),
	] );

	d.add( head( 'head', 'Or draw them after TAA' ) );
	d.add( box( 'opaque', SAFE.x, top, 'Opaque scene', 'one surface in each pixel', C.good ) );
	d.add( group( 'taa', [ arrow( SAFE.x + w + 16, top + h / 2, mid - 16, top + h / 2, { sw: 5, head: 18 } ), box( undefined, mid, top, 'TAA', 'jitter · motion vectors · history', C.good ) ] ) );
	d.add( group( 'frame', [
		panel( out, top, 400, low + h - top ),
		text( out + 200, top + 120, 'The frame', { size: 44, weight: 900, anchor: 'middle' } ),
		arrow( mid + w + 16, top + h / 2, out - 16, top + h / 2, { sw: 5, head: 18 } ),
	] ) );
	d.add( box( 'layer', SAFE.x, low, 'Glass · particles', 'drawn last, every frame', C.bounce ) );
	d.add( group( 'after', [
		arrow( SAFE.x + w + 16, low + h / 2, out - 16, low + h / 2, { sw: 5, head: 18, stroke: C.bounce } ),
		text( mid + 40, low + h / 2 - 24, 'on top of the finished frame', { size: 30, weight: 700, fill: C.bounce } ),
	] ) );
	d.add( text( mid + 40, low + h / 2 + 56, 'no anti-aliasing: few hard edges to alias', { id: 'none', size: 28, fill: C.dim } ) );
	d.add( tag( SAFE.x, 850, 'Unity HDRP · after post-process pass', { id: 'cite' } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#opaque, #taa, #frame', 0.6, { x: - 16 } );
	tl.show( '#layer', d.cue( 'draw them after TAA' ), { y: 16 } ).show( '#after', d.cue( 'on top of the finished frame' ), { x: - 16 } );
	tl.show( '#cite', d.cue( 'Unity' ), { y: 12 } );
	tl.show( '#none', d.cue( 'no anti-aliasing at all' ) );

}
