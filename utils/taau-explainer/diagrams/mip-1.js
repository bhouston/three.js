// The mip the GPU picks is the one whose texels are the size of the pixel it renders: at half resolution, one coarser.

import { C, line, rect, text } from '../shared/draw.js';
import { chain } from './_mip.js';

const SIZE = 440, GAP = 100, X = ( 1920 - 3 * SIZE - 2 * GAP ) / 2, Y = 250;

export default function ( d ) {

	const mips = chain( X, Y, SIZE, GAP ), t = mips.texel( 0 );

	// the pixel being rendered, laid on the texture: a texel of mip 0 at full resolution, two by two of them at half
	const fx = X + 2 * t, fy = Y + 2 * t;

	d.add(
		mips.svg,
		rect( fx, fy, t, t, { id: 'pixel', stroke: C.sun, sw: 7, fill: C.sun, 'fill-opacity': 0.25 } ),
		rect( mips.x( 1 ) + 2 * t, fy, 2 * t, 2 * t, { id: 'pixel1', stroke: C.sun, sw: 7, fill: C.sun, 'fill-opacity': 0.25 } ),
		line( fx + t / 2, fy - 6, fx + t / 2, Y - 34, { id: 'lead', stroke: C.sun, sw: 3 } ),
		text( X, Y - 46, 'one pixel at full resolution', { id: 'full', size: 30, weight: 700, fill: C.sun } ),
		text( X, Y - 46, [ 'one pixel at half resolution: ', [ '2× as large', C.ink ] ], { id: 'half', size: 30, weight: 700, fill: C.sun } ),
		text( X + SIZE / 2, Y + SIZE + 92, 'what the output can show', { id: 'want', size: 28, weight: 700, anchor: 'middle', fill: C.good } ),
		text( mips.x( 1 ) + SIZE / 2, Y + SIZE + 92, 'picked: one level blurrier', { id: 'got', size: 28, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( 960, 866, 'accumulation cannot bring it back', { id: 'never', size: 44, weight: 900, anchor: 'middle', fill: C.warn } ),
	);

	const { tl } = d, grow = d.cue( 'twice as large' ), pick = d.cue( 'so it picks' );

	tl.show( '#mip0, #mip1, #mip2', 0.3, { stagger: 0.25, y: 16 } );
	tl.show( '#pixel, #lead, #full, #sel', d.cue( 'from the size of the pixels' ) );

	tl.to( '#pixel', { attr: { width: 2 * t, height: 2 * t }, duration: 0.7, ease: 'power2.inOut' }, grow );
	tl.to( '#lead', { x: t / 2, duration: 0.7, ease: 'power2.inOut' }, grow );
	tl.hide( '#full', grow );
	tl.show( '#half', grow + 0.3 );

	tl.to( '#sel', { x: mips.step, stroke: C.warn, duration: 0.7, ease: 'power2.inOut' }, pick );
	tl.show( '#pixel1, #got', pick + 0.6 );
	tl.show( '#want', d.cue( 'than the output can show' ) );
	tl.show( '#never', d.cue( 'it cannot bring back' ), { y: 16 } );

}
