// The basic shadow map of three.js, from a distance and then close enough to count the texels.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'zoom-basic' );
	d.add( tag( 96, 176, 'BasicShadowMap', { id: 'name' } ) );
	d.tl.show( '#name', d.cue( 'basic shadow map' ), { x: - 24 } );

}
