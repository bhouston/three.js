// The blind spot in three.js: a camera carried along with a car, and the disocclusion test that follows the car wiped in over it.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// the old check fills the frame while it is described, then the fix is wiped in over all of it
	const from = d.cue( 'With each surface' ), to = from + 3;

	d.strips( [ 'follow-plain', 'follow-fixed' ], { wipe: [ 1, 0 ], span: [ from, to ] } );
	d.add( tag( 96, 176, 'Camera motion only', { id: 'before', fill: C.warn } ), tag( 1824, 176, 'With object motion', { id: 'after', anchor: 'end', fill: C.good } ) );

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 1 );

}
