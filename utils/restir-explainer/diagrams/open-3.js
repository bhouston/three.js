// The five steps, as they are said.

import { C, circle, group, text } from '../shared/draw.js';

const STEPS = [[ 'Why bounced', 'The trouble with bounced light' ], [ 'How to choose', 'Choosing a good sample' ], [ 'How to reuse', 'Reusing samples' ], [ 'What it takes', 'Getting the right answer' ], [ 'And how it all', 'Building the whole frame' ]];

export default function ( d ) {

	STEPS.forEach( ( [ cue, name ], i ) => {

		const y = 260 + i * 130;

		d.add( group( `step${ i }`, [
			circle( 360, y, 42, { fill: C.sun } ),
			text( 360, y + 15, String( i + 1 ), { size: 44, weight: 900, anchor: 'middle', fill: C.ground } ),
			text( 450, y + 19, name, { size: 56, weight: 700 } ),
		] ) );
		d.tl.show( `#step${ i }`, d.cue( cue ), { x: - 30 } );

	} );

}
