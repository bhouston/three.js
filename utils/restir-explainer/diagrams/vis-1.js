// A sample that the neighbor can see and this pixel can not, and what the check does to the light behind the block.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';
import { BLOCK, ROOM } from '../shared/flat.js';
import { axes, curve, curves, truth } from './_curve.js';
import { ray, room } from './_room.js';

export default function ( d ) {

	const y = ROOM.floor, neighbor = 590, me = 850, point = { x: ROOM.right, y: 375 };
	const chart = d.cue( 'Without that ray' );

	d.add(
		group( 'scene', [
			room(),
			group( 'neighbor', [ ray( neighbor, point, { stroke: C.bounce, sw: 5 } ), circle( neighbor, y, 14, { fill: C.bounce } ), text( neighbor, y + 60, 'neighbor', { size: 36, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
			group( 'me', [ circle( me, y, 14, { fill: C.sun } ), text( me, y + 60, 'me', { size: 36, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
			group( 'wish', line( me, y, point.x, point.y, { stroke: C.sun, sw: 4, dash: '14 12', opacity: 0.6 } ) ),
			group( 'blocked', [ rect( BLOCK.x0, BLOCK.y, BLOCK.x1 - BLOCK.x0, y - BLOCK.y, { fill: C.warn, 'fill-opacity': 0.55 } ), path( 'M 975 545 l 50 -50 m -50 0 l 50 50', { stroke: C.warn, sw: 10 } ), text( 940, 535, 'shadow ray: blocked', { size: 38, anchor: 'end', weight: 700, fill: C.warn } ) ] ),
		] ),
		group( 'chart', [ rect( 0, 150, 1920, 760, { fill: C.ground } ), axes(), curve( truth, { stroke: '#aab2bb', sw: 16, opacity: 0.6 } ), text( 170, 240, 'the right answer', { size: 40, weight: 700, fill: '#aab2bb' } ), text( BLOCK.x0 - 170, 890, 'shadow', { size: 30, weight: 700, anchor: 'middle', fill: C.ink } ) ] ),
		group( 'leak', [ curve( curves.leak, { stroke: C.warn } ), text( 170, 300, 'no check: light leaks in', { size: 40, weight: 700, fill: C.warn } ) ] ),
		group( 'dark', [ curve( curves.checked, { stroke: C.bounce } ), text( 170, 360, 'checked at the end only: a little too dark', { size: 40, weight: 700, fill: C.bounce } ) ] ),
	);

	d.tl.show( '#neighbor', d.cue( 'My neighbor can see' ) ).show( '#me, #wish', d.cue( 'but for me' ) ).show( '#blocked', d.cue( 'If it\'s blocked' ) );
	d.tl.hide( '#scene', chart - 0.2 ).show( '#chart', chart ).show( '#leak', chart + 0.6 ).to( '#leak', { opacity: 0.25, duration: 0.4 }, d.cue( 'So many real-time' ) ).show( '#dark', d.cue( 'So many real-time' ) );

}
