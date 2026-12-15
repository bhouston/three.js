// The first frame, which players show as the thumbnail: the title over the wipe, three.js dev left of the lines.

import { C, rect, text } from '../shared/draw.js';
import { tokyo } from './_wipe.js';

export default function ( d ) {

	d.split( tokyo( 'dev', 'all' ), { labels: [ 'three.js dev', 'Three PRs' ], fixed: 0.5, in: 4 } );

	d.add(
		rect( 0, 392, 1920, 296, { fill: C.ground, 'fill-opacity': 0.9 } ),
		rect( 96, 432, 10, 216, { fill: C.sun } ),
		text( 144, 520, 'Improving ThreeJS’s', { size: 88, weight: 900 } ),
		text( 144, 628, 'Temporal Antialiasing Upscaler', { size: 88, weight: 900 } )
	);

}
