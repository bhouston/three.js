// The living room at night, lit by the picture of its TV.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'l-night', { in: 2 } );

	d.add( tag( 96, 176, 'Lit by the TV', { id: 'tv' } ) );
	d.tl.show( '#tv', d.cue( 'The picture on the TV' ) );

}
