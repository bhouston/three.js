// The recommendation, over the opening scene without anti-aliasing and through TAAU from the same low resolution render.

import { C, group, rect, tag, text } from '../shared/draw.js';

export default function ( d ) {

	// no anti-aliasing alone, then TAAU wiped across the whole frame as it is recommended
	const from = d.cue( 'use TAAU' ), to = from + 3;

	d.strips( [ 'alias-off', 'alias-taau' ], { wipe: [ 1, 0 ], span: [ from, to ] } );
	d.add( tag( 96, 176, 'No AA', { id: 'before', fill: C.warn } ), tag( 1824, 176, 'TAAU', { id: 'after', anchor: 'end', fill: C.good } ) );
	d.add( tag( 96, 776, '480 × 270 input   →   960 × 540 output', { id: 'size' } ) );
	d.add( group( 'thanks', [
		rect( 96, 250, 780, 138, { rx: 22, fill: C.ground, opacity: 0.92 } ),
		text( 140, 340, 'Thanks for watching', { size: 66, weight: 900 } ),
	] ) );
	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 1 );
	d.tl.show( '#size', d.cue( 'Render fewer pixels' ), { y: 16 } );
	d.tl.show( '#thanks', d.cue( 'Thanks for watching' ), { y: 16 } );

}
