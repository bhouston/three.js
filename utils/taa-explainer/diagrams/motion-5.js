// The jitter stays out of the motion vectors: with it in them, reprojection follows the jitter and undoes it.

import { C, SAFE, arrow, circle, group, line, rect, text } from '../shared/draw.js';
import { render, view } from '../shared/taa2d.js';
import { JITTER, head, scene } from './_motion.js';

export default function ( d ) {

	const { tl } = d;
	const S = 400, top = 370, W = 9, H = 10, cell = S / H;

	d.add( head( 'head', '1 · Velocities without the jitter' ) );

	// One pixel, large, with the samples of sixteen frames in it, and what those frames add up to beside it.
	function block( id, x, title, fill, image, note ) {

		const cx = x + S / 2, cy = top + S / 2, v = view( x + S + 56, top, cell );
		const dots = JITTER.map( ( [ jx, jy ], i ) => ( { x: x + jx * S, y: top + jy * S, i } ) );

		d.add( group( id, [
			text( x, top - 26, title, { size: 34, weight: 700, fill } ),
			rect( x, top, S, S, { fill: C.panel, stroke: C.dim, sw: 3 } ),
			text( x + 14, top + S - 16, 'one pixel', { size: 24, fill: C.dim } ),
			group( `${ id }-leaks`, dots.map( ( dot ) => line( cx, cy, dot.x, dot.y, { stroke: C.warn, sw: 3, cls: 'leak' } ) ) ),
			group( `${ id }-vector`, [
				arrow( cx, cy, cx + 170, cy, { stroke: C.violet, sw: 6, head: 20 } ),
				text( cx + 20, cy - 18, 'motion vector', { size: 24, weight: 700, fill: C.violet } ),
			] ),
			circle( cx, cy, 9, { fill: C.ground, stroke: C.ink, sw: 3 } ),
			group( `${ id }-dots`, dots.map( ( dot ) => circle( dot.x, dot.y, 10, { id: `${ id }${ dot.i }`, fill: C.sun, stroke: C.ground, sw: 2, cls: 'dot' } ) ) ),
			group( `${ id }-result`, [
				v.image( image ), v.grid( W, H, { stroke: C.edge } ),
				text( v.X( W / 2 ), top + S + 44, note, { size: 30, weight: 700, fill, anchor: 'middle' } ),
			] ),
		] ) );

		return { cx, cy, dots };

	}

	const half = ( SAFE.w - 96 ) / 2, width = S + 56 + W * cell, inset = ( half - width ) / 2;

	block( 'a', SAFE.x + inset, 'vector from the centre', C.good, render( scene, W, H, JITTER ), 'every sample counts' );

	const b = block( 'b', SAFE.x + half + 96 + inset, 'vector with the jitter in it', C.warn, render( scene, W, H ), 'one sample, repeated' );

	// the timeline

	tl.show( '#head', d.cue( 'First' ), { x: - 24 } );
	tl.show( '#a', d.cue( 'the velocities are computed' ) );
	tl.show( '#a-dots .dot', d.cue( 'The jitter is meant' ), { duration: 0.25, stagger: 0.12, scale: 0.3 } );
	tl.show( '#a-result', d.cue( 'inside the pixel' ) );
	tl.set( '#a-leaks', { opacity: 0 }, 0 );

	const leak = d.cue( 'if it leaked' ), cancel = d.cue( 'reprojection would' );

	tl.show( '#b', leak );
	tl.show( '#b-leaks .leak', leak + 0.4, { duration: 0.2, stagger: 0.04 } );
	tl.show( '#b-result', d.cue( 'cancel it out' ) );

	// reprojection takes the offsets back out: every sample of the history lands on the one of this frame
	for ( const dot of b.dots ) tl.to( `#b${ dot.i }`, { x: b.cx - dot.x, y: b.cy - dot.y, duration: 0.7, ease: 'power2.inOut' }, cancel );

	tl.hide( '#b-leaks', cancel + 0.2, { duration: 0.5 } );

}
