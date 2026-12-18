// One thermometer at the centre spot of a football field: right while the weather is the same everywhere, wrong where it changes.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d;
	const x = 96, y = 200, w = 1000, h = 648, m = w / 105, cx = x + w / 2, cy = y + h / 2; // a field of 105 by 68 metres
	const WARM = '#3d311e', COLD = '#244952', mark = { stroke: C.ink, sw: 3, 'stroke-opacity': 0.75 };

	// a box in front of a goal, `depth` by `width` metres, at the left ( side - 1 ) or the right ( 1 )
	const box = ( side, depth, width ) => rect( side < 0 ? x : x + w - depth * m, cy - width * m / 2, depth * m, width * m, mark );

	// the cold front: it stops ten metres short of the centre spot
	const front = [[ cx - 30, y ], [ cx - 170, y + h ]];

	d.add( group( 'field', [
		rect( x, y, w, h, { fill: WARM } ),
		'<clipPath id="pitch"><rect x="96" y="200" width="1000" height="648" /></clipPath>',
		group( undefined, group( 'cold', [
			polygon( [[ x - 40, y ], front[ 0 ], front[ 1 ], [ x - 40, y + h ]], { fill: COLD } ),
			line( ...front[ 0 ], ...front[ 1 ], { stroke: C.bounce, sw: 5 } ),
			text( x + 150, y + 92, 'cold', { size: 44, weight: 900, fill: C.bounce, anchor: 'middle' } ),
		] ), { 'clip-path': 'url(#pitch)' } ),
		text( x + w - 150, y + 92, 'warm', { id: 'warm', size: 44, weight: 900, fill: C.sun, anchor: 'middle' } ),
		rect( x, y, w, h, mark ), line( cx, y, cx, y + h, mark ), circle( cx, cy, 9.15 * m, { fill: 'none', ...mark } ),
		[ - 1, 1 ].map( ( side ) => [ box( side, 16.5, 40.3 ), box( side, 5.5, 18.3 ), circle( cx + side * ( w / 2 - 11 * m ), cy, 5, { fill: C.ink, 'fill-opacity': 0.75 } ) ] ),
	] ) );

	d.add( group( 'probe', [
		rect( cx - 13, cy - 128, 26, 124, { fill: C.ground, stroke: C.ink, sw: 4, rx: 13 } ),
		rect( cx - 5, cy - 84, 10, 80, { fill: C.sun, rx: 5 } ),
		circle( cx, cy, 22, { fill: C.sun, stroke: C.ink, sw: 4 } ),
	] ) );

	// what the one reading says about the whole field

	const rx = 1460, tick = 'M -30 2 L -10 22 L 30 -22', cross = 'M -24 -24 L 24 24 M 24 -24 L -24 24';
	const verdict = ( id, shape, color ) => group( id, [ circle( rx, 700, 62, { fill: 'none', stroke: color, sw: 6 } ), path( shape, { stroke: color, sw: 10, transform: `translate(${ rx } 700)` } ) ] );

	d.add( group( 'reading', [
		text( rx, 400, 'one reading', { size: 30, fill: C.dim, anchor: 'middle' } ),
		text( rx, 510, 'warm', { size: 110, weight: 900, fill: C.sun, anchor: 'middle' } ),
		text( rx, 570, 'the whole field', { size: 30, fill: C.dim, anchor: 'middle' } ),
	] ) );
	d.add( verdict( 'right', tick, C.good ), verdict( 'wrong', cross, C.warn ) );

	tl.show( '#field', 0.2, { duration: 0.5 } );
	tl.show( '#warm', d.cue( 'weather' ) );
	tl.show( '#probe', d.cue( 'one thermometer' ), { y: - 40 } );
	tl.show( '#reading', d.cue( 'at the centre spot' ), { x: - 16 } );
	tl.show( '#right', d.cue( 'Usually fine' ), { scale: 0.4 } );

	const change = d.cue( 'Wrong' );

	tl.show( '#cold', change, { x: - 480, duration: 0.9 } );
	tl.hide( '#right', change + 0.5, { duration: 0.2 } ).show( '#wrong', change + 0.6, { scale: 0.4 } );

}
