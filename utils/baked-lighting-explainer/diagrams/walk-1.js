// What an orbit viewer does in a room: the camera circles the island, backs out through the wall and comes back in.

import { C, tag } from '../shared/draw.js';
import { shots } from '../shots.js';
import { ORBIT_BACK, ORBIT_OUT } from '../shots/kitchen-walk.js';

export default function ( d ) {

	// the clip starts late if it must, so that the camera leaves the room when the words say so
	const start = Math.max( 0, ORBIT_OUT + 0.4 - d.cue( 'It goes through walls' ) );
	const rate = Math.min( 1, ( shots[ 'k-orbit' ].frames / 30 - start ) / d.duration );
	const at = ( second ) => ( second - start ) / rate;

	d.video( 'k-orbit', { in: + start.toFixed( 3 ) } );

	d.add(
		tag( 96, 176, 'Orbit camera', { id: 'orbit' } ),
		tag( 960, 512, 'Through the wall', { id: 'flaw', anchor: 'middle', fill: C.warn } )
	);

	d.tl.show( '#orbit', d.cue( 'The usual 3D viewer' ) );
	d.tl.show( '#flaw', at( ORBIT_OUT + 0.4 ) ).hide( '#flaw', at( ORBIT_BACK - 0.7 ) );

}
