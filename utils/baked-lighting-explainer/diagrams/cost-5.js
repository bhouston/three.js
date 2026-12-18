// What a whole room weighs: its glTF model, its procedural MaterialX materials and its baked lighting as one bar, to scale.

import { C, group, rect, text } from '../shared/draw.js';
import { room, size } from './_measured.js';

const X = 420, W = 1100, TOP = 380, STEP = 160, H = 96;

export default function ( d ) {

	const rooms = [ 'Kitchen', 'Bathroom', 'Living Room' ].map( ( name ) => room( name ) );
	const parts = ( r ) => [[ r.assets.modelMB, C.dim ], [ r.assets.materialsKB / 1024, C.good ], [ r.delivered.totalMB, C.sun ]];
	const total = ( r ) => parts( r ).reduce( ( sum, [ megabytes ] ) => sum + megabytes, 0 );
	const scale = W / Math.max( ...rooms.map( total ) );

	d.add( text( 96, 232, 'The whole room, delivered', { size: 52, weight: 900 } ) );

	// the legend, with what the kitchen measured
	const kitchen = rooms[ 0 ];
	const legend = [
		[ `glTF model · ${ size( kitchen.assets.modelMB ) }`, C.dim, 'beside a glTF model' ],
		[ `MaterialX · ${ size( kitchen.assets.materialsKB / 1024 ) }, no textures`, C.good, 'twenty-nine materials' ],
		[ `Baked lighting · ${ size( kitchen.delivered.totalMB ) }`, C.sun, 'Add the baked lighting' ],
	];

	legend.forEach( ( [ label, color, phrase ], i ) => {

		d.add( group( `legend${ i }`, [ rect( X + [ 0, 400, 980 ][ i ], 284, 28, 28, { fill: color, rx: 6 } ), text( X + [ 0, 400, 980 ][ i ] + 44, 308, label, { size: 30, weight: 700 } ) ] ) );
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

		d.add( text( x + 28, y + H / 2 + 15, size( total( r ) ), { id: `total${ i }`, size: 44, weight: 900 } ) );

	} );

	// the kitchen builds up part by part, then its total and the other rooms
	d.tl.show( '#name0', d.cue( 'The kitchen' ) );
	legend.forEach( ( [ , , phrase ], j ) => d.tl.show( `#part0-${ j }`, d.cue( phrase ), { x: - 16 } ) );
	d.tl.show( '#total0', d.cue( 'under three megabytes' ) );
	d.tl.show( '#name1, #part1-0, #part1-1, #part1-2, #total1', d.cue( 'The bathroom' ) );
	d.tl.show( '#name2, #part2-0, #part2-1, #part2-2, #total2', d.cue( 'the living room' ) );

}
