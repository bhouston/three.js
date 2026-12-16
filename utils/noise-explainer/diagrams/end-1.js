// What is missing, and the summary: a hash, whose neighbours are unrelated, against a pattern whose
// neighbours cooperate, with the nine values of a 3 by 3 block of each on the range 0 to 1.

import { C, group, line, rect, text } from '../shared/draw.js';
import { gaps, hash, random } from '../shared/noise.js';
import { image, numberLine, range } from './_gold.js';

const N = 16, SIZE = 480, CELL = SIZE / N, TOP = 250, X = [ 96, 1344 ];

// A pattern whose neighbours cooperate: the values of a tile that wraps are swapped, two at a time, whenever that
// leaves nearby pixels with less similar values (blue-noise dithered sampling, Georgiev and Fajardo 2016).
// ponytail: a fixed number of greedy swaps, enough for a tile this small; anneal for a tile to ship.
function cooperating( n, swaps = 60000 ) {

	const next = random( 5 ), count = n * n, values = range( count, ( i ) => ( i + 0.5 ) / count );

	for ( let i = count - 1; i > 0; i -- ) {

		const j = Math.floor( next() * ( i + 1 ) );
		[ values[ i ], values[ j ] ] = [ values[ j ], values[ i ] ];

	}

	const near = [];
	for ( let dy = - 3; dy <= 3; dy ++ ) for ( let dx = - 3; dx <= 3; dx ++ ) if ( dx !== 0 || dy !== 0 ) near.push( [ dx, dy, Math.exp( - ( dx * dx + dy * dy ) / 2.1 ) ] );

	// how much pixel c, holding `value`, resembles the pixels around it; values are compared around the circle
	const energy = ( c, value ) => near.reduce( ( sum, [ dx, dy, weight ] ) => {

		const other = values[ ( ( Math.floor( c / n ) + dy + n ) % n ) * n + ( c % n + dx + n ) % n ], apart = Math.abs( value - other );
		return sum + weight * Math.exp( - 2 * Math.sqrt( Math.min( apart, 1 - apart ) ) );

	}, 0 );

	const swap = ( a, b ) => [ values[ a ], values[ b ] ] = [ values[ b ], values[ a ] ];

	for ( let k = 0; k < swaps; k ++ ) {

		const a = Math.floor( next() * count ), b = Math.floor( next() * count );
		if ( a === b ) continue;

		const before = energy( a, values[ a ] ) + energy( b, values[ b ] );
		swap( a, b );
		if ( energy( a, values[ a ] ) + energy( b, values[ b ] ) > before ) swap( a, b );

	}

	return values;

}

const tile = cooperating( N );
const PATTERNS = [ ( i, j ) => hash( i, j )[ 0 ], ( i, j ) => tile[ j * N + i ] ];

const block = ( value, i, j ) => range( 9, ( k ) => value( i + k % 3, j + Math.floor( k / 3 ) ) );
const ninths = ( values ) => new Set( values.map( ( v ) => Math.floor( v * 9 ) ) ).size;

// A typical 3 by 3 block of a pattern: the median one by how many ninths of the range its values reach, then by their largest gap.
function typical( value ) {

	const all = [];
	for ( let j = 0; j <= N - 3; j ++ ) for ( let i = 0; i <= N - 3; i ++ ) all.push( [ ninths( block( value, i, j ) ) - Math.max( ...gaps( block( value, i, j ) ) ), i, j ] );

	return all.sort( ( a, b ) => a[ 0 ] - b[ 0 ] )[ all.length >> 1 ].slice( 1 );

}

const SIDES = [
	{ id: 'hash', head: 'a hash', verdict: 'unrelated', fill: C.warn },
	{ id: 'blue', head: 'neighbours cooperate', verdict: 'spread evenly', fill: C.good },
];

const RECAP = [
	[ 'one independent number', 'per dimension', 'one independent number' ],
	[ 'a hash', 'across pixels', 'a hash across' ],
	[ 'the golden ratio', 'across frames', 'the golden ratio across' ],
];

export default function ( d ) {

	const { tl } = d, counts = [];

	SIDES.forEach( ( { id, head, verdict, fill }, s ) => {

		const [ i, j ] = typical( PATTERNS[ s ] ), values = block( PATTERNS[ s ], i, j );

		counts.push( ninths( values ) );

		d.add( group( id, [
			text( X[ s ], TOP - 24, head, { size: 40, weight: 900 } ),
			image( X[ s ], TOP, SIZE, N, PATTERNS[ s ] ),
			group( `${ id }-block`, [
				rect( X[ s ] + i * CELL, TOP + j * CELL, 3 * CELL, 3 * CELL, { stroke: C.sun, sw: 6 } ),
				numberLine( X[ s ], TOP + SIZE + 90, SIZE, values, { r: 12, parts: 9, fill } ),
				text( X[ s ] + SIZE, TOP + SIZE + 150, verdict, { size: 36, weight: 900, fill, anchor: 'end' } ),
				text( X[ s ], TOP + SIZE + 150, '3 × 3 block', { size: 30, fill: C.sun } ),
			] ),
		] ) );

	} );

	if ( counts[ 1 ] <= counts[ 0 ] ) throw new Error( 'end-1: the cooperating block is not spread more evenly.' );

	d.add( group( 'names', [
		text( 960, 400, 'stratified noise', { id: 'stratified', size: 68, weight: 900, anchor: 'middle', fill: C.good } ),
		text( 960, 500, 'blue noise', { id: 'blue-noise', size: 68, weight: 900, anchor: 'middle', fill: C.bounce } ),
		text( 960, 640, 'next video →', { id: 'next', size: 48, weight: 700, anchor: 'middle' } ),
	] ) );

	const cooperate = d.cue( 'ideally they would cooperate' );

	tl.show( '#hash', 0.3 );
	tl.show( '#hash-block', d.cue( 'neighboring pixels unrelated' ) );
	tl.show( '#blue', cooperate );
	tl.show( '#blue-block', d.cue( 'each one taking' ) );
	tl.show( '#stratified', d.cue( 'stratified noise' ), { y: 16 } );
	tl.show( '#blue-noise', d.cue( 'blue noise' ), { y: 16 } );
	tl.show( '#next', d.cue( 'the next video' ), { y: 16 } );

	// the summary
	const then = d.cue( 'Until then' );

	d.add( group( 'recap', RECAP.map( ( [ what, where ], k ) => group( `recap${ k }`, [
		line( 960, 330 + k * 170, 960, 410 + k * 170, { stroke: C.sun, sw: 6 } ),
		text( 920, 390 + k * 170, what, { size: 60, weight: 900, anchor: 'end' } ),
		text( 1000, 390 + k * 170, where, { size: 60, weight: 700, fill: C.sun } ),
	] ) ) ) );

	tl.hide( '#hash, #blue, #names', then - 0.3 );
	RECAP.forEach( ( [ , , phrase ], k ) => tl.show( `#recap${ k }`, d.cue( phrase ), { y: 16 } ) );

}
