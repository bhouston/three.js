// Six candidates of one pixel, and the numbers the section on resampling uses for them: five dark ones and one that found the
// patch. The candidates are drawn in proportion to the cosine, so a score is the light of the candidate up to a constant.

import { C, group, rect, text } from '../shared/draw.js';
import { isPatch, randomizer, trace } from '../shared/flat.js';

export const X = 1230, SCORES = [ 1, 1, 25, 1, 1, 1 ], WINNER = 2;

export const candidates = ( () => {

	for ( let seed = 1; seed < 20000; seed ++ ) {

		const random = randomizer( seed ), list = SCORES.map( () => trace( X, Math.asin( random() * 2 - 1 ) ) );
		const spreadOut = list.every( ( a, i ) => list.every( ( b, j ) => i === j || Math.hypot( a.x - b.x, a.y - b.y ) > 130 ) );
		if ( spreadOut && list.every( ( hit, i ) => isPatch( hit ) === ( i === WINNER ) ) ) return list;

	}

	throw new Error( 'No such candidates from this point.' );

} )();

export const tint = ( i ) => i === WINNER ? C.sun : C.bounce;

// A candidate as a square with its score.
export function chip( x, y, i, { id, size = 110, score = SCORES[ i ] } = {} ) {

	const color = score > 1 ? C.sun : C.bounce;

	return group( id, [
		rect( x, y, size, size, { fill: color, 'fill-opacity': 0.18, stroke: color, sw: 3, rx: 12 } ),
		text( x + size / 2, y + size * 0.65, String( score ), { size: size * 0.45, weight: 900, anchor: 'middle', mono: true } ),
	] );

}
