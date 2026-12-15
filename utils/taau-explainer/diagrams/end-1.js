// The closing wipe, on the challenge scene and the pan, with the three pull requests named as they are said, over the pan.

import { C, group, rect, text } from '../shared/draw.js';
import { bars, compare } from './_wipe.js';

const PRS = [
	[ '35986', 'TAAUNode: Weight the current frame by sample coverage' ],
	[ '35987', 'TextureNode: Add a textureBias context' ],
	[ '35989', 'TAAUNode: Accumulate a per-pixel sample weight' ],
];

export default function ( d ) {

	compare( d, bars( 'dev', 'all' ), [ 'three.js dev', 'All PRs' ] );

	PRS.forEach( ( [ number, title ], i ) => {

		const y = 600 + i * 84;

		d.add( group( `pr${ i }`, [
			rect( 990, y, 898, 68, { fill: C.ground, 'fill-opacity': 0.9, stroke: C.edge, sw: 2, rx: 12 } ),
			text( 1014, y + 46, `#${ number }`, { size: 32, weight: 900, mono: true, fill: C.sun } ),
			text( 1176, y + 44, title, { size: 24 } ),
		] ) );

		d.tl.show( `#pr${ i }`, d.cue( number ), { y: 16 } );

	} );

	d.add( text( 1014, 578, 'github.com/mrdoob/three.js/pull/…', { id: 'where', size: 24, mono: true, fill: C.ink } ) );
	d.tl.show( '#where', d.cue( 'The links' ) );

}
