// One jittered render per frame: the sixteen samples of the accumulation buffer, taken one frame after the other.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { H, JITTER, W, accum, frames, picture, pixel, steps } from './_taa.js';

export default function ( d ) {

	const { tl } = d, count = JITTER.length;

	// the frames in time, each a jittered render

	const pitch = SAFE.w / count, small = 7.5, tw = W * small, th = H * small, tx = ( k ) => SAFE.x + k * pitch + ( pitch - tw ) / 2, ty = 180;

	d.add( group( 'slots', frames.map( ( _, k ) => group( null, [
		rect( tx( k ), ty, tw, th, { stroke: C.faint, sw: 2 } ),
		text( tx( k ) + tw / 2, ty + th + 32, String( k + 1 ), { size: 24, anchor: 'middle', fill: C.dim, mono: true } ),
	], { cls: 'slot' } ) ) ) );

	d.add( frames.map( ( image, k ) => picture( tx( k ), ty, small, image, { id: `t-${ k }` } ) ) );
	d.add( rect( tx( 0 ), ty, tw, th, { id: 'now', stroke: C.sun, sw: 4 } ) );

	// where the sample of this frame is in a pixel, and the average of the frames so far

	const size = 400, cell = 44, w = W * cell, top = 332, px = 341, ix = SAFE.right - 245 - w, mid = ( px + size + ix ) / 2;

	d.add( pixel( px, top, size, JITTER, { id: 'px', r: 14 } ) );
	d.add( text( px + size / 2, top + size + 42, 'the nudge, inside one pixel', { id: 'px-note', size: 26, anchor: 'middle', fill: C.dim } ) );

	d.add( group( 'frame', [
		text( mid, top + 140, 'frame', { size: 30, anchor: 'middle', fill: C.dim } ),
		text( mid, top + 240, '1', { id: 'n', size: 96, weight: 900, anchor: 'middle', fill: C.sun, mono: true } ),
		text( mid, top + 290, 'of 16', { size: 30, anchor: 'middle', fill: C.dim } ),
	] ) );

	d.add( steps( ix, top, cell, accum, 'acc', { stroke: C.bounce, sw: 3 } ) );
	d.add( text( ix + w / 2, top + size + 42, 'average so far', { id: 'acc-note', size: 26, anchor: 'middle', fill: C.dim } ) );

	d.add(
		text( SAFE.cx - 120, 856, 'Temporal anti-aliasing:', { id: 'name', size: 44, weight: 900, anchor: 'end' } ),
		text( SAFE.cx - 96, 856, 'supersampling, spread over time', { id: 'means', size: 44, weight: 900, fill: C.sun } ),
	);

	// the timeline: the first two frames as they are said, and the rest up to "all sixteen samples"

	const rest = d.cue( 'After sixteen frames' ), done = d.cue( 'all sixteen samples' );
	const at = ( k ) => k === 0 ? d.cue( 'Frame one' ) : k === 1 ? d.cue( 'frame two' ) : rest + ( done - rest ) * ( k - 2 ) / ( count - 3 );

	tl.show( '#slots .slot', 0.2, { stagger: 0.05, duration: 0.3 } );
	tl.show( '#px, #px-note', d.cue( 'one nudge' ) );
	tl.show( '#frame, #acc, #acc-note, #now', at( 0 ) );

	for ( let k = 0; k < count; k ++ ) {

		const t = at( k );

		tl.show( `#t-${ k }`, t, { duration: 0.15 } ).show( `#px-d${ k }`, t, { duration: 0.2, scale: 2.5 } ).show( `#acc-${ k }`, t, { duration: 0.2 } );

		if ( k > 0 ) tl.to( '#now', { x: k * pitch, duration: 0.12 }, t ).to( `#px-d${ k - 1 }`, { fill: C.dim, duration: 0.2 }, t ).set( '#n', { textContent: String( k + 1 ) }, t );

	}

	tl.show( '#name', d.cue( 'That is temporal' ), { x: - 24 } );
	tl.show( '#means', d.cue( 'supersampling, spread' ), { x: - 24 } );

}
