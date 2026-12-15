// PCF with a wide filter at the foot of the piers: as blurry at contact as far away.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'pier-pcf' );
	d.add( tag( 96, 176, 'PCF, wide filter', { id: 'name' } ) );
	d.tl.show( '#name', 0.3, { x: - 24 } );

}
