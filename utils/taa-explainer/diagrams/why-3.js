// What does not fit the model: glass and particles either tell TAA to trust the history less, or are drawn after it.

import { C, SAFE, arrow, group, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, w = 440, h = 180, top = 330, low = 620, mid = SAFE.x + w + 110, out = SAFE.right - 400;

	const box = ( id, x, y, name, note, accent ) => group( id, [
		panel( x, y, w, h, { accent } ),
		text( x + 40, y + 82, name, { size: 44, weight: 900, fill: accent } ),
		text( x + 40, y + 134, note, { size: 28, fill: C.dim } ),
	] );

	d.add( text( SAFE.x, 230, 'What does not fit the model', { id: 'head', size: 52, weight: 900 } ) );

	d.add( box( 'layer', SAFE.x, low, 'Glass · particles', 'no single motion vector', C.warn ) );
	d.add( box( 'opaque', SAFE.x, top, 'Opaque scene', 'one surface in each pixel', C.good ) );
	d.add( group( 'taa', [ arrow( SAFE.x + w + 16, top + h / 2, mid - 16, top + h / 2, { sw: 5, head: 18 } ), box( undefined, mid, top, 'TAA', 'jitter · motion vectors · history', C.good ) ] ) );
	d.add( group( 'frame', [
		panel( out, top, 400, low + h - top ),
		text( out + 200, top + 120, 'The frame', { size: 44, weight: 900, anchor: 'middle' } ),
		arrow( mid + w + 16, top + h / 2, out - 16, top + h / 2, { sw: 5, head: 18 } ),
	] ) );

	// one way: a mask tells TAA to trust the history less where they are
	d.add( group( 'mask', [
		arrow( SAFE.x + w + 16, low + 40, mid + 90, top + h + 16, { sw: 5, head: 18, stroke: C.sun } ),
		text( mid + 130, top + h + 70, 'a mask: trust the history less here', { size: 30, weight: 700, fill: C.sun } ),
		text( mid + 130, top + h + 110, 'FSR 2 reactive mask · Unreal Responsive AA', { size: 26, fill: C.dim } ),
	] ) );

	// the other: drawn after TAA, over the finished frame
	d.add( group( 'after', [
		arrow( SAFE.x + w + 16, low + h - 50, out - 16, low + h - 50, { sw: 5, head: 18, stroke: C.bounce } ),
		text( mid + 130, low + h - 76, 'or drawn after TAA, on top', { size: 30, weight: 700, fill: C.bounce } ),
		text( mid + 130, low + h + 2, 'Unity HDRP after post-process pass', { size: 26, fill: C.dim } ),
	] ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#layer', d.cue( 'A pane of glass' ), { y: 16 } );
	tl.pulse( '#layer', d.cue( 'only one motion vector' ), { amount: 1.04 } );
	tl.show( '#opaque', d.cue( 'Engines handle' ), { y: 16 } ).show( '#taa, #frame', d.cue( 'Engines handle', 0.4 ), { x: - 16 } );
	tl.show( '#mask', d.cue( 'trust the history less' ), { x: - 16 } );
	tl.show( '#after', d.cue( 'draw them after TAA' ), { x: - 16 } );

}
