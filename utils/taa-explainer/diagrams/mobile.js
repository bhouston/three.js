// A landscape viewport at device pixel ratio two. The UI is composited after reconstruction.

import { C, SAFE, group, rect, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 220, 'A high-density phone display', { size: 54, weight: 900 } ) );
	d.video( 'alias-taau', { rect: [ 124, 300, 960, 540 ] } );
	d.add( rect( 110, 286, 988, 568, { rx: 32, stroke: C.faint, sw: 28 } ) );
	d.add( group( 'ui', [
		rect( 160, 730, 340, 74, { rx: 37, fill: C.ground } ),
		text( 330, 780, 'Brass gallery', { size: 36, weight: 700, anchor: 'middle' } ),
	] ) );

	const row = ( id, y, label, value, fill ) => group( id, [
		text( 1180, y, label, { size: 34, fill: C.dim } ),
		text( 1180, y + 72, value, { size: 58, weight: 900, fill } ),
	] );

	d.add( row( 'viewport', 350, 'Viewport in CSS pixels', '800 × 450', C.ink ) );
	d.add( row( 'display', 530, 'Display at 2× density', '1600 × 900', C.sun ) );
	d.add( row( 'scene', 710, 'Scene at 75%, before TAAU', '1200 × 675', C.good ) );

	tl.show( '#viewport', d.cue( 'eight hundred' ) );
	tl.show( '#display', d.cue( 'device pixel ratio' ) );
	tl.show( '#scene', d.cue( 'Render the scene' ) );
	tl.show( '#ui', d.cue( 'the text and the controls' ), { y: 12 } );

}
