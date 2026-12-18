// The three rooms in turn, with the six parts of the pipeline listed as they are named.

import { C, group, rect, text } from '../shared/draw.js';

export default function ( d ) {

	const third = d.duration / 3;

	d.video( 'k-walk', { at: 0, duration: third } );
	d.video( 'b-on', { at: third, duration: third } );
	d.video( 'l-night', { at: 2 * third, duration: third } );

	const items = [
		[ 'Direct light', 'Direct light' ],
		[ 'Light map', 'Bounced light' ],
		[ 'Light probes', 'Light probes' ],
		[ 'Reflection probes', 'Reflection probes' ],
		[ 'Temporal upscaling', 'Temporal upscaling' ],
		[ 'First-person controls', 'first-person controls' ]
	];

	items.forEach( ( [ label, phrase ], i ) => {

		const y = 190 + i * 76;

		d.add( group( `item${ i }`, [
			rect( 96, y, 520, 64, { rx: 10, fill: C.ground, opacity: 0.86 } ),
			text( 124, y + 44, String( i + 1 ), { size: 34, weight: 900, fill: C.sun } ),
			text( 172, y + 44, label, { size: 34, weight: 700 } )
		] ) );

		d.tl.show( `#item${ i }`, d.cue( phrase ), { x: - 30 } );

	} );

}
