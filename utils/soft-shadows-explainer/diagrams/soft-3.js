// Contact hardening on a real render: the shadow of the sphere spreads as it rises.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'main-rtss' );
	d.add( tag( 96, 176, 'Contact hardening', { id: 'name' } ) );
	d.tl.show( '#name', d.cue( 'contact hardening' ), { x: - 24 } );

}
