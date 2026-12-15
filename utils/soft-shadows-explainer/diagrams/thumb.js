// The first second, and with it the thumbnail of the video: hard against soft on one shot, and the title.
// Nothing here fades in, because players show the first frame.

import { C, rect, tag, text } from '../shared/draw.js';

export default function ( d ) {

	d.strips( [ 'pier-basic', 'pier-rtss' ] );

	// the title is over the arches, so the shadows below it stay in view
	d.add( rect( 96, 96, 1110, 280, { fill: C.ground, 'fill-opacity': 0.88, rx: 24 } ) );
	d.add( rect( 96, 120, 10, 232, { fill: C.sun, rx: 5 } ) );
	d.add( text( 146, 248, 'Soft shadows', { size: 150, weight: 900 } ) );
	d.add( text( 150, 324, [ 'in three.js', [ '  ·  shadow maps, PCF, PCSS, ray traced', C.dim ]], { size: 40, weight: 700 } ) );
	d.add( tag( 936, 880, 'Hard', { anchor: 'end' } ), tag( 984, 880, 'Soft' ) );

}
