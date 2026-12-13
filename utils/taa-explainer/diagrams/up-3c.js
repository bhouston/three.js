// The mip bias in three.js: the storefronts of Littlest Tokyo through TAAU at half resolution, and the bias wiped in over them.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// no bias fills the frame, then the bias is wiped in over all of it before the lettering is named
	const from = d.cue( 'and with it' ), to = from + 3;

	d.strips( [ 'store-plain', 'store-bias' ], { wipe: [ 1, 0 ], span: [ from, to ] } );
	d.add( tag( 96, 176, 'TAAU · no mip bias', { id: 'before', fill: C.warn } ), tag( 1824, 176, 'TAAU · mip bias', { id: 'after', anchor: 'end', fill: C.good } ) );

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 1 );

}
