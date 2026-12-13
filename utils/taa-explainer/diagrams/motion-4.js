// Reprojection: a pixel reads the history where its motion vector says it was, and the moving shape stays sharp.

import { C, SAFE, arrow, group, path, polygon, rect, text } from '../shared/draw.js';
import { DARK, blend, shifted, view } from '../shared/taa2d.js';
import { ALPHA, STEP, frame, head, run, scene, settled } from './_motion.js';

export default function ( d ) {

	const { tl } = d;
	const W = 17, H = 10, K = 2, cell = 49, top = 310;
	const left = view( SAFE.x, top, cell ), right = view( SAFE.right - W * cell, top, cell );
	const label = ( v, content, fill, id ) => text( v.X( 0 ), top - 20, content, { id, size: 30, weight: 700, fill } );

	d.add( head( 'head', 'Reprojection' ) );

	// the history and the new frame, and one pixel on the edge of the shape

	const history = settled( K - 1, W, H ), current = frame( K, W, H ), blended = blend( shifted( history, STEP, 0, DARK ), current, ALPHA );
	const pi = 6, pj = 4, cx = right.X( pi + 0.5 ), cy = right.Y( pj + 0.5 ), hx = left.X( pi - STEP + 0.5 );
	const curve = `M ${ cx - STEP * cell } ${ cy - 16 } Q ${ ( cx + hx ) / 2 - cell } ${ cy - 330 } ${ hx + 10 } ${ cy - 34 }`;

	d.add( group( 'one', [
		left.image( history ), left.grid( W, H, { stroke: C.edge } ), label( left, 'history', C.bounce ),
		right.image( current ), right.image( blended, { id: 'blended' } ), right.grid( W, H, { stroke: C.edge } ),
		label( right, 'this frame', C.sun, 'name' ), label( right, 'history + this frame', C.good, 'name-blended' ),
		rect( right.X( pi ), right.Y( pj ), cell, cell, { id: 'pixel', stroke: C.sun, sw: 5 } ),
		arrow( cx - STEP * cell, cy, cx - 6, cy, { id: 'vector', stroke: C.violet, sw: 6, head: 20 } ),
		group( 'back', [
			path( curve, { stroke: C.ground, sw: 12 } ), path( curve, { id: 'curve', stroke: C.bounce, sw: 5, draw: true } ),
		] ),
		group( 'read', [
			polygon( [[ hx, cy - 22 ], [ hx - 4, cy - 50 ], [ hx + 22, cy - 40 ]], { fill: C.bounce, stroke: C.ground, sw: 2 } ),
			rect( left.X( pi - STEP ), left.Y( pj ), cell, cell, { stroke: C.bounce, sw: 5 } ),
		] ),
	] ) );

	// blended where it lies and reprojected, over the same frames of motion

	const FRAMES = 4, blind = run( W, H, FRAMES, false ), tracked = run( W, H, FRAMES, true );
	const side = ( v, images, id, name, fill ) => [
		images.map( ( image, k ) => v.image( image, { cls: `f${ k }` } ) ), v.grid( W, H, { stroke: C.edge } ),
		v.shapes( scene, { cls: 'now', sw: 2 } ), label( v, name, fill, id ),
	];

	d.add( group( 'two', [
		side( left, blind, 'name-blind', 'blended where it lies', C.warn ), side( right, tracked, 'name-tracked', 'reprojected', C.good ),
		text( SAFE.cx, top + H * cell + 50, 'previous position = current position − motion', { id: 'mount', size: 30, fill: C.dim, anchor: 'middle' } ),
	] ) );

	// the timeline

	tl.show( '#pixel', d.cue( 'for each pixel' ), { scale: 1.6 } );
	tl.show( '#vector', d.cue( 'follow its arrow' ) );

	const back = d.cue( 'backwards' );

	tl.show( '#back', back, { duration: 0.1 } ).draw( '#curve', back, { duration: 0.7 } ).show( '#read', back + 0.6, { duration: 0.2 } );
	tl.pulse( '#read', d.cue( 'read the history' ) );
	tl.show( '#blended, #name-blended', d.cue( 'and blend' ) ).hide( '#name', d.cue( 'and blend' ) );
	tl.show( '#head', 0.2, { x: - 24 } );

	const mount = d.cue( 'If a point moved' ), each = ( d.duration - 0.8 - mount - 0.8 ) / ( FRAMES - 1 );

	tl.hide( '#one', mount - 0.4 ).show( '#two', mount );

	for ( let k = 1; k <= FRAMES; k ++ ) {

		const t = mount + 0.8 + ( k - 1 ) * each;

		tl.to( '#two .now', { x: STEP * k * cell, duration: 0.25, ease: 'power1.inOut' }, t );
		tl.show( `#two .f${ k }`, t + 0.05, { duration: 0.15 } );

	}

	tl.show( '#mount', d.cue( 'two pixels to the left' ) );

}
