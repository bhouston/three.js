// Twelve frames of reuse over time: the sample each pixel holds, and the light it computes from it.

import { C, SAFE, group, text } from '../shared/draw.js';
import { isPatch, run } from '../shared/flat.js';
import { play, ray, room, row, spread, values } from './_room.js';

export default function ( d ) {

	const FRAMES = 12, frames = run( { frames: FRAMES, temporal: true, seed: 5 } ), start = d.cue( 'Watch the row' );
	const times = [ 0.2, ...spread( start + 1, d.cue( 'After a dozen frames' ), FRAMES - 1 ) ];

	d.add( room() );

	play( d, frames.map( ( frame, f ) => [
		// the ones that found the patch are drawn last, over the others
		[ false, true ].map( ( hit ) => frame.map( ( pixel ) => pixel === null || isPatch( pixel.kept.point ) !== hit ? '' : ray( pixel.x, pixel.kept.point, hit ? { opacity: 0.85, sw: 3 } : { opacity: 0.4 } ) ) ),
		row( 716, values( frame ), { h: 70 } ),
		text( SAFE.right - 54, 850, `frame ${ f + 1 }`, { size: 44, weight: 900, anchor: 'end', mono: true, fill: C.sun } ),
	] ), times, { id: 'f' } );

	d.add( group( 'names', text( SAFE.x + 54, 840, 'the light each pixel computes', { size: 30, fill: C.dim } ) ) );

}
