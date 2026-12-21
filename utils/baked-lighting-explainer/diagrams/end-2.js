// A walk through the kitchen, with the one limitation, the companion videos and the thanks as they are said.

import { C, group, rect, tag, text } from '../shared/draw.js';

export default function ( d ) {

	d.video( 'k-walk' );

	d.add(
		tag( 96, 176, 'Baked lighting is fixed', { id: 'limit', fill: C.warn } ),
		tag( 1824, 176, 'Video: TAAU', { id: 'taau', anchor: 'end' } ),
		tag( 1824, 248, 'Video: Soft shadows', { id: 'shadows', anchor: 'end' } ),
		group( 'thanks', [ rect( 96, 250, 780, 138, { rx: 22, fill: C.ground, opacity: 0.92 } ), text( 140, 340, 'Thanks for watching', { size: 66, weight: 900 } ) ] )
	);

	d.tl.show( '#limit', d.cue( 'everything is baked' ) ).hide( '#limit', d.cue( 'In return' ) );
	d.tl.show( '#taau', d.cue( 'TAAU' ) ).show( '#shadows', d.cue( 'area lights' ) );
	d.tl.show( '#thanks', d.cue( 'Thanks for watching' ) );

}
