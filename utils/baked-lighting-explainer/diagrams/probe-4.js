// The kitchen with its light map and light probes: the stainless steel still reflects nothing.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	d.video( 'k-probes', { in: 5 } );

	d.add(
		pin( 'fridge', 96, 200, 'Stainless steel', 200, 620, { fill: C.warn } ),
		tag( 1824, 176, 'No reflections', { id: 'none', anchor: 'end', fill: C.warn } )
	);

	d.tl.show( '#fridge', d.cue( 'Metal and glass' ) ).show( '#none', d.cue( 'and they reflect nothing' ) );

}
