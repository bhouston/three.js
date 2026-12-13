// The recommendation, over the opening scene without anti-aliasing and through TAAU from the same low resolution render.

import { C, group, rect, tag, text } from '../shared/draw.js';

export default function ( d ) {

	d.strips( [ 'alias-off', 'alias-taau' ], { wipe: [ 0.7, 0.2 ] } );
	d.add( tag( 96, 176, 'No AA', { fill: C.warn } ), tag( 1824, 176, 'TAAU', { anchor: 'end', fill: C.good } ) );
	d.add( tag( 96, 776, '480 × 270 input   →   960 × 540 output', { id: 'size' } ) );
	d.add( group( 'thanks', [
		rect( 96, 250, 780, 138, { rx: 22, fill: C.ground, opacity: 0.92 } ),
		text( 140, 340, 'Thanks for watching', { size: 66, weight: 900 } ),
	] ) );
	d.tl.show( '#size', d.cue( 'Render fewer pixels' ), { y: 16 } );
	d.tl.show( '#thanks', d.cue( 'Thanks for watching' ), { y: 16 } );

}
