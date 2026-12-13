// End on the moving brass scene, with a pause to inspect the railing.

import { C, group, rect, text } from '../shared/draw.js';
import { ALIAS_HOLD } from '../shots.js';

export default function ( d ) {

	const offset = Math.max( 0, ALIAS_HOLD - d.cue( 'then stop' ) );

	d.video( 'alias-taau', { in: offset } );
	d.add( group( 'thanks', [
		rect( 96, 180, 780, 138, { rx: 22, fill: C.ground, opacity: 0.92 } ),
		text( 140, 270, 'Thanks for watching', { size: 66, weight: 900 } ),
	] ) );
	d.tl.show( '#thanks', d.cue( 'Thanks for watching' ), { y: 16 } );

}
