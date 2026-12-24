// Six candidates, their scores, and a draw with odds in proportion to the scores.

import { C, circle, group, polygon, rect, text } from '../shared/draw.js';
import { ROOM } from '../shared/flat.js';
import { SCORES, WINNER, X, candidates, tint } from './_ris.js';
import { ray, room, spread } from './_room.js';

export default function ( d ) {

	const total = SCORES.reduce( ( a, b ) => a + b, 0 ), x0 = 260, w = 1400, y = 800, h = 64;
	const start = ( i ) => x0 + w * SCORES.slice( 0, i ).reduce( ( a, b ) => a + b, 0 ) / total;

	d.add(
		room(),
		candidates.map( ( hit, i ) => group( `c${ i }`, [ ray( X, hit, { sw: 4, opacity: 1, stroke: tint( i ) } ) ] ) ),
		candidates.map( ( hit, i ) => {

			// the score sits inside the room, next to where the ray landed
			const f = Math.min( 0.82, 1 - 90 / Math.hypot( hit.x - X, hit.y - ROOM.floor ) ), cx = X + ( hit.x - X ) * f, cy = ROOM.floor + ( hit.y - ROOM.floor ) * f;
			return group( `s${ i }`, [ circle( cx, cy, 34, { fill: C.ground, stroke: tint( i ), 'stroke-width': 4 } ), text( cx, cy + 12, String( SCORES[ i ] ), { size: 34, weight: 900, mono: true, anchor: 'middle' } ) ] );

		} ),
		circle( X, ROOM.floor, 13, { id: 'pixel' } ),
		group( 'aim', ray( X, candidates[ WINNER ], { dash: '14 12', sw: 5 } ) ),
		text( X - 330, 560, '?', { id: 'unknown', size: 110, weight: 900, fill: C.sun, anchor: 'middle' } ),
		text( x0, y - 24, 'score = light it brings ÷ probability of picking it', { id: 'formula', size: 32, fill: C.dim } ),
		group( 'odds', SCORES.map( ( score, i ) => rect( start( i ) + 2, y, w * score / total - 4, h, { fill: tint( i ), 'fill-opacity': 0.75, rx: 6 } ) ) ),
		group( 'marker', polygon( [[ 0, y - 6 ], [ - 18, y - 40 ], [ 18, y - 40 ]], { fill: C.ink } ) ),
	);

	const draw = d.cue( 'Then draw one' );

	d.tl.show( '#aim', d.cue( 'aim the rays there' ) - 0.2 ).hide( '#aim', d.cue( 'But where the light' ) ).show( '#unknown', d.cue( 'exactly what' ) ).hide( '#unknown', d.cue( 'In 2005' ) + 1 );
	spread( d.cue( 'take several samples' ), d.cue( 'These are the candidates' ), 6 ).forEach( ( at, i ) => d.tl.show( `#c${ i }`, at ) );
	d.tl.show( '#formula', d.cue( 'how much light it brings' ) );
	SCORES.forEach( ( _, i ) => d.tl.show( `#s${ i }`, d.cue( 'Give each one a score' ) + 0.4 + i * 0.12 ) );
	d.tl.show( '#odds', draw ).hide( '#formula', draw ).show( '#marker', draw + 0.8 );
	d.tl.fromTo( '#marker', { x: x0 }, { x: x0 + w * 0.55, duration: 1.8, ease: 'power2.out' }, draw + 0.8 );
	SCORES.forEach( ( _, i ) => i === WINNER || d.tl.to( `#c${ i }, #s${ i }`, { opacity: 0.15, duration: 0.4 }, d.cue( 'The bright one' ) ) );
	d.tl.pulse( `#s${ WINNER }`, d.cue( 'one good one' ), { amount: 1.5 } );

}
