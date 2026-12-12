// The closing card: the recommendation.

import { C, SAFE, group, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, w = ( SAFE.w - 36 ) / 2;

	const card = ( id, x, name, note ) => group( id, [
		panel( x, 470, w, 200, { accent: C.good } ),
		text( x + 48, 560, name, { size: 60, weight: 900, fill: C.good } ),
		text( x + 48, 620, note, { size: 32, fill: C.dim } ),
	] );

	d.add( text( SAFE.x, 230, 'My recommendation', { id: 'head', size: 52, weight: 900 } ) );
	d.add( text( SAFE.x, 380, [ 'In three.js, use ', [ 'TAAU', C.sun ]], { id: 'use', size: 110, weight: 900 } ) );
	d.add( card( 'quality', SAFE.x, 'Image quality', 'the history fills in the rest' ), card( 'rate', SAFE.x + w + 36, 'Frame rate', 'fewer pixels rendered' ) );
	d.add( text( SAFE.x, 850, 'Thanks for watching', { id: 'thanks', size: 40, weight: 900 } ) );
	d.add( text( SAFE.right, 850, 'ben3d.ca', { id: 'brand', size: 40, weight: 700, fill: C.sun, anchor: 'end' } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#use', d.cue( 'use TAAU' ), { x: - 24 } );
	tl.show( '#quality', d.cue( 'best image quality' ), { y: 16 } );
	tl.show( '#rate', d.cue( 'best frame rate' ), { y: 16 } );
	tl.show( '#thanks, #brand', d.cue( 'Thanks for watching' ) );

}
