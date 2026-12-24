// The first frame, which players show as the thumbnail.

import { C, rect, text } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'tunnel', { in: 3 } );
	d.add(
		rect( 0, 640, 1920, 300, { fill: C.ground, 'fill-opacity': 0.88 } ),
		rect( 96, 684, 10, 212, { fill: C.sun } ),
		text( 144, 776, 'ReSTIR', { size: 104, weight: 900 } ),
		text( 144, 872, 'Real-time ray traced global illumination', { size: 62, weight: 900 } ),
	);

}
