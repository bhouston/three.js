// The first frame, which players show as the thumbnail: the title over the wipe of the reflections, held at the middle.

import { C, rect, text } from '../shared/draw.js';
import { LATTICE, reflections } from './_wipe.js';

export default function ( d ) {

	d.split( reflections, { labels: LATTICE, fixed: 0.5, in: 4 } );

	d.add(
		rect( 0, 392, 1920, 296, { fill: C.ground, 'fill-opacity': 0.9 } ),
		rect( 96, 432, 10, 216, { fill: C.sun } ),
		text( 144, 520, 'Sampling Noise', { size: 88, weight: 900 } ),
		text( 144, 628, 'in Real-Time Rendering', { size: 88, weight: 900 } )
	);

}
