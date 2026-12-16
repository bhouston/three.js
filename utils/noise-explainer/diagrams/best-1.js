// The wrap-up: what to do per dimension, per pixel and per frame, what not to do, and why it matters.

import { C, group, line, text } from '../shared/draw.js';
import { AXES, icon } from './_intro.js';

const ROWS = [
	{ per: 'Per dimension', does: 'one independent value each', cue: 'Per dimension', not: 'one derived from another', notCue: 'do not derive' },
	{ per: 'Per pixel', does: 'an integer hash · PCG', cue: 'Per pixel', not: 'a bare lattice or small tile', notCue: 'do not spread' },
	{ per: 'Per frame', does: 'golden ratio steps, in integers', cue: 'Per frame', not: 'a short table', notCue: 'do not cycle' },
];

const Y = 190, STEP = 150, DO = 240, NOT = 1090;

export default function ( d ) {

	const { tl } = d;

	d.add(
		text( DO, Y, 'Do', { id: 'do', size: 34, weight: 900, fill: C.good } ),
		text( NOT, Y, 'Do not', { id: 'dont', size: 34, weight: 900, fill: C.warn } ),
		line( NOT - 50, Y + 30, NOT - 50, Y + 30 + 4 * STEP - 40, { id: 'rule', stroke: C.edge, sw: 3 } ),
	);

	ROWS.forEach( ( { per, does, cue, not, notCue }, i ) => {

		const y = Y + 50 + i * STEP, { key, color } = AXES[ i ];

		d.add(
			group( `row${ i }`, [
				icon( key, 96, y, 104 ),
				text( DO, y + 44, per, { size: 44, weight: 900, fill: color } ),
				text( DO, y + 96, does, { size: 34 } ),
			] ),
			text( NOT, y + 70, not, { id: `not${ i }`, size: 38, weight: 700, fill: C.warn } ),
		);

		tl.show( `#row${ i }`, d.cue( cue ), { y: 16 } );
		tl.show( `#not${ i }`, d.cue( notCue ), { y: 16 } );

	} );

	d.add( text( NOT, Y + 50 + 3 * STEP + 50, 'white noise on top', { id: 'not3', size: 38, weight: 700, fill: C.warn } ) );

	d.add( group( 'why', [
		text( 96, 850, [ 'every frame is ', [ 'a sample', C.sun ] ], { size: 52, weight: 900 } ),
		text( 1824, 850, [ 'same rays, ', [ 'cleaner picture', C.good ] ], { id: 'cleaner', size: 52, weight: 900, anchor: 'end' } ),
	] ) );

	tl.show( '#dont, #rule', d.cue( 'What not to do' ) );
	tl.show( '#not3', d.cue( 'do not pile' ), { y: 16 } );
	tl.show( '#why', d.cue( 'turns every frame' ), { y: 16 } );
	tl.show( '#cleaner', d.cue( 'cleaner picture' ) );

}
