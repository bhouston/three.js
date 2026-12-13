// FXAA against no anti-aliasing while the scene moves: softer staircases, and the fence still uneven.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// from the second second of the shot, so the split ends before the scene comes to rest; the wipe is complete before the railing is named, so all of it is seen through FXAA
	const done = d.cue( 'And the thin bars' );

	d.strips( [ 'alias-off', 'alias-fxaa' ], { in: 2, duration: done, wipe: [ 0.85, 0 ] } );
	d.video( 'alias-fxaa', { at: done, in: 2 + done } );
	d.add( tag( 96, 176, 'no anti-aliasing', { id: 'off', fill: C.warn } ), tag( 1824, 176, 'FXAA', { anchor: 'end', fill: C.sun } ) );

	d.tl.hide( '#off', done - 2.2 ).hide( '#divider', done - 0.6 );

}
