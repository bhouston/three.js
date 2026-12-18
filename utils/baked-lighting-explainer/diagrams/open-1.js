// The cold open: a walk into the kitchen with the full pipeline, and one small tag when three.js is named.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-walk' );

	d.add( tag( 96, 176, 'three.js · WebGPURenderer', { id: 'engine' } ) );
	d.tl.show( '#engine', d.cue( 'three.js' ) ).hide( '#engine', d.cue( 'Sunlight' ) + 1.5 );

}
