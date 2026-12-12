// A disocclusion: the wall that appears behind a walking figure has no history of its own, and blending what is there leaves a trail.

import { C, group, rect, tag, text } from '../shared/draw.js';
import { css, view } from '../shared/taa2d.js';
import { H, NOW, SKIN, STEP, W, head, marks, outlineAt, pixels, run } from './_ghost.js';

export default function ( d ) {

	const { tl } = d;
	const FRAMES = 7, v = view( 120, 270, 60 ), walk = run( { frames: FRAMES } ), now = walk[ NOW ];
	const strip = pixels( now.stale );

	d.add( head( 'head', 'Someone walks past a wall' ) );
	d.add( head( 'name', 'Disocclusion' ), head( 'result', '→ ghosting', { fill: C.warn, x: 452 } ) );

	// the walk as it is rendered, and then as the history blends it
	d.add( group( 'images', [
		walk.slice( 0, NOW + 1 ).map( ( step, k ) => v.image( step.frame, { id: `plain${ k }` } ) ),
		walk.slice( NOW ).map( ( step, k ) => v.image( step.image, { id: `taa${ NOW + k }` } ) ),
	] ) );
	d.add( v.grid( W, H, { stroke: C.edge } ) );

	// the wall that the figure uncovered, and what the history holds there: the figure of a frame ago
	d.add( group( 'stale', [
		strip.map( ( [ i, j ] ) => rect( v.X( i ), v.Y( j ), 60, 60, { fill: css( SKIN ) } ) ),
		marks( v, strip, { stroke: C.bounce, fillOpacity: 0 } ),
	] ) );
	d.add( marks( v, strip, { id: 'strip' } ) );
	d.add( v.shapes( outlineAt( NOW - 1 ), { id: 'before', stroke: C.bounce, 'stroke-dasharray': '10 8' } ) );
	d.add( v.shapes( outlineAt( 0 ), { id: 'now' } ) );

	const tx = v.X( strip[ 0 ][ 0 ] ) - 24, ty = v.Y( 6 ) + 2;

	d.add( tag( tx, ty, 'hidden a frame ago', { id: 'hidden', anchor: 'end', fill: C.warn } ) );
	d.add( tag( tx, ty, 'history: the character', { id: 'holds', anchor: 'end', fill: C.bounce } ) );

	// the two defences, to be filled by what follows
	const slot = ( id, x, label ) => group( id, [
		rect( x, 832, 820, 56, { stroke: C.dim, sw: 2, dash: '10 8', rx: 10 } ),
		text( x + 410, 870, label, { size: 30, weight: 700, anchor: 'middle', fill: C.dim } ),
	] );

	d.add( slot( 'slot1', 120, '1 · Geometry check' ), slot( 'slot2', 980, '2 · Neighbourhood clamping' ) );

	// the timeline

	const step = ( k, t, duration ) => tl.to( '#now', { x: STEP * k * v.cell, duration, ease: 'power1.inOut' }, t );

	tl.set( '#taa3, #taa4, #taa5, #taa6, #taa7', { opacity: 0 }, 0 );

	const walks = d.cue( 'When a character walks' ), appears = d.cue( 'the strip of wall' ), each = ( appears - walks ) / NOW;

	for ( let k = 1; k <= NOW; k ++ ) {

		step( k, walks + ( k - 1 ) * each, Math.min( 0.3, each * 0.6 ) );
		tl.show( `#plain${ k }`, walks + ( k - 1 ) * each + 0.05, { duration: 0.15 } );

	}

	tl.show( '#strip', appears );
	tl.show( '#before, #hidden', d.cue( 'was hidden a frame ago' ) );

	const holds = d.cue( 'The history at that spot' );

	tl.hide( '#hidden', holds - 0.3 ).show( '#holds', holds ).show( '#stale', d.cue( 'holds the character' ) ).hide( '#strip', d.cue( 'holds the character' ) );

	const named = d.cue( 'That is a disocclusion' );

	tl.hide( '#head', named - 0.3 ).show( '#name', named, { x: - 24 } );

	// blended, the stale history fades slowly: every frame of the walk leaves its own strip behind
	const blends = d.cue( 'blending it' ), ghosts = d.cue( 'ghosting' ), defences = d.cue( 'There are two' ), pace = ( defences - blends ) / ( FRAMES - NOW + 1 );

	tl.hide( '#holds, #stale, #before', blends - 0.3 ).show( '#taa3', blends );
	tl.show( '#result', ghosts, { x: - 24 } );

	for ( let k = NOW + 1; k <= FRAMES; k ++ ) {

		const t = blends + ( k - NOW ) * pace;

		step( k, t, Math.min( 0.3, pace * 0.6 ) );
		tl.to( `#taa${ k }`, { opacity: 1, duration: 0.15 }, t + 0.05 );

	}

	tl.show( '#slot1', d.cue( 'two main defences' ) ).show( '#slot2', d.cue( 'two main defences', 0.3 ) );

}
