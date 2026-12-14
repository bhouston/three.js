// The reflection probes of the kitchen as mirror spheres with their volumes, each named as it is said.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	d.video( 'k-boxes' );

	d.add(
		pin( 'fridge', 96, 300, 'Fridge', 180, 540 ),
		pin( 'range', 96, 200, 'Range', 760, 500 ),
		pin( 'dishwasher', 1824, 300, 'Dishwasher', 1200, 505, { anchor: 'end' } ),
		pin( 'island', 1824, 200, 'Rest of the room', 850, 420, { anchor: 'end' } ),
		tag( 960, 820, 'One per large reflective surface', { id: 'rule', anchor: 'middle', fill: C.sun } )
	);

	d.tl.show( '#fridge', d.cue( 'in front of the fridge' ) ).show( '#range', d.cue( 'in front of the range' ) );
	d.tl.show( '#dishwasher', d.cue( 'in front of the dishwasher' ) ).show( '#island', d.cue( 'one over the island' ) );
	d.tl.hide( '#fridge, #range, #dishwasher, #island', d.cue( 'The rule of thumb', - 0.3 ) ).show( '#rule', d.cue( 'The rule of thumb' ) );

}
