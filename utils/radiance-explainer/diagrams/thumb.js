// The first frame, which X and players show as the thumbnail: Sponza as it is rendered, and beside it the probe cells that light it.
// The text stays clear of the middle and of the bottom, where a play button and the length of the video are drawn over it.

import { C, rect, text } from './_flat.js';

const SPLIT = 1060;

export default function ( d ) {

	// both shots have the same camera
	d.video( 'sponza-cells-1', { rect: [ 0, 0, 1920, 1080 ] } );
	d.media.push( `<div class="strip wipe" style="z-index: 2; left: 0; top: 0; height: 100%; width: ${ SPLIT / 19.2 }%">${ d.clipTag( 'sponza-sun', 0, d.duration, 8, 2 ) }</div>` );

	d.add(
		rect( SPLIT - 5, 0, 10, 1080, { fill: C.ink } ),
		rect( 0, 0, 1530, 462, { fill: C.ground, 'fill-opacity': 0.94 } ),
		rect( 72, 140, 14, 282, { fill: C.sun } ),
		text( 72, 98, 'REAL-TIME GLOBAL ILLUMINATION', { size: 48, weight: 700, fill: C.sun, 'letter-spacing': '0.1em' } ),
		text( 124, 266, 'Radiance Cascades', { size: 180, head: true } ),
		text( 124, 424, 'and Radiance Sweeping', { size: 180, head: true } ),
	);

}
