// The bathroom with its lights on, then wiped to the same room lit by the window alone.

import { tag } from '../shared/draw.js';

export default function ( d ) {

	const from = d.cue( 'with only the window', - 0.3 ), to = from + 1.3;

	d.strips( [ 'b-on', 'b-off' ], { wipe: [ 1, 0 ], span: [ from, to ] } );
	d.add( tag( 96, 176, 'Lights on', { id: 'on' } ), tag( 1824, 176, 'Window only', { id: 'off', anchor: 'end' } ) );

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#on', d.cue( 'with its lights on' ) ).hide( '#on', to - 0.6 );
	d.tl.show( '#off', from + 0.3 );

}
