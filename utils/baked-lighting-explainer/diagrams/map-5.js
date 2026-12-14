// The small things are wiped back into the light-mapped kitchen with no bounced light of their own.

import { C } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	const from = 0.3, to = 2.3;

	d.strips( [ 'k-map-bare', 'k-noprobes' ], { wipe: [ 1, 0 ], span: [ from, to ], in: 5 } );

	d.add( pin( 'flaw', 96, 200, 'No bounced light', 700, 330, { fill: C.warn } ) );

	d.tl.hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#flaw', d.cue( 'so they get no bounced light' ) );

}
