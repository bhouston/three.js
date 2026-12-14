// The kettle, which has no light map, slides on the table out of the sun and back: the probes light it wherever it is, and its direct light and its shadow are live.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-move' );

	d.add(
		tag( 96, 176, 'Lit by the probes', { id: 'probes', fill: C.sun } ),
		tag( 96, 176, 'Receives bounce, gives none', { id: 'limit', fill: C.warn } ),
		tag( 96, 248, 'Direct light and shadows: live', { id: 'live', fill: C.good } )
	);

	d.tl.show( '#probes', d.cue( 'it also lights' ) ).hide( '#probes', d.cue( 'There is one limit' ) );
	d.tl.show( '#limit', d.cue( 'receive bounced light' ) );
	d.tl.show( '#live', d.cue( 'Their direct light' ) );

}
