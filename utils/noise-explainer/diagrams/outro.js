// A few seconds to end on: the title and a thank you.

import { C, rect, text } from '../shared/draw.js';

export default function ( d ) {

	d.add(
		rect( 96, 420, 10, 216, { fill: C.sun } ),
		text( 144, 508, 'Sampling Noise', { size: 88, weight: 900 } ),
		text( 144, 616, 'in Real-Time Rendering', { size: 88, weight: 900 } ),
		text( 144, 720, 'Thank you for watching', { size: 44, fill: C.dim } ),
	);

}
