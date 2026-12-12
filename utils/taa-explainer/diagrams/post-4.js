// FXAA against no anti-aliasing while the scene moves: softer staircases, and the fence still broken.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	// from the second second of the shot, so the split ends before the scene comes to rest
	d.strips( [ 'alias-off', 'alias-fxaa' ], { in: 2 } );
	d.add( tag( 936, 176, 'no anti-aliasing', { anchor: 'end', fill: C.warn } ), tag( 984, 176, 'FXAA', { fill: C.sun } ) );

}
