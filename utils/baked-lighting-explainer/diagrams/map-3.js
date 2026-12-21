// The baked light map on its own: the bounced light on the surfaces of the kitchen, and the texture in the corner.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-irradiance' );

	d.add(
		tag( 560, 560, 'The light map', { id: 'atlas', fill: C.sun } ),
		tag( 1824, 176, 'Bounced light only', { id: 'only', anchor: 'end' } )
	);

	d.tl.show( '#atlas', d.cue( 'until the light settles' ) ).show( '#only', d.cue( 'only bounced light' ) );

}
