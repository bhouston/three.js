// FXAA against no anti-aliasing while the scene moves: softer staircases, and the fence still broken.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// from the second second of the shot, so the split ends before the scene comes to rest
	d.strips( [ 'alias-off', 'alias-fxaa' ], { in: 2, wipe: [ 0.7, 0.3 ] } );
	d.add( tag( 96, 176, 'no anti-aliasing', { fill: C.warn } ), tag( 1824, 176, 'FXAA', { anchor: 'end', fill: C.sun } ) );

}
