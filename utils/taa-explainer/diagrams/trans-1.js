// Why glass and particles do not fit: two surfaces move their own ways under one pixel, and sparks have no surface to follow.

import { C, arrow, circle, group, rect, text } from '../shared/draw.js';
import { head } from './_ghost.js';

export default function ( d ) {

	const { tl } = d, x = 96, y = 320, w = 800, h = 480, px = 470, py = 540, cell = 44;

	d.add( head( 'head', 'One pixel, one motion vector' ) );

	// the wall behind, in stripes, and the pane of glass in front of it
	d.add( group( 'wall', [
		rect( x, y, w, h, { fill: '#18242c', rx: 12 } ),
		Array.from( { length: 10 }, ( _, i ) => rect( x + 30 + i * 78, y, 30, h, { fill: '#243540' } ) ),
		text( x + 24, y + h + 50, 'the wall behind', { size: 30, fill: C.dim } ),
	] ) );
	d.add( group( 'glass', [
		rect( x + 220, y + 70, 360, 340, { fill: C.bounce, 'fill-opacity': 0.22, stroke: C.bounce, sw: 4, rx: 8 } ),
		text( x + 400, y + 50, 'glass', { size: 30, weight: 700, anchor: 'middle', fill: C.bounce } ),
	] ) );
	d.add( group( 'ways', [
		arrow( x + 330, y + 300, x + 520, y + 300, { sw: 6, head: 22, stroke: C.bounce } ),
		arrow( x + 640, y + 450, x + 450, y + 450, { sw: 6, head: 22, stroke: C.dim } ),
	] ) );
	d.add( rect( px - cell / 2, py - cell / 2, cell, cell, { id: 'pixel', stroke: C.sun, sw: 5 } ) );

	// what the velocity buffer can hold for that pixel
	const rx = 1000;

	d.add( group( 'one', [
		text( rx, 380, 'two motions', { size: 34, weight: 700, fill: C.dim } ),
		arrow( rx, 440, rx + 160, 440, { sw: 6, head: 22, stroke: C.bounce } ), text( rx + 190, 452, 'the glass', { size: 30, fill: C.bounce } ),
		arrow( rx + 160, 510, rx, 510, { sw: 6, head: 22, stroke: C.dim } ), text( rx + 190, 522, 'the wall', { size: 30, fill: C.dim } ),
		text( rx, 610, [ 'room for ', [ 'one', C.sun ]], { size: 52, weight: 900 } ),
	] ) );

	// sparks, and the ghosts they leave when reprojected
	const sx = 1120, sy = 720, sparks = [[ 0, 0 ], [ 70, - 40 ], [ 140, 10 ], [ 210, - 30 ]];

	d.add( group( 'sparks', [ sparks.map( ( [ dx, dy ] ) => circle( sx + dx, sy + dy, 12, { fill: C.sun } ) ), text( sx + 250, sy + 10, 'sparks: no surface', { size: 30, fill: C.dim } ) ] ) );
	d.add( group( 'trail', [ 1, 2, 3, 4 ].map( ( k ) => sparks.map( ( [ dx, dy ] ) => circle( sx + dx - k * 22, sy + dy + k * 14, 12, { fill: C.sun, opacity: 0.5 - k * 0.1 } ) ) ) ) );
	d.add( text( 1824, 880, 'Engines take one of two ways', { id: 'two', size: 40, weight: 900, anchor: 'end' } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#wall', d.cue( 'A pane of glass' ) ).show( '#glass', d.cue( 'one surface in front' ) );
	tl.show( '#ways', d.cue( 'each moving its own way' ) );
	tl.show( '#pixel, #one', d.cue( 'only one motion vector' ) );
	tl.show( '#sparks', d.cue( 'Smoke and sparks' ) );
	tl.show( '#trail', d.cue( 'smear into ghosts' ), { stagger: 0.1 } );
	tl.show( '#two', d.cue( 'one of two ways' ), { x: 24 } );

}
