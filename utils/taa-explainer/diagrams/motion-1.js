// A history that is blended where it lies: the shape moves on and leaves a smear behind.

import { C, arrow, circle, group, rect, text } from '../shared/draw.js';
import { view } from '../shared/taa2d.js';
import { STEP, at, flag, head, run, scene } from './_motion.js';

export default function ( d ) {

	const { tl } = d;
	const W = 28, H = 10, FRAMES = 8, v = view( 120, 270, 60 );
	const images = run( W, H, FRAMES, false );

	d.add( head( 'head', 'Blending the history where it lies' ) );
	d.add( group( 'images', images.map( ( image, k ) => v.image( image, { id: `im${ k }` } ) ) ) );
	d.add( v.grid( W, H, { stroke: C.edge } ) );

	// where the shape is now, and where it was a frame before the last
	d.add( v.shapes( at( FRAMES - 1 ), { id: 'before', stroke: C.bounce, 'stroke-dasharray': '10 8' } ) );
	d.add( v.shapes( scene, { id: 'now' } ) );

	const top = v.Y( 0 ) + 44, travel = STEP * FRAMES;

	d.add( flag( v.X( 4.2 ), top, 'last frame\'s image', C.bounce, { id: 'old' } ) );
	d.add( flag( v.X( 4.2 + travel / 2 + 1.2 ), top, 'ghost', C.warn, { id: 'ghost' } ) );
	d.add( flag( v.X( 4.2 + travel + 1.6 ), top, 'this frame', C.sun, { id: 'new', drop: 0 } ) );

	// one pixel of this frame, and the point of the surface it shows, one frame ago
	const pi = 5 + travel, pj = 5, px = v.X( pi + 0.5 ), py = v.Y( pj + 0.5 ), qx = v.X( pi + 0.5 - STEP );

	d.add( group( 'pixel', rect( v.X( pi ), v.Y( pj ), 60, 60, { stroke: C.sun, sw: 5 } ) ) );
	d.add( group( 'ask', [
		arrow( px, py, qx + 14, py, { stroke: C.sun, sw: 5, head: 18 } ),
		circle( qx, py, 11, { fill: C.bounce, stroke: C.ground, sw: 3 } ),
		circle( qx, py - 78, 40, { fill: C.ground, stroke: C.sun, sw: 4 } ),
		text( qx, py - 58, '?', { size: 56, weight: 900, anchor: 'middle', fill: C.sun } ),
	] ) );

	// the timeline: the shape steps across while the words of the pan are said

	const pan = d.cue( 'the camera pans' ), smear = d.cue( 'smeared ghost' ), each = ( smear - pan ) / FRAMES;

	for ( let k = 1; k <= FRAMES; k ++ ) {

		const t = pan + ( k - 1 ) * each;

		tl.to( '#now', { x: STEP * k * v.cell, duration: Math.min( 0.25, each * 0.6 ), ease: 'power1.inOut' }, t );
		tl.show( `#im${ k }`, t + 0.05, { duration: 0.15 } );

	}

	tl.show( '#old', d.cue( 'last frame\'s image' ) );
	tl.show( '#new', d.cue( 'in the wrong place' ) );
	tl.show( '#ghost', smear, { scale: 0.7 } );

	const fix = d.cue( 'The fix is to ask' );

	tl.to( '#images', { opacity: 0.8, duration: 0.4 }, fix ).hide( '#old, #ghost', fix );
	tl.show( '#pixel', d.cue( 'for every pixel' ), { scale: 1.6 } );
	tl.show( '#before', d.cue( 'where was this' ) ).show( '#ask', d.cue( 'where was this', 0.2 ) );

}
