// The first frame, which players show as the thumbnail.

import { C, rect, text } from './_flat.js';

export default function ( d ) {

	d.video( 'sponza-gi', { in: 4, rect: [ 0, 0, 1920, 1080 ] } );
	d.add(
		rect( 0, 380, 1920, 320, { fill: C.ground, 'fill-opacity': 0.88 } ),
		rect( 96, 428, 10, 224, { fill: C.sun } ),
		text( 144, 522, 'Radiance Cascades', { size: 96, weight: 900 } ),
		text( 144, 634, 'and Radiance Sweeping', { size: 96, weight: 900 } ),
	);

}
