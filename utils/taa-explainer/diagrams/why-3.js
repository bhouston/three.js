// What does not fit the model: glass and particles skip the history and are layered on top of the frame.

import { C, SAFE, arrow, group, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, w = 440, h = 180, top = 330, low = 620, mid = SAFE.x + w + 110, out = SAFE.right - 400;

	const box = ( id, x, y, name, note, accent ) => group( id, [
		panel( x, y, w, h, { accent } ),
		text( x + 40, y + 82, name, { size: 44, weight: 900, fill: accent } ),
		text( x + 40, y + 134, note, { size: 28, fill: C.dim } ),
	] );

	d.add( text( SAFE.x, 230, 'What does not fit the model', { id: 'head', size: 52, weight: 900 } ) );

	d.add( box( 'opaque', SAFE.x, top, 'Opaque scene', 'one surface in each pixel', C.good ) );
	d.add( group( 'taa', [ arrow( SAFE.x + w + 16, top + h / 2, mid - 16, top + h / 2, { sw: 5, head: 18 } ), box( undefined, mid, top, 'TAA', 'jitter · motion vectors · history', C.good ) ] ) );

	d.add( box( 'layer', SAFE.x, low, 'Glass · particles', 'no single motion vector', C.warn ) );
	d.add( group( 'filter', [ arrow( SAFE.x + w + 16, low + h / 2, mid - 16, low + h / 2, { sw: 5, head: 18 } ), box( undefined, mid, low, 'FXAA', 'this frame only, no history', C.sun ) ] ) );

	d.add( group( 'frame', [
		panel( out, top, 400, low + h - top ),
		text( out + 200, ( top + low + h ) / 2 + 16, 'The frame', { size: 44, weight: 900, anchor: 'middle' } ),
		arrow( mid + w + 16, top + h / 2, out - 16, top + h / 2, { sw: 5, head: 18 } ),
	] ) );
	d.add( group( 'over', [
		arrow( mid + w + 16, low + h / 2, out - 16, low + h / 2, { sw: 5, head: 18, stroke: C.sun } ),
		text( out + 200, low + h / 2 + 12, 'layered on top', { size: 30, weight: 700, fill: C.sun, anchor: 'middle' } ),
	] ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#layer', d.cue( 'A pane of glass' ), { y: 16 } );
	tl.pulse( '#layer', d.cue( 'only one motion vector' ), { amount: 1.04 } );
	tl.show( '#opaque', d.cue( 'The opaque scene' ), { y: 16 } ).show( '#taa, #frame', d.cue( 'goes through TAA' ), { x: - 16 } );
	tl.show( '#over', d.cue( 'drawn on top' ), { x: - 16 } );
	tl.show( '#filter', d.cue( 'a filter like FXAA' ), { x: - 16 } );

}
