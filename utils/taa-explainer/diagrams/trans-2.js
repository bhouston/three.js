// The first way: a mask marks where glass and particles are drawn, and TAA trusts the history less there.

import { C, SAFE, circle, group, rect, tag, text } from '../shared/draw.js';
import { head } from './_ghost.js';

export default function ( d ) {

	const { tl } = d, w = 560, h = 315, y = 330, fx = SAFE.x, mx = SAFE.x + w + 70;

	// the particles of one frame, and the same places in the mask
	const blobs = [[ 0.3, 0.55, 46 ], [ 0.42, 0.4, 30 ], [ 0.52, 0.6, 38 ], [ 0.66, 0.35, 22 ], [ 0.74, 0.58, 28 ]];
	const frame = ( x, fill, bg, id, label ) => group( id, [
		rect( x, y, w, h, { fill: bg, stroke: C.faint, sw: 3, rx: 10 } ),
		blobs.map( ( [ u, v, r ] ) => circle( x + u * w, y + v * h, r, { fill } ) ),
		text( x, y + h + 48, label, { size: 30, weight: 700 } ),
	] );

	d.add( head( 'head', 'Trust the history less there' ) );
	d.add( frame( fx, C.sun, '#18242c', 'frame', 'sparks over the scene' ) );
	d.add( frame( mx, '#fff', '#000', 'mask', 'reactive mask' ) );

	// how much of the history each pixel keeps
	const bx = 1440, base = y + h, bar = ( id, x, v, label, fill ) => group( id, [ rect( x, base - 300 * v, 90, 300 * v, { fill, rx: 8 } ), text( x + 45, base + 48, label, { size: 28, anchor: 'middle', fill: C.dim } ) ] );

	d.add( group( 'bars', [
		text( bx, y - 20, 'history kept', { size: 30, weight: 700 } ),
		bar( undefined, bx, 0.9, 'elsewhere', C.bounce ), bar( undefined, bx + 200, 0.3, 'in the mask', C.sun ),
	] ) );
	d.add( text( bx, base + 120, 'the effect keeps up;', { id: 'cost', size: 28, fill: C.dim } ) );
	d.add( text( bx, base + 160, 'the background there may alias', { id: 'cost2', size: 28, fill: C.dim } ) );

	d.add( tag( SAFE.x, 820, 'AMD FSR 2 · reactive mask', { id: 'fsr' } ) );
	d.add( tag( SAFE.x + 500, 820, 'Unreal Engine · Responsive AA', { id: 'unreal' } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#frame', d.cue( 'mark where they are drawn' ) );
	tl.show( '#mask', d.cue( 'asks for a reactive mask' ), { x: - 24 } ).show( '#fsr', d.cue( 'AMD' ), { y: 12 } );
	tl.show( '#unreal', d.cue( 'Unreal has' ), { y: 12 } );
	tl.show( '#bars', d.cue( 'the new frame counts for more' ) );
	tl.show( '#cost, #cost2', d.cue( 'some aliasing' ) );

}
