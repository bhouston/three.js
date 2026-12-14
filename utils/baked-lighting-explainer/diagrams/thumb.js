// The thumbnail: the bathroom under the title of the video.

import { C, group, rect, text } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'b-on', { in: 4 } );

	d.add( group( 'title', [
		rect( 96, 520, 1250, 360, { rx: 22, fill: C.ground, opacity: 0.9 } ),
		text( 150, 600, 'three.js', { size: 44, weight: 700, fill: C.sun } ),
		text( 150, 720, 'The baked photoreal', { size: 104, weight: 900 } ),
		text( 150, 836, 'render pipeline', { size: 104, weight: 900 } )
	] ) );

}
