// What an ideal sampler does across dimensions, frames and pixels, and what it costs offline.

import { C, group, line, text } from '../shared/draw.js';
import { AXES } from './_intro.js';

const rows = [
	[ 'Across dimensions', 'One point per sample', 'a coordinate for every decision' ],
	[ 'Across pixels', 'A blue-noise shift', 'neighbors differ as much as possible' ],
	[ 'Across frames', 'A low-discrepancy sequence', 'every frame fills a gap' ],
];

// in the order they are said
const ORDER = [ 0, 2, 1 ];

export default function ( d ) {

	ORDER.forEach( ( r, i ) => {

		const [ cue, label, detail ] = rows[ r ], y = 250 + i * 150, [ across, what ] = cue.split( ' ' );

		d.add( group( 'row' + i, [
			text( 96, y, [ across + ' ', [ what, AXES[ r ].color ] ], { size: 44, weight: 900 } ),
			text( 620, y, label, { size: 44, weight: 900 } ),
			text( 620, y + 52, detail, { size: 32, fill: C.dim } ),
			line( 96, y + 90, 1824, y + 90, { stroke: C.edge } ),
		] ) );

		d.tl.show( '#row' + i, d.cue( cue ), { y: 15 } );

	} );

	d.add(
		text( 96, 770, [ 'Offline: ', [ 'scrambled Sobol, precomputed tables', C.dim ] ], { id: 'offline', size: 44, weight: 900 } ),
		text( 96, 850, [ 'Real time, on the web: ', [ 'almost nothing', C.sun ] ], { id: 'web', size: 44, weight: 900 } ),
	);

	d.tl.show( '#offline', d.cue( 'Offline renderers' ), { y: 15 } );
	d.tl.show( '#web', d.cue( 'A real-time renderer' ), { y: 15 } );

}
