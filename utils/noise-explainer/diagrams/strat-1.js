// Random points clump and leave holes. One sample per cell does not, and a Latin hypercube keeps one per row and column.

import { C, group, line, text } from '../shared/draw.js';
import { random } from '../shared/noise.js';
import { dots, range, square } from './_gold.js';

const SIZE = 500, TOP = 300, X = [ 96, 710, 1324 ], N = 4, COUNT = N * N;

// Lines that divide a square into n by n cells.
const cells = ( x, n, opts ) => range( n - 1, ( i ) => [
	line( x + SIZE * ( i + 1 ) / n, TOP, x + SIZE * ( i + 1 ) / n, TOP + SIZE, { stroke: C.faint, sw: 2, ...opts } ),
	line( x, TOP + SIZE * ( i + 1 ) / n, x + SIZE, TOP + SIZE * ( i + 1 ) / n, { stroke: C.faint, sw: 2, ...opts } ),
] );

export default function ( d ) {

	const { tl } = d, next = random( 11 );

	// independent points, one per cell of a 4 by 4 grid, and one per row and column of a 16 by 16 grid
	const independent = range( COUNT, () => [ next(), next() ] );
	const stratified = range( COUNT, ( i ) => [ ( i % N + next() ) / N, ( Math.floor( i / N ) + next() ) / N ] );

	const order = range( COUNT, ( i ) => i );
	for ( let i = COUNT - 1; i > 0; i -- ) { const j = Math.floor( next() * ( i + 1 ) ); [ order[ i ], order[ j ] ] = [ order[ j ], order[ i ] ]; }
	const latin = range( COUNT, ( i ) => [ ( i + next() ) / COUNT, ( order[ i ] + next() ) / COUNT ] );

	const sets = [
		[ 'Random', independent, C.bounce, 'clumps and holes', C.warn, [] ],
		[ 'Stratified', stratified, C.sun, 'one per cell', C.good, cells( X[ 1 ], N ) ],
		[ 'Latin hypercube', latin, C.violet, 'one per row and column', C.good, cells( X[ 2 ], COUNT, { opacity: 0.5 } ) ],
	];

	sets.forEach( ( [ name, points, fill, note, noteFill, grid ], k ) => d.add( group( 'set' + k, [
		text( X[ k ], TOP - 26, name, { size: 44, weight: 900, fill } ),
		square( X[ k ], TOP, SIZE ),
		grid,
		dots( X[ k ], TOP, SIZE, points, { r: 11, fill } ),
		text( X[ k ], TOP + SIZE + 60, note, { size: 36, weight: 700, fill: noteFill, cls: 'note' } ),
	] ) ) );

	tl.show( '#set0', 0.3 );
	tl.show( '#set0 .note', d.cue( 'clump together' ) );
	tl.show( '#set1', d.cue( 'stratified sampling' ), { y: 16 } );
	tl.show( '#set1 .note', d.cue( 'one random sample' ) );
	tl.show( '#set2', d.cue( 'a Latin hypercube' ), { y: 16 } );
	tl.show( '#set2 .note', d.cue( 'in every row' ) );

}
