// Compare the same input resolution, as in the opening. The cost comparison is conditional.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.strips( [ 'alias-off', 'alias-taau' ], { wipe: [ 0.7, 0.2 ] } );
	d.add( tag( 96, 176, 'No AA', { fill: C.warn } ), tag( 1824, 176, 'TAAU', { anchor: 'end', fill: C.good } ) );
	d.add( tag( 96, 776, '480 × 270 input   →   960 × 540 output', { id: 'size' } ) );
	d.tl.show( '#size', d.cue( 'one scene pixel' ), { y: 16 } );

}
