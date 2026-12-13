// Brute force supersampling: the screen next to the framebuffer of 8 by 8 samples per pixel, to scale. It is 64 screens of memory.

import { C, SAFE, arrow, group, path, rect, text } from '../shared/draw.js';
import { head } from './_alias.js';

export default function ( d ) {

	const { tl } = d, N = 8, WIDE = 1920, TALL = 1080;
	const scale = 1160 / ( N * WIDE ), w = WIDE * scale, h = TALL * scale; // the screen, in the frame
	const bx = SAFE.right - N * w, by = 225, sx = SAFE.x, sy = 420;
	const px = ( value ) => `${ value.toLocaleString( 'en-GB' ) } px wide`;

	d.add( head( 'head', 'Brute force' ) );

	d.add( group( 'screen', [
		rect( sx, sy, w, h, { fill: C.sun, 'fill-opacity': 0.25, stroke: C.sun, sw: 3 } ),
		text( sx, sy - 20, 'the screen', { size: 30, weight: 700, fill: C.sun } ),
		text( sx, sy + h + 44, px( WIDE ), { id: 'narrow', size: 30, mono: true } ),
	] ) );

	// the giant framebuffer: one screen of memory for each of the 8 by 8 samples

	d.add( group( 'giant', [
		rect( bx, by, N * w, N * h, { fill: C.panel, stroke: C.ink, sw: 3 } ),
		group( 'tiles', Array.from( { length: N * N }, ( _, k ) => rect( bx + ( k % N ) * w + 3, by + Math.floor( k / N ) * h + 3, w - 6, h - 6, { fill: C.warn, 'fill-opacity': k === 0 ? 0.7 : 0.25, stroke: C.warn, sw: 1.5, cls: 'tile' } ) ) ),
		group( 'wide', [
			path( `M ${ bx } ${ by - 12 } V ${ by - 28 } H ${ bx + N * w } V ${ by - 12 }`, { stroke: C.dim } ),
			rect( bx + N * w / 2 - 190, by - 48, 380, 40, { fill: C.ground } ),
			text( bx + N * w / 2, by - 16, px( N * WIDE ), { size: 30, mono: true, anchor: 'middle' } ),
		] ),
	] ) );

	d.add( rect( bx, by, N * w, N * h, { id: 'ghost', fill: C.ink, 'fill-opacity': 0.12, stroke: C.ink, sw: 6 } ) );
	d.add( arrow( bx - 30, sy + h / 2, sx + w + 30, sy + h / 2, { id: 'shrink', stroke: C.dim } ) );

	d.add( group( 'cost', [
		text( sx, 720, `${ N * N }×`, { size: 110, weight: 900, fill: C.warn, mono: true } ),
		text( sx, 770, 'the pixels, every frame', { size: 34, weight: 700, fill: C.warn } ),
	] ) );

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#screen', 0.5 );
	tl.show( '#giant', d.cue( 'a giant image' ), { scale: 0.6, duration: 0.5 } );

	const shrink = d.cue( 'shrink it' );

	tl.show( '#ghost', shrink, { duration: 0.1 } ).show( '#shrink', shrink );
	tl.to( '#ghost', { x: sx - bx, y: sy - by, scale: 1 / N, transformOrigin: '0% 0%', duration: 0.7, ease: 'power2.inOut' }, shrink + 0.05 ).hide( '#ghost', shrink + 0.75, { duration: 0.2 } );

	tl.show( '#tiles .tile', d.cue( 'Eight by eight' ), { stagger: 0.02, duration: 0.2 } );
	tl.show( '#narrow', d.cue( '1080p' ) );
	tl.show( '#wide', d.cue( 'fifteen thousand' ) );
	tl.show( '#cost', d.cue( 'sixty four times' ), { x: - 24 } );

}
