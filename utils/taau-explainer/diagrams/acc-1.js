// The fixed weight: one pixel on a thin line with the camera still. Every new frame takes the same tenth of the
// history, after two frames or after a hundred, so the pixel never comes to rest.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { ALPHA, N, curve, fixed, fx, fy, marker, plot, reveal } from './_acc.js';

export default function ( d ) {

	const { tl } = d, percent = `${ ALPHA * 100 }%`;
	const lo = Math.min( ...fixed.slice( 20 ) ), hi = Math.max( ...fixed.slice( 20 ) );

	d.add(
		plot( [ [ 'fixed weight', C.warn ] ] ),
		// what the history keeps moving between
		group( 'band', [
			rect( fx( 20 ), fy( hi ), fx( N ) - fx( 20 ), fy( lo ) - fy( hi ), { fill: C.warn, 'fill-opacity': 0.12 } ),
			text( fx( N ) + 20, fy( hi ) + 22, 'never settles', { size: 26, weight: 700, fill: C.warn } ),
		] ),
		curve( fixed, 'fixed', { stroke: C.warn } ),
		marker( 'two', 2, `after 2 frames: ${ percent }`, C.ink ),
		marker( 'hundred', 100, `after 100 frames: ${ percent }`, C.ink, 'end' ),
		text( SAFE.x, 232, [ 'history = mix( history, current, ', [ ALPHA, C.warn ], ' )' ], { id: 'formula', size: 34, mono: true } ),
		text( SAFE.x, 290, [ 'share of the new frame: ', [ `always ${ percent }`, C.warn ] ], { id: 'share', size: 30, weight: 700 } ),
	);

	const start = d.cue( 'fixed weight' ), end = d.cue( 'never quite settles' ) + 1.2;

	tl.show( '.s', 0.3, { duration: 0.2, stagger: ( start + 1 ) / N } );
	tl.show( '#formula', start, { y: 12 } );
	reveal( tl, 'fixed', start + 0.3, end - start - 0.3 );
	tl.show( '#two', d.cue( 'two frames' ) );
	tl.show( '#hundred', d.cue( 'a hundred' ) );
	tl.show( '#share', d.cue( 'the same share' ), { y: 12 } );
	tl.show( '#band', d.cue( 'never quite settles' ) );
	tl.pulse( '#band text', d.cue( 'flickering' ), { amount: 1.08 } );

}
