// Layer zero over the kitchen with direct light only: the layer is named, then its sources and its soft shadows.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	d.video( 'k-direct-slow' );

	const soft = d.cue( 'Its shadows are soft' );

	d.add(
		tag( 96, 176, 'Layer zero: direct only', { id: 'layer', fill: C.sun } ),
		pin( 'sun', 1824, 560, 'The sun', 1560, 790, { anchor: 'end' } ),
		pin( 'lights', 96, 280, 'The lights', 640, 392 ),
		pin( 'soft', 1824, 560, 'Soft shadows', 1640, 800, { anchor: 'end', fill: C.sun } )
	);

	d.tl.show( '#layer', 0.3 );
	d.tl.show( '#sun', d.cue( 'the sun through' ) ).show( '#lights', d.cue( 'the lights of the room' ) );
	d.tl.hide( '#sun, #lights', soft - 0.3 ).show( '#soft', soft );

}
