// The accumulated weight: the same pixel as acc-1. The share of each new frame is its weight over the total,
// so the history comes to rest on the true value. The meter is the total, with its caps.

import { C, SAFE, group, line, panel, rect, text } from '../shared/draw.js';
import { CAP, CAP_MOVING, N, curve, fixed, marker, plot, reveal, running } from './_acc.js';

export default function ( d ) {

	const { tl } = d;
	const X = 1130, Y = 165, BAR = X + 190, W = 460, at = ( weight ) => W * weight / CAP;

	d.add(
		plot( [ [ 'fixed weight', C.warn ], [ 'running average', C.good ] ] ),
		group( 'old', curve( fixed, 'fixed', { stroke: C.warn, sw: 4 } ), { opacity: 0.4 } ),
		curve( running, 'running', { stroke: C.good, sw: 6 } ),
		marker( 'hundred', 100, 'after 100 frames: 1%', C.good, 'end' ),
		text( SAFE.x, 232, [ 'share = ', [ 'weight', C.sun ], ' / ( ', [ 'accumulated', C.good ], ' + ', [ 'weight', C.sun ], ' )' ], { id: 'formula', size: 34, mono: true } ),
		text( SAFE.x, 290, 'a running average', { id: 'name', size: 30, weight: 700, fill: C.good } ),
		group( 'meter', [
			panel( X, Y, 1824 - X, 160, { title: 'accumulated weight, per pixel', accent: C.good } ),
			text( X + 28, Y + 124, '0', { id: 'total', size: 60, weight: 900, mono: true, fill: C.good } ),
			rect( BAR, Y + 84, W, 22, { fill: C.edge, rx: 4 } ),
			rect( BAR, Y + 84, 0, 22, { id: 'fill', fill: C.good, rx: 4 } ),
			line( BAR + W, Y + 76, BAR + W, Y + 114, { stroke: C.ink } ),
			text( BAR + W, Y + 66, `cap ${ CAP } at rest`, { id: 'rest', size: 24, anchor: 'end' } ),
			group( 'moving', [
				line( BAR + at( CAP_MOVING ), Y + 76, BAR + at( CAP_MOVING ), Y + 114, { stroke: C.sun } ),
				text( BAR + at( CAP_MOVING ) + 14, Y + 142, `cap ${ CAP_MOVING } in motion`, { size: 24, fill: C.sun } ),
			] ),
			text( BAR, Y + 142, '0 when rejected', { id: 'reset', size: 24, fill: C.warn } ),
		] ),
	);

	// the total follows the curve, frame by frame
	const total = ( weight, time, duration, ease = 'power2.inOut' ) => {

		tl.to( '#total', { textContent: weight, duration, ease, snap: { textContent: 1 } }, time );
		tl.to( '#fill', { attr: { width: + at( weight ).toFixed( 1 ) }, duration, ease }, time );

	};

	const start = d.cue( 'a true running average' ), length = d.cue( 'barely moves' ) + 0.8 - start;

	tl.show( '#meter', d.cue( 'one more number' ), { y: 12 } );
	tl.show( '#formula', d.cue( 'The share of the new frame' ), { y: 12 } );
	tl.show( '#name', start, { y: 12 } );
	reveal( tl, 'running', start, length );
	total( N, start, length, 'none' );
	tl.show( '#hundred', d.cue( 'a hundred frames' ) );

	tl.show( '#moving', d.cue( 'Under motion' ) );
	total( CAP_MOVING, d.cue( 'capped low' ), 0.6 );

	tl.hide( '#moving', d.cue( 'rejected' ), { duration: 0.2 } );
	tl.show( '#reset', d.cue( 'rejected' ) + 0.2 );
	tl.to( '#total', { fill: C.warn, duration: 0.3 }, d.cue( 'from zero' ) );
	total( 0, d.cue( 'from zero' ), 0.4 );

}
