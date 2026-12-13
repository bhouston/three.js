// The accumulation buffer: the image at its normal size, rendered sixteen times with the sample nudged, and the running average of the renders.

import { C, SAFE, arrow, group, text } from '../shared/draw.js';
import { average, gridPoints, render, view } from '../shared/taa2d.js';
import { H, W, head, scene } from './_alias.js';

export default function ( d ) {

	const { tl } = d, cell = 68, top = 290, a = view( 96, top, cell ), b = view( 1008, top, cell ), note = top + H * cell + 46;

	// the sixteen positions of ssaa-1, one per render, and the average after each
	const offsets = gridPoints( 4 ), frames = offsets.map( ( offset ) => render( scene, W, H, [ offset ] ) );
	const sums = frames.map( ( _, k ) => average( frames.slice( 0, k + 1 ) ) );

	const frame = ( v ) => [ v.grid( W, H, { stroke: C.edge } ), v.shapes( scene ) ];

	d.add( head( 'head', 'The accumulation buffer' ), head( 'year', '· 1990', { x: SAFE.x + 660, fill: C.dim } ) );
	d.add( text( SAFE.right, 230, 'one extra colour buffer', { id: 'memory', size: 40, weight: 900, fill: C.good, anchor: 'end' } ) );

	d.add( group( 'render', [
		a.image( render( scene, W, H ) ),
		frames.map( ( image, k ) => a.image( image, { id: `r${ k }` } ) ),
		frame( a ),
		group( 'jitter', Array.from( { length: W * H }, ( _, k ) => a.dot( k % W + 0.5, Math.floor( k / W ) + 0.5, { r: 5, fill: C.sun, stroke: C.ground, sw: 2 } ) ) ),
		text( a.X( W / 2 ), note, 'normal size', { id: 'size', size: 34, weight: 700, anchor: 'middle' } ),
		group( 'pass', [
			text( a.X( W / 2 ) - 30, note, 'render', { size: 34, weight: 700, anchor: 'end' } ),
			text( a.X( W / 2 ), note, '1', { id: 'n', size: 34, weight: 700, mono: true, fill: C.sun, anchor: 'middle' } ),
			text( a.X( W / 2 ) + 30, note, `of ${ offsets.length }`, { size: 34, weight: 700 } ),
		] ),
	] ) );

	d.add( group( 'buffer', [
		arrow( a.X( W ) + 16, a.Y( H / 2 ), b.X( 0 ) - 16, b.Y( H / 2 ), { stroke: C.dim } ),
		sums.map( ( image, k ) => b.image( image, { id: `s${ k }` } ) ),
		frame( b ),
		text( b.X( W / 2 ), note, 'the average so far', { id: 'so-far', size: 34, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( b.X( W / 2 ), note, `same as ${ offsets.length } samples per pixel`, { id: 'same', size: 34, weight: 700, anchor: 'middle', fill: C.good } ),
	] ) );

	tl.show( '#render', 0.2 );
	tl.show( '#head', d.cue( 'accumulation buffer' ), { x: - 24 } ).show( '#year', d.cue( 'around 1990' ) );
	tl.show( '#size', d.cue( 'Keep the image' ) );

	// the renders, evenly from "Render the scene" to "average the results"

	const first = d.cue( 'Render the scene' ), step = ( d.cue( 'the same answer' ) - 0.5 - first ) / ( offsets.length - 1 );

	tl.hide( '#size', first - 0.2, { duration: 0.2 } ).show( '#pass', first, { duration: 0.2 } ).show( '#buffer', first, { duration: 0.3 } );
	tl.count( '#n', first + step / 2, 1, offsets.length, { duration: step * ( offsets.length - 1 ), ease: 'none' } );

	offsets.forEach( ( [ ox, oy ], k ) => {

		const at = first + k * step;

		tl.to( '#jitter', { x: ( ox - 0.5 ) * cell, y: ( oy - 0.5 ) * cell, duration: Math.min( 0.15, step / 2 ), ease: 'power2.out' }, at );
		tl.show( `#r${ k }`, at, { duration: 0.1 } ).show( `#s${ k }`, at + 0.05, { duration: 0.1 } );

	} );

	tl.hide( '#so-far', d.cue( 'the same answer' ) - 0.2, { duration: 0.2 } ).show( '#same', d.cue( 'the same answer' ) );
	tl.show( '#memory', d.cue( 'one frame' ), { x: 24 } );

}
