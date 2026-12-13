// Hardware MSAA against no anti-aliasing while the scene moves: the edges are smooth, the textures are not.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// from the second second of the shot, so the split ends before the scene comes to rest; the wipe is complete before the cube is named, so its texture is seen through MSAA
	const done = d.cue( 'But the texture' );

	d.strips( [ 'alias-off', 'alias-msaa' ], { in: 2, duration: done, wipe: [ 0.85, 0 ] } );
	d.video( 'alias-msaa', { at: done, in: 2 + done } );
	d.add( tag( 96, 176, 'no anti-aliasing', { id: 'off', fill: C.warn } ), tag( 1824, 176, 'MSAA', { anchor: 'end', fill: C.sun } ) );

	d.tl.hide( '#off', done - 2.2 ).hide( '#divider', done - 0.6 );

}
