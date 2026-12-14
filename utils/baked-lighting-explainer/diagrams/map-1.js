// The small things of the kitchen are named, then wiped out of the picture: what is left gets the light map.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	const from = d.cue( 'Small objects cost', - 0.3 ), to = from + 2;

	d.strips( [ 'k-probes', 'k-map-bare' ], { wipe: [ 1, 0 ], span: [ from, to ] } );

	d.add(
		pin( 'handles', 96, 420, 'Handles', 420, 640 ),
		pin( 'tap', 1824, 330, 'The tap', 1130, 530, { anchor: 'end' } ),
		pin( 'things', 96, 200, 'Things on the counter', 420, 590 ),
		tag( 96, 176, 'Small things removed', { id: 'bare', fill: C.sun } )
	);

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#handles', d.cue( 'the handles' ) ).show( '#tap', d.cue( 'the tap' ) ).show( '#things', d.cue( 'the things on the counter' ) );
	d.tl.hide( '#handles, #tap, #things', from - 0.2 ).show( '#bare', to );

}
