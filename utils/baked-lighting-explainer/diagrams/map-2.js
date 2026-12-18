// The unwrap of the kitchen as a checker on its surfaces, and the atlas they are flattened into, in the corner.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-uv' );

	d.add(
		tag( 1824, 176, 'Unwrapped surfaces', { id: 'unwrap', anchor: 'end' } ),
		tag( 560, 560, 'One square: the atlas', { id: 'atlas', fill: C.sun } )
	);

	d.tl.show( '#unwrap', d.cue( 'is unwrapped' ) ).show( '#atlas', d.cue( 'flattened into one square' ) );

}
