// A few seconds to end on.

import { C, rect, text } from './_flat.js';

export default function ( d ) {

	d.add(
		rect( 96, 420, 10, 216, { fill: C.sun } ),
		text( 144, 508, 'Radiance Cascades', { size: 88, weight: 900 } ),
		text( 144, 616, 'and Radiance Sweeping', { size: 88, weight: 900 } ),
		text( 144, 720, 'Thank you for watching', { size: 44, fill: C.dim } ),
	);

}
