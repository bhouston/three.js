// One sample at the centre of a pixel: an edge across it is all or nothing, and on a grid of pixels that is a staircase.

import { C, arrow, group, line, rect, text } from '../shared/draw.js';
import { css, moved, sample } from '../shared/taa2d.js';
import { FOCUS, H, W, grid, head, pixel, scene } from './_alias.js';

export default function ( d ) {

	const { tl } = d, [ i, j ] = FOCUS, size = 480, nudge = 0.08;
	const p = pixel( 'p', 420, 290, size, FOCUS );

	// the edge a little to either side of the centre: what the one sample sees is what the pixel stores
	const inside = moved( scene, - nudge, 0 ), outside = moved( scene, nudge, 0 );
	const stored = ( of ) => css( sample( of, i + 0.5, j + 0.5 ).color );

	d.add( head( 'head', 'One sample per pixel' ) );

	d.add( group( 'zoom', [
		p.square(), p.shapes( inside ), p.frame(),
		p.dots( [[ 0.5, 0.5 ]], { id: 'centre', r: 15, fill: C.sun, stroke: C.ground, sw: 4 } ),
		text( 660, 826, 'the edge covers about half', { id: 'half', size: 30, fill: C.dim, anchor: 'middle' } ),
		group( 'out', [
			arrow( 940, 530, 1140, 530, { stroke: C.dim } ),
			text( 1330, 350, 'on screen', { size: 30, fill: C.dim, anchor: 'middle' } ),
			rect( 1180, 380, 300, 300, { fill: stored( outside ), stroke: C.dim, sw: 3 } ),
			rect( 1180, 380, 300, 300, { id: 'all', fill: stored( inside ), stroke: C.dim, sw: 3 } ),
			text( 1330, 746, 'all', { id: 'all-note', size: 44, weight: 900, anchor: 'middle' } ),
			text( 1330, 746, 'nothing', { id: 'nothing-note', size: 44, weight: 900, anchor: 'middle', fill: C.warn } ),
		] ),
	] ) );

	// the grid of pixels, each with its one sample

	const g = grid( 'grid', 504, 268, 76 );

	d.add( group( 'stair', [
		g.svg,
		Array.from( { length: W * H }, ( _, k ) => g.v.dot( k % W + 0.5, Math.floor( k / W ) + 0.5, { r: 4, fill: C.sun, stroke: C.ground, sw: 1.5 } ) ),
		line( 1450, 560, 1500, 560, { stroke: C.sun, sw: 4 } ), text( 1516, 570, 'the real edge', { size: 30, fill: C.sun } ),
	] ) );

	tl.show( '#head', d.cue( 'one question' ), { x: - 24 } );
	tl.show( '#centre', d.cue( 'exact centre' ), { scale: 0.2 } );
	tl.show( '#p-shapes', d.cue( 'the edge of a triangle' ), { x: size * 0.6, duration: 1 } );
	tl.show( '#half', d.cue( 'cuts across', 0.4 ) );
	tl.show( '#out', d.cue( 'all or nothing' ), { x: - 16 } );

	const flip = d.cue( 'or fully outside' );

	tl.to( '#p-shapes', { x: 2 * nudge * size, duration: 0.5, ease: 'power2.inOut' }, flip );
	tl.hide( '#all, #all-note', flip + 0.3, { duration: 0.2 } ).show( '#nothing-note', flip + 0.4, { duration: 0.2 } );

	const pull = d.cue( 'That is where' );

	tl.hide( '#zoom', pull - 0.3 );
	tl.show( '#stair', pull, { scale: 1.5, duration: 0.5 } );
	tl.show( '#grid-image .px', pull + 0.3, { stagger: 0.005, duration: 0.2 } );

}
