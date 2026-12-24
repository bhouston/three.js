// The weight of the winner, with the numbers of the six candidates.

import { C, group, line, rect, text } from '../shared/draw.js';
import { SCORES, WINNER, chip } from './_ris.js';

export default function ( d ) {

	const x = ( i ) => 540 + i * 146;

	d.add(
		SCORES.map( ( _, i ) => chip( x( i ), 230, i, { id: `c${ i }` } ) ),
		text( 500, 300, 'candidates', { size: 32, anchor: 'end', fill: C.dim } ),
		group( 'avg', [ line( x( 0 ), 372, x( 5 ) + 110, 372, { stroke: C.dim, sw: 3 } ), text( 960, 426, '(1 + 1 + 25 + 1 + 1 + 1) ÷ 6 = 5', { size: 36, mono: true, anchor: 'middle' } ) ] ),
		group( 'weight', [
			text( 330, 580, 'weight  =', { size: 52, weight: 900 } ),
			text( 860, 545, 'average score', { size: 42, anchor: 'middle', fill: C.bounce } ),
			line( 660, 566, 1060, 566, { sw: 4 } ),
			text( 860, 616, 'light of the winner', { size: 42, anchor: 'middle', fill: C.sun } ),
		] ),
		group( 'number', [
			text( 1130, 580, '=', { size: 52, weight: 900 } ), text( 1220, 545, '5', { size: 46, weight: 900, mono: true, anchor: 'middle', fill: C.bounce } ),
			line( 1180, 566, 1260, 566, { sw: 4 } ), text( 1220, 616, '25', { size: 46, weight: 900, mono: true, anchor: 'middle', fill: C.sun } ),
			text( 1310, 580, '=  ⅕', { size: 52, weight: 900 } ),
		] ),
		group( 'result', [
			rect( 400, 720, 1120, 130, { fill: C.good, 'fill-opacity': 0.13, stroke: C.good, sw: 3, rx: 16 } ),
			text( 960, 802, '25 × ⅕ = 5, the average of all six', { size: 50, weight: 900, anchor: 'middle' } ),
		] ),
	);

	const winner = d.cue( 'so the winner' );

	SCORES.forEach( ( _, i ) => i === WINNER || d.tl.to( `#c${ i }`, { opacity: 0.25, duration: 0.4 }, d.cue( 'picking bright samples' ) ) );
	d.tl.pulse( `#c${ WINNER }`, d.cue( 'too bright' ), { amount: 1.25 } );
	d.tl.show( '#weight', winner ).show( '#avg', d.cue( 'the average score' ) ).show( '#number', d.cue( 'its weight is small' ) - 0.3 );
	SCORES.forEach( ( _, i ) => i === WINNER || d.tl.to( `#c${ i }`, { opacity: 1, duration: 0.4 }, d.cue( 'So the dark candidates' ) ) );
	d.tl.show( '#result', d.cue( 'On average, the result' ) );

}
