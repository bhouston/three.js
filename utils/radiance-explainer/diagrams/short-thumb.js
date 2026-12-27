// The first frame of the 30 second cut, which X and players show as the thumbnail. See thumb.js.

import { C, rect, text } from './_flat.js';

const SPLIT = 1060;

export default function ( d ) {

	// both shots have the same camera
	d.video( 'short-cells-1', { rect: [ 0, 0, 1920, 1080 ] } );
	d.media.push( `<div class="strip wipe" style="z-index: 2; left: 0; top: 0; height: 100%; width: ${ SPLIT / 19.2 }%">${ d.clipTag( 'short-sun', 0, d.duration, 4, 2 ) }</div>` );

	d.add(
		rect( SPLIT - 5, 0, 10, 1080, { fill: C.ink } ),
		rect( 0, 0, 1130, 462, { fill: C.ground, 'fill-opacity': 0.94 } ),
		rect( 72, 140, 14, 282, { fill: C.sun } ),
		text( 72, 98, 'REAL-TIME GLOBAL ILLUMINATION', { size: 48, weight: 700, fill: C.sun, 'letter-spacing': '0.1em' } ),
		text( 124, 266, 'Split Radiance', { size: 180, head: true } ),
		text( 124, 424, 'Cascades', { size: 180, head: true } ),
	);

}
