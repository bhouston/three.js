// What the bake weighs when it is delivered: the three layers of each room as one bar, to scale, with its total.

import { C, group, rect, text } from '../shared/draw.js';
import { room, size } from './_measured.js';

const X = 420, W = 1100, TOP = 380, STEP = 160, H = 96;

export default function ( d ) {

	const rooms = [ 'Kitchen', 'Bathroom', 'Living Room' ].map( ( name ) => room( name ) );
	const parts = ( r ) => [[ r.delivered.lightMapMB, C.sun ], [ r.delivered.gridKB / 1024, C.bounce ], [ r.delivered.reflectionMB, C.violet ]];
	const scale = W / Math.max( ...rooms.map( ( r ) => r.delivered.totalMB ) );

	d.add( text( 96, 232, 'Baked lighting, delivered', { size: 52, weight: 900 } ) );

	// the legend, with what the kitchen measured
	const kitchen = rooms[ 0 ].delivered;
	const legend = [
		[ `Light map · ${ size( kitchen.lightMapMB ) }`, C.sun, 'light map is half' ],
		[ `Light probes · ${ size( kitchen.gridKB / 1024 ) }`, C.bounce, 'Its light probes' ],
		[ `Reflection probes · ${ size( kitchen.reflectionMB ) }`, C.violet, 'Its reflection probes' ],
	];

	legend.forEach( ( [ label, color, phrase ], i ) => {

		d.add( group( `legend${ i }`, [ rect( X + i * 470, 284, 28, 28, { fill: color, rx: 6 } ), text( X + i * 470 + 44, 308, label, { size: 30, weight: 700 } ) ] ) );
		d.tl.show( `#legend${ i }`, d.cue( phrase ) );

	} );

	rooms.forEach( ( r, i ) => {

		const y = TOP + i * STEP;
		let x = X;

		d.add( text( 96, y + H / 2 + 15, r.scene === 'Living Room' ? 'Living room' : r.scene, { id: `name${ i }`, size: 44, weight: 700 } ) );

		parts( r ).forEach( ( [ megabytes, color ], j ) => {

			const w = Math.max( megabytes * scale, 6 );

			d.add( rect( x, y, w, H, { id: `part${ i }-${ j }`, fill: color, 'fill-opacity': 0.75, rx: 6 } ) );
			x += w + 4;

		} );

		d.add( text( x + 28, y + H / 2 + 15, size( r.delivered.totalMB ), { id: `total${ i }`, size: 44, weight: 900 } ) );

	} );

	// the kitchen builds up part by part, then its total and the other rooms
	d.tl.show( '#name0', d.cue( 'the kitchen' ) );
	legend.forEach( ( [ , , phrase ], j ) => d.tl.show( `#part0-${ j }`, d.cue( phrase ), { x: - 16 } ) );
	d.tl.show( '#total0', d.cue( 'under one megabyte' ) );
	d.tl.show( '#name1, #part1-0, #part1-1, #part1-2, #total1', d.cue( 'the same for the bathroom' ) );
	d.tl.show( '#name2, #part2-0, #part2-1, #part2-2, #total2', d.cue( 'under two' ) );

}
