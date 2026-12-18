// A complete wipe of the bare kitchen from direct light only to direct light over the light map, then where the colour of the floor shows.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	const from = d.cue( 'and the room fills in', - 0.4 ), to = from + 2.5;

	d.strips( [ 'k-direct-bare', 'k-map-bare' ], { wipe: [ 1, 0 ], span: [ from, to ] } );

	d.add(
		tag( 96, 176, 'Direct only', { id: 'before', fill: C.warn } ),
		tag( 1824, 176, 'Direct + light map', { id: 'after', anchor: 'end', fill: C.good } ),
		pin( 'cabinets', 96, 300, 'Cabinets', 560, 330 ),
		pin( 'ceiling', 1824, 300, 'Ceiling', 1150, 150, { anchor: 'end' } )
	);

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 1 );
	d.tl.show( '#cabinets', d.cue( 'Look at the cabinets' ) ).show( '#ceiling', d.cue( 'the ceiling' ) );

}
