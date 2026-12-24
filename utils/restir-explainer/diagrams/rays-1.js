// One point on the floor, every direction above it, and an estimate from a few random ones.

import { C, SAFE, circle, group, path, text } from '../shared/draw.js';
import { ROOM, randomizer, trace } from '../shared/flat.js';
import { ray, room, spread } from './_room.js';

export default function ( d ) {

	const x = 700, y = ROOM.floor, R = 150;

	const all = Array.from( { length: 61 }, ( _, i ) => trace( x, ( i / 60 - 0.5 ) * 3.05 ) );
	const random = randomizer( 215 ), few = Array.from( { length: 5 }, () => trace( x, Math.asin( random() * 2 - 1 ) ) );

	d.add(
		room(),
		group( 'dome', path( `M ${ x - R } ${ y } A ${ R } ${ R } 0 0 1 ${ x + R } ${ y }`, { stroke: C.bounce, sw: 3, dash: '8 8' } ) ),
		group( 'all', all.map( ( hit ) => ray( x, hit, { cls: 'fan', sw: 1.6 } ) ) ),
		few.map( ( hit, i ) => group( `few${ i }`, [ ray( x, hit, { sw: 4, opacity: 1 } ), circle( hit.x, hit.y, 11, { fill: C.bounce } ) ] ) ),
		circle( x, y, 13, { fill: C.ink, id: 'point' } ),
		text( x, y + 66, 'one point on the floor', { id: 'name', size: 32, weight: 700, anchor: 'middle' } ),
		text( SAFE.right, y + 66, 'the full answer: every direction', { id: 'full', size: 32, anchor: 'end', fill: C.dim } ),
		text( SAFE.right, y + 66, 'the estimate: a few random directions', { id: 'some', size: 32, anchor: 'end', fill: C.bounce } ),
		text( 960, 850, 'Monte Carlo integration', { id: 'mc', size: 48, weight: 900, anchor: 'middle', fill: C.sun } ),
	);

	const estimate = d.cue( 'A ray tracer estimates' );

	d.tl.show( '#point, #name', 0.2 ).show( '#dome', d.cue( 'look around' ) );
	d.tl.show( '.fan', d.cue( 'Light can arrive' ), { stagger: 0.03 } ).show( '#full', d.cue( 'The full answer' ) );
	d.tl.hide( '#all, #full', estimate ).show( '#some', estimate + 0.3 );
	spread( d.cue( 'It sends rays' ), d.cue( 'looks up how bright' ), few.length ).forEach( ( at, i ) => d.tl.show( `#few${ i }`, at ) );
	d.tl.show( '#mc', d.cue( 'Monte Carlo' ) );

}
