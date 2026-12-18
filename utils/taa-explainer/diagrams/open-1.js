// The problem first: the scene with no anti-aliasing at all, in motion.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'alias-off' );
	d.add( tag( 96, 176, 'three.js · WebGPURenderer', { id: 'name' } ) );
	d.tl.show( '#name', 0.4, { x: - 24 } );

}
