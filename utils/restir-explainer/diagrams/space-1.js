// One step of reuse across space, after a few frames: what the pixels held, who they asked, and what they hold then.

import { C, SAFE, circle, group, path, text } from '../shared/draw.js';
import { ROOM, isPatch, light, pixelX, run } from '../shared/flat.js';
import { ray, room, row, values } from './_room.js';

export default function ( d ) {

	const options = { frames: 2, temporal: true, radius: 8, neighbors: 4, seed: 39 };
	const after = run( { ...options, spatial: true } ).at( - 1 );
	const rays = ( frame, key ) => [ false, true ].map( ( hit ) => frame.map( ( pixel ) => pixel === null || isPatch( pixel[ key ].point ) !== hit ? '' : ray( pixel.x, pixel[ key ].point, hit ? { opacity: 0.85, sw: 3 } : { opacity: 0.35 } ) ) );

	// a pixel that had nothing, and gets the patch from a neighbor
	const lucky = after.findIndex( ( pixel, i ) => i > 34 && pixel && ! isPatch( after[ i ].kept.point ) && isPatch( pixel.final.point ) && pixel.from.length > 2 );
	const { from } = after[ lucky ], x = pixelX( lucky ), y = ROOM.floor;

	d.add(
		room(),
		group( 'before', [ rays( after, 'kept' ), row( 716, after.map( ( pixel ) => pixel === null ? null : light( pixel.x, pixel.kept ) ), { h: 70 } ) ] ),
		group( 'after', [ rays( after, 'final' ), row( 716, values( after ), { h: 70 } ) ] ),
		group( 'ask', [
			from.map( ( j ) => path( `M ${ pixelX( j ) } ${ y - 12 } Q ${ ( pixelX( j ) + x ) / 2 } ${ y - 40 - Math.abs( pixelX( j ) - x ) * 0.5 } ${ x } ${ y - 14 }`, { stroke: C.good, sw: 5 } ) ),
			from.map( ( j ) => circle( pixelX( j ), y - 6, 9, { fill: C.good } ) ),
			circle( x, y - 6, 14, { fill: C.ink } ),
		] ),
		text( SAFE.x + 54, 840, 'reuse over time', { id: 'n0', size: 34, weight: 700, fill: C.sun } ),
		text( SAFE.x + 54, 840, '+ reuse across space', { id: 'n1', size: 34, weight: 700, fill: C.good } ),
	);

	const merged = d.cue( 'Now it\'s enough' );

	d.tl.show( '#ask', d.cue( 'Each pixel picks' ) ).hide( '#ask, #before, #n0', merged + 0.4 ).show( '#after', merged + 0.4 ).show( '#n1', merged + 0.9 );

}
