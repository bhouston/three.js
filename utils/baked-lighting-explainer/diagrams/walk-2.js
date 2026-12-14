// The walk through the kitchen in first person, continued from the open: up the aisle to the counter, which stops it, and on to the table.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-walk', { in: 12 } );

	d.add(
		tag( 96, 176, 'First person · eye height', { id: 'walk', fill: C.good } ),
		tag( 96, 248, 'Walls stop you', { id: 'collide', fill: C.good } )
	);

	d.tl.show( '#walk', d.cue( 'You walk through the room' ) );
	d.tl.show( '#collide', d.cue( 'the walls stop you' ) );
	d.tl.hide( '#walk, #collide', d.cue( 'Whether a salesperson' ) );

}
