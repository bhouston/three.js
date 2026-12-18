// The first second, and with it the thumbnail of the video: the same frame without and with TAA, and the title.
// Nothing here fades in, because players show the first frame.

import { C, rect, tag, text } from '../shared/draw.js';
import { ALIAS_HOLD } from '../shots.js';

export default function ( d ) {

	d.strips( [ 'alias-off', 'alias-taau' ], { in: ALIAS_HOLD + 1 } );

	// the title is over the dark sky at the left, so the lines, the fence and the ground stay in view
	d.add( rect( 72, 48, 860, 312, { fill: C.ground, 'fill-opacity': 0.88, rx: 24 } ) );
	d.add( rect( 72, 72, 10, 264, { fill: C.sun, rx: 5 } ) );
	d.add( text( 118, 164, 'Temporal', { size: 116, weight: 900 } ), text( 118, 272, 'anti-aliasing', { size: 116, weight: 900 } ) );
	d.add( text( 122, 326, [[ 'Understanding TAA and upscaling in three.js', C.dim ]], { size: 34, weight: 700 } ) );
	d.add( tag( 936, 800, 'Off', { anchor: 'end', fill: C.warn } ), tag( 984, 800, 'TAAU', { fill: C.good } ) );

}
