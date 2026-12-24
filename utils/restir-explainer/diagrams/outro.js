// A few seconds to end on.

import { C, rect, text } from '../shared/draw.js';

export default function ( d ) {

	d.add(
		rect( 96, 420, 10, 216, { fill: C.sun } ),
		text( 144, 508, 'ReSTIR', { size: 88, weight: 900 } ),
		text( 144, 616, 'Real-time ray traced global illumination', { size: 64, weight: 900 } ),
		text( 144, 720, 'Thank you for watching', { size: 44, fill: C.dim } ),
	);

}
