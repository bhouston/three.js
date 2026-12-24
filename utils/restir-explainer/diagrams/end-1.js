// The recap over the footage, one short line for each idea.

import { C, tag } from '../shared/draw.js';

const LINES = [[ 'Trace one ray', 'One ray per pixel' ], [ 'Keep the good', 'Keep good samples, weighted' ], [ 'Pass them on', 'Reuse over time and across space' ], [ 'Correct for', 'Correct for the view and shadows' ], [ 'don\'t trust', 'Cap the count' ]];

export default function ( d ) {

	const second = d.cue( 'Cyberpunk' );

	d.video( 's-lit', { duration: second } );
	d.video( 'room', { at: second } );

	LINES.forEach( ( [ cue, line ], i ) => {

		d.add( tag( 96, 200 + i * 78, line, { id: `t${ i }`, fill: i % 2 ? C.ink : C.sun } ) );
		d.tl.show( `#t${ i }`, d.cue( cue ), { x: - 20 } ).hide( `#t${ i }`, second - 0.3 );

	} );

}
