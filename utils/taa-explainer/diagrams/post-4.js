// FXAA against no anti-aliasing while the scene moves: softer staircases, and the fence still uneven.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// the wipe is complete before the railing is named, so all of it is seen through FXAA
	const from = d.cue( 'The staircases' ), to = d.cue( 'And the thin bars' );

	// from the second second of the shot, so the wipe ends before the scene comes to rest
	d.strips( [ 'alias-off', 'alias-fxaa' ], { in: 2, wipe: [ 1, 0 ], span: [ from, to ] } );
	d.add( tag( 96, 176, 'no anti-aliasing', { id: 'before', fill: C.warn } ), tag( 1824, 176, 'FXAA', { id: 'after', anchor: 'end', fill: C.sun } ) );

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 1 );

}
