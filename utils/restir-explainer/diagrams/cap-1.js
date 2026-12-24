// The count of a reservoir against the one new ray of a frame, then the renderer while the sun turns, 1.5 s into both shots.

import { C, group, rect, text } from '../shared/draw.js';
import { RAW } from './_clips.js';

export default function ( d ) {

	const move = Math.max( 0, d.cue( 'Here the sun moves' ) - 1.5 );

	d.wipes( [
		{ shot: 's-nocap', label: 'The count keeps growing', fill: C.warn, at: move },
		{ shot: 's-cap', label: 'The count is capped', fill: C.good, at: d.cue( 'So we cap the count' ) },
	], { note: RAW, sync: false } );

	d.add( group( 'board', [
		rect( 0, 0, 1920, 1080, { fill: C.ground } ),
		text( 260, 330, 'what the pixel already holds', { size: 40, weight: 700, fill: C.sun } ),
		rect( 260, 360, 1400, 110, { id: 'old', fill: C.sun, rx: 12 } ),
		text( 300, 436, '1', { id: 'count', size: 64, weight: 900, mono: true, fill: C.ground } ),
		text( 260, 610, 'one new ray', { size: 40, weight: 700, fill: C.bounce } ),
		rect( 260, 640, 1400, 110, { id: 'new', fill: C.bounce, rx: 12 } ),
	] ) );

	const grow = d.cue( 'If it keeps growing' );

	d.tl.count( '#count', grow, 1, 300, { duration: 2.6, ease: 'power1.in' } );
	d.tl.fromTo( '#new', { scaleX: 1, transformOrigin: '0% 50%' }, { scaleX: 0.0035, duration: 2.6, ease: 'power3.out' }, grow );
	d.tl.hide( '#board', move );

}
