// Every pixel traces one ray. Those that find the patch are far too bright, and the rest too dark.

import { C, SAFE, group, text } from '../shared/draw.js';
import { PATCH, PIXELS, WINDOW, covered, isPatch, pixelX, reference, run } from '../shared/flat.js';
import { ray, room, row, values } from './_room.js';

export default function ( d ) {

	const [ frame ] = run( { seed: 25 } );
	const hits = frame.map( ( pixel ) => pixel !== null && isPatch( pixel.fresh.point ) );
	const truth = Array.from( { length: PIXELS }, ( _, i ) => covered( i ) ? null : reference( pixelX( i ) ) );

	d.add(
		room(),
		group( 'misses', frame.map( ( pixel, i ) => pixel === null || hits[ i ] ? '' : ray( pixel.x, pixel.fresh.point, { cls: 'miss' } ) ) ),
		group( 'hits', frame.map( ( pixel, i ) => hits[ i ] ? ray( pixel.x, pixel.fresh.point ) : '' ) ),
		text( WINDOW.x + 28, WINDOW.y1 + 48, 'window', { id: 'window', size: 30, fill: C.dim } ),
		text( PATCH.x - 28, PATCH.y0 - 24, 'sunlit patch', { id: 'lit', size: 32, weight: 700, anchor: 'end', fill: C.sun } ),
		row( 716, values( frame ), { id: 'one' } ),
		text( SAFE.x + 54, 796, 'one ray per pixel', { id: 'one-name', size: 28, fill: C.dim } ),
		row( 812, truth, { id: 'truth' } ),
		text( SAFE.x + 54, 892, 'the right answer', { id: 'truth-name', size: 28, fill: C.dim } ),
	);

	d.tl.show( '#beam', d.cue( 'A low sun' ), { duration: 1 } ).show( '#window', d.cue( 'a small window' ) ).show( '#patch, #lit', d.cue( 'lands on one patch' ) );
	d.tl.show( '.miss', d.cue( 'Most rays miss' ), { stagger: 0.02 } ).show( '#hits', d.cue( 'Now and then a ray hits' ) );
	d.tl.show( '#one, #one-name', d.cue( 'So one pixel is' ) - 0.2 ).show( '#truth, #truth-name', d.cue( 'That is the noise' ) - 0.4 );

}
