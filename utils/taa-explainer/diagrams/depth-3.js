// The blind spot in three.js: a camera carried along with a car, and the disocclusion test that follows the car wiped in over it.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.strips( [ 'follow-plain', 'follow-fixed' ], { wipe: [ 0.74, 0.26 ] } );
	d.add( tag( 96, 176, 'Camera motion only', { fill: C.warn } ), tag( 1824, 176, 'With object motion', { anchor: 'end', fill: C.good } ) );

}
