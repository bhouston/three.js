// Supersampling: sixteen samples in the pixel of alias-1, averaged, and the grid of pixels with one sample and with sixteen.

import { C, arrow, group, rect, text } from '../shared/draw.js';
import { css, gridPoints, render, sample } from '../shared/taa2d.js';
import { FOCUS, H, W, grid, head, pixel, scene } from './_alias.js';

export default function ( d ) {

	const { tl } = d, [ i, j ] = FOCUS, offsets = gridPoints( 4 );
	const p = pixel( 'p', 420, 290, 480, FOCUS );

	const hit = offsets.map( ( [ ox, oy ] ) => sample( scene, i + ox, j + oy ).shape === 0 ), count = hit.filter( Boolean ).length;
	const one = render( scene, W, H )[ j ][ i ], many = render( scene, W, H, offsets )[ j ][ i ];

	d.add( head( 'head', 'More samples, averaged' ) );

	d.add( group( 'zoom', [
		p.square(), p.shapes( scene ), p.frame(),
		p.dots( [[ 0.5, 0.5 ]], { id: 'centre', r: 15, fill: C.sun, stroke: C.ground, sw: 4 } ),
		p.dots( offsets, { id: 'samples', r: 13, mark: ( k ) => hit[ k ] ? 'in' : 'off' } ),
		text( 660, 826, [[ `${ count } of ${ offsets.length }`, C.sun ], ' inside the triangle' ], { id: 'count', size: 30, weight: 700, anchor: 'middle' } ),
		arrow( 940, 530, 1140, 530, { stroke: C.dim } ),
		text( 1330, 350, 'on screen', { size: 30, fill: C.dim, anchor: 'middle' } ),
		rect( 1180, 380, 300, 300, { fill: css( one ), stroke: C.dim, sw: 3 } ),
		rect( 1180, 380, 300, 300, { id: 'average', fill: css( many ), stroke: C.dim, sw: 3 } ),
		text( 1330, 746, 'all', { id: 'all-note', size: 44, weight: 900, anchor: 'middle' } ),
		text( 1330, 746, 'half', { id: 'half-note', size: 44, weight: 900, anchor: 'middle', fill: C.good } ),
	] ) );

	// the same grid of pixels, with one sample and with sixteen

	const a = grid( 'a', 96, 290, 68 ), b = grid( 'b', 1008, 290, 68, offsets );

	d.add( group( 'versus', [
		a.svg, b.svg,
		text( 96 + W * 34, 290 + H * 68 + 46, '1 sample', { size: 34, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( 1008 + W * 34, 290 + H * 68 + 46, '16 samples', { size: 34, weight: 700, anchor: 'middle', fill: C.good } ),
	] ) );

	const more = d.cue( 'take more samples' );

	tl.show( '#head', more, { x: - 24 } );
	tl.hide( '#centre', more ).show( '#samples .dot', more + 0.1, { stagger: 0.05, duration: 0.25, scale: 0.2 } );
	tl.to( '#samples .in', { fill: C.sun, duration: 0.3 }, d.cue( 'average them' ) ).to( '#samples .off', { opacity: 0.45, duration: 0.3 }, d.cue( 'average them' ) );
	tl.show( '#count', d.cue( 'With sixteen samples' ) );
	tl.show( '#average, #half-note', d.cue( 'comes out half shaded' ) ).hide( '#all-note', d.cue( 'comes out half shaded' ), { duration: 0.2 } );

	const compare = d.cue( 'Compare the same' );

	tl.hide( '#zoom', compare - 0.3 );
	tl.show( '#versus', compare, { duration: 0.3 } );
	tl.show( '#a-image .px, #b-image .px', compare + 0.1, { stagger: 0.003, duration: 0.2 } );

}
