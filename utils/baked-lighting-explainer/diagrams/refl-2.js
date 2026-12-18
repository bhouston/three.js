// The reflection probes of the kitchen as mirror spheres with their volumes: the one of the room, then those of its reflectors.

import { C, tag } from '../shared/draw.js';
import { pin } from './_pin.js';

export default function ( d ) {

	d.video( 'k-boxes' );

	d.add(
		pin( 'fridge', 96, 300, 'Fridge', 180, 540 ),
		pin( 'range', 96, 200, 'Range', 760, 500 ),
		pin( 'dishwasher', 1824, 300, 'Dishwasher', 1200, 505, { anchor: 'end' } ),
		pin( 'island', 1824, 200, 'The room', 850, 420, { anchor: 'end' } ),
		tag( 960, 740, 'Every room: one at the center, at eye height', { id: 'rule', anchor: 'middle', fill: C.sun } ),
		tag( 960, 820, 'Higher quality: one in front of each key reflector', { id: 'more', anchor: 'middle', fill: C.good } )
	);

	d.tl.show( '#rule', d.cue( 'Every room gets' ) ).show( '#island', d.cue( 'the one over the island' ) );
	d.tl.show( '#more', d.cue( 'For higher quality' ) );
	d.tl.show( '#fridge', d.cue( 'the fridge' ) ).show( '#range', d.cue( 'the range' ) ).show( '#dishwasher', d.cue( 'the dishwasher' ) );

}
