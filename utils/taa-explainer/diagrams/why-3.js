// Revisit motion and texture detail with the two shots that isolate them.

import { C, group, tag } from '../shared/draw.js';

export default function ( d ) {

	const cut = d.cue( 'Then there' );

	d.video( 'follow-fixed', { duration: cut } );
	d.strips( [ 'store-plain', 'store-bias' ], { at: cut, wipe: [ 0.76, 0.24 ] } );
	d.add( tag( 96, 176, 'TRAA · motion-aware depth test', { id: 'motion' } ) );
	d.add( group( 'texture', [
		tag( 96, 176, 'TAAU · no mip bias', { fill: C.warn } ),
		tag( 1824, 176, 'TAAU · mip bias', { fill: C.good, anchor: 'end' } ),
	] ) );

	d.tl.hide( '#motion', cut - 0.3 ).show( '#texture, #divider', cut );

}
