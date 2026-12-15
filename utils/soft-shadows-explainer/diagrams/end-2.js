// The closing card: the two filters, side by side.

import { C, SAFE, group, panel, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, w = ( SAFE.w - 36 ) / 2;

	const card = ( id, x, name, long, lines, accent ) => group( id, [
		panel( x, 290, w, 360, { accent } ),
		text( x + 48, 380, name, { size: 72, weight: 900, fill: accent } ),
		text( x + 48, 432, long, { size: 30, fill: C.dim } ),
		lines.map( ( line, i ) => text( x + 48, 520 + i * 52, line, { size: 34, weight: 700 } ) ),
	] );

	d.add( text( SAFE.x, 230, 'Shadow filters for WebGPURenderer', { id: 'head', size: 52, weight: 900 } ) );
	d.add( card( 'pcss', SAFE.x, 'PCSS', 'percentage closer soft shadows', [ 'A blur sized by the blocker', 'Smooth in a single frame' ], C.bounce ) );
	d.add( card( 'rtss', SAFE.x + w + 36, 'RTSS', 'ray traced soft shadows', [ 'Rays through the shadow map', 'Averaged by TRAA' ], C.sun ) );
	d.add( text( SAFE.x, 720, [[ 'assigned to the shadow of a directional, spot or point light', C.dim ]], { id: 'assign', size: 34 } ) );
	d.add( text( SAFE.x, 850, 'Thanks for watching', { id: 'thanks', size: 40, weight: 900 } ) );
	d.add( text( SAFE.right, 850, 'ben3d.ca', { id: 'brand', size: 40, weight: 700, fill: C.sun, anchor: 'end' } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#pcss, #rtss', d.cue( 'shadow filters' ), { y: 16, stagger: 0.3 } );
	tl.show( '#assign', d.cue( 'assign it' ), { x: - 24 } );
	tl.show( '#thanks, #brand', d.cue( 'Thanks for watching' ) );

}
