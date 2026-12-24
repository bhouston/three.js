// A reservoir: candidates pass one at a time, and only one is kept. Then two reservoirs merge.

import { C, arrow, group, rect, text } from '../shared/draw.js';
import { SCORES, chip } from './_ris.js';
import { spread } from './_room.js';

function box( x, y, id, title, score, sum, count ) {

	return group( id, [
		rect( x, y, 470, 230, { fill: C.panel, stroke: C.sun, sw: 4, rx: 20 } ),
		text( x + 235, y - 18, title, { size: 30, anchor: 'middle', fill: C.dim } ),
		score === null ? '' : chip( x + 30, y + 50, 0, { size: 130, score } ),
		text( x + 200, y + 100, 'sum', { size: 32, fill: C.dim } ), text( x + 430, y + 100, sum, { size: 48, weight: 900, mono: true, anchor: 'end', id: `${ id }-sum` } ),
		text( x + 200, y + 170, 'count', { size: 32, fill: C.dim } ), text( x + 430, y + 170, count, { size: 48, weight: 900, mono: true, anchor: 'end', id: `${ id }-count` } ),
	] );

}

export default function ( d ) {

	const X = 725, Y = 540, one = d.cue( 'takes them one at a time' ), end = d.cue( 'When the last one' ), merge = d.cue( 'And reservoirs can be merged' );
	const times = spread( one + 0.4, end - 0.6, 6 ), x = ( i ) => 540 + i * 146;

	d.add( group( 'stream', [
		SCORES.map( ( _, i ) => chip( x( i ), 220, i, { id: `c${ i }` } ) ),
		box( X, Y, 'r', 'reservoir', null, '0', '0' ),
		[[ 'k0', 1 ], [ 'k1', 25 ]].map( ( [ id, score ] ) => chip( X + 30, Y + 50, 0, { id, size: 130, score } ) ),
		text( X + 520, Y + 110, 'takes over with odds', { id: 'odds-a', size: 34, fill: C.dim } ),
		text( X + 520, Y + 156, 'score ÷ sum', { id: 'odds-b', size: 40, weight: 900, mono: true, fill: C.sun } ),
	] ) );

	// what the reservoir holds after each candidate: the third is the bright one, and takes over with 25 of 27
	let sum = 0;

	SCORES.forEach( ( score, i ) => {

		const at = times[ i ];

		d.tl.to( `#c${ i }`, { y: 180, opacity: 0, duration: 0.7, ease: 'power1.in' }, at - 0.5 );
		d.tl.count( '#r-sum', at + 0.2, sum, sum + score, { duration: 0.2 } ).count( '#r-count', at + 0.2, i, i + 1, { duration: 0.1 } );
		sum += score;

	} );

	d.tl.show( '#k0', times[ 0 ] + 0.2 ).hide( '#k0', times[ 2 ] + 0.15 ).show( '#k1', times[ 2 ] + 0.2 );
	d.tl.show( '#r', one - 0.4 ).show( '#odds-a, #odds-b', d.cue( 'Each new candidate' ) );

	d.add(
		group( 'merge', [
			box( 300, 250, 'ra', 'reservoir A', 25, '30', '6' ),
			box( 1150, 250, 'rb', 'reservoir B', 1, '6', '6' ),
		] ),
		group( 'merged', [
			arrow( 535, 500, 780, 610, { stroke: C.dim } ), arrow( 1385, 500, 1140, 610, { stroke: C.dim } ),
			box( 725, 640, 'rm', '', 25, '36', '12' ),
		] ),
	);

	d.tl.hide( '#stream', merge - 0.3 ).show( '#merge', merge ).show( '#merged', d.cue( 'pick one of the two winners' ) );

}
