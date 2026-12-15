// The result first: ray traced soft shadows, with the sphere rising.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'main-rtss' );
	d.add( tag( 96, 176, 'three.js · WebGPURenderer', { id: 'name' } ) );
	d.tl.show( '#name', 0.4, { x: - 24 } );

}
