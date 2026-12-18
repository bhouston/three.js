// A fixed blend only ever averages the last handful of frames, however long the scene holds still.

import { C, group, text } from '../shared/draw.js';
import { view } from '../shared/taa2d.js';
import { ALPHA, FRAMES, GRID, STILL, bracket, chip, decay, fixed, head, weights } from './_up.js';

// the still frames the counter runs to, and the frames between two states of the history that are drawn
const HELD = 300, STEP = 10;

export default function ( d ) {

	const { tl } = d;
	const v = view( 96, 290, 56 ), chart = weights( 660, 330, 1164, 320 );

	d.add( head( 'A fixed blend' ) );

	// the history of the fixed blend: it keeps changing a little, and never settles

	d.add( group( 'scene', [
		v.image( fixed( 0 ) ),
		Array.from( { length: HELD / STEP }, ( _, i ) => v.image( fixed( ( i + 1 ) * STEP ), { cls: 'state' } ) ),
		v.grid( GRID, GRID, { stroke: C.edge } ),
		v.shapes( STILL, { sw: 2.5 } ),
	] ) );

	d.add( group( 'held', [
		text( 196, 800, '0', { id: 'n', size: 44, weight: 900, mono: true, anchor: 'end', fill: C.sun } ),
		text( 212, 798, 'frames held still', { size: 30, fill: C.dim } ),
	] ) );

	d.add( chart.svg );

	// the frames that still weigh a hundredth of the newest one or more: the handful that count

	const count = Array.from( { length: FRAMES }, ( _, k ) => k ).filter( ( k ) => decay( k ) > ALPHA / 10 ).length;
	const split = chart.x( count ), end = chart.x( FRAMES ), y = chart.bottom + 76;

	d.add(
		group( 'handful', [ bracket( chart.x( 0 ), split - 6, y ), text( ( chart.x( 0 ) + split ) / 2, y + 44, 'most of the weight', { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
		group( 'gone', [ bracket( split + 6, end, y, { stroke: C.faint } ), text( ( split + end ) / 2, y + 44, 'almost none', { size: 30, weight: 700, anchor: 'middle', fill: C.dim } ) ] ),
	);

	d.add( chip( 96, 826, 'no motion · no ghosting', { id: 'safe', color: C.good } ) );
	d.add( text( 1824, 880, 'trust the history more?', { id: 'ask', size: 52, weight: 900, anchor: 'end', fill: C.sun } ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );

	const bars = d.cue( 'the history is only ever' );

	tl.show( '#w', bars ).show( '#w .wb', bars, { stagger: 0.012, duration: 0.3 } );
	tl.show( '#handful', d.cue( 'the last handful' ), { y: - 10 } ).show( '#gone', d.cue( 'the last handful', 0.8 ), { y: - 10 } );

	const hold = d.cue( 'however long you hold still' ), length = d.cue( 'So why not' ) - hold;

	tl.show( '#held', hold ).count( '#n', hold, 0, HELD, { duration: length, step: STEP, ease: 'none' } );
	tl.show( '#scene .state', hold, { duration: 0.05, stagger: length / ( HELD / STEP ) } );
	tl.pulse( '#handful', hold + 1.2, { amount: 1.06 } );

	tl.show( '#safe', d.cue( 'no risk of ghosting' ), { y: 12 } );
	tl.show( '#ask', d.cue( 'trust the history more' ), { x: 24 } );

}
