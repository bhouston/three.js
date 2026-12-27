// A few seconds to end on.

import { C, rect, text } from './_flat.js';

export default function ( d ) {

	d.add(
		rect( 96, 390, 10, 238, { fill: C.sun } ),
		text( 144, 494, 'Radiance Cascades', { size: 140, head: true } ),
		text( 144, 628, 'and Radiance Sweeping', { size: 140, head: true } ),
		text( 144, 720, 'Thank you for watching', { size: 40, fill: C.dim } ),
	);

}
