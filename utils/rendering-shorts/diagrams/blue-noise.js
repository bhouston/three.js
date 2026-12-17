// Two squares of as many dots: white noise (uniform random) and blue noise (Mitchell's best candidate), with a clump and
// a gap of the white one circled, and then each averaged over a grid of coarse cells, as a blur would. The dots, the clump,
// the gap and the counts of the cells are computed, and that the blue set is the more even one is checked.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

const COUNT = 64, CELLS = 4, S = 410, Y = 650, R = 11;
const LEFT = 90, RIGHT = 580;

// A seeded generator of numbers in [ 0, 1 ).
function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const wrap = ( v ) => Math.min( Math.abs( v ), 1 - Math.abs( v ) );
const across = ( a, b ) => Math.hypot( wrap( a[ 0 ] - b[ 0 ] ), wrap( a[ 1 ] - b[ 1 ] ) ); // the square tiles
const apart = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] );

// Mitchell's best candidate: each point is the one of many random candidates that is farthest from the points so far.
function bestCandidate( count, random ) {

	const points = [[ random(), random() ]];

	while ( points.length < count ) {

		let best = null, far = - 1;

		for ( let i = 0; i < points.length * 20; i ++ ) {

			const candidate = [ random(), random() ], near = Math.min( ...points.map( ( p ) => across( p, candidate ) ) );
			if ( near > far ) [ best, far ] = [ candidate, near ];

		}

		points.push( best );

	}

	return points;

}

// The least distance between two of the points.
const closest = ( points ) => Math.min( ...points.flatMap( ( a, i ) => points.slice( 0, i ).map( ( b ) => across( a, b ) ) ) );

// How many points are in each cell of the grid, and how much the counts differ (their standard deviation).
function cells( points ) {

	const counts = Array( CELLS * CELLS ).fill( 0 ), mean = points.length / counts.length;

	for ( const [ x, y ] of points ) counts[ Math.floor( y * CELLS ) * CELLS + Math.floor( x * CELLS ) ] ++;

	return { counts, spread: Math.sqrt( counts.reduce( ( sum, c ) => sum + ( c - mean ) ** 2, 0 ) / counts.length ) };

}

export default function ( d ) {

	const { tl } = d;
	const white = Array.from( { length: COUNT }, ( ( random ) => () => [ random(), random() ] )( mulberry32( 7 ) ) ), blue = bestCandidate( COUNT, mulberry32( 3 ) );
	const sums = [ cells( white ), cells( blue ) ], most = Math.max( ...sums[ 0 ].counts, ...sums[ 1 ].counts );

	if ( closest( blue ) < closest( white ) * 3 ) throw new Error( 'blue-noise: the blue noise is not clearly farther apart than the white noise.' );
	if ( sums[ 1 ].spread > sums[ 0 ].spread / 2 ) throw new Error( 'blue-noise: the blue noise does not average clearly more evenly than the white noise.' );

	// the clump of the white noise: the point whose third neighbour is nearest, with those neighbours
	const third = ( p ) => white.map( ( q ) => apart( p, q ) ).sort( ( a, b ) => a - b )[ 3 ];
	const seed = white.reduce( ( best, p ) => third( p ) < third( best ) ? p : best ), members = white.filter( ( q ) => apart( seed, q ) <= third( seed ) );
	const middle = [ 0, 1 ].map( ( i ) => members.reduce( ( sum, p ) => sum + p[ i ], 0 ) / members.length );
	const clump = [ ...middle, Math.max( ...members.map( ( p ) => apart( p, middle ) ) ) + 0.05 ];

	// its gap: the largest circle inside the square that holds no point
	let gap = [ 0, 0, 0 ];

	for ( let i = 1; i < 80; i ++ ) for ( let j = 1; j < 80; j ++ ) {

		const p = [ i / 80, j / 80 ], r = Math.min( p[ 0 ], p[ 1 ], 1 - p[ 0 ], 1 - p[ 1 ], ...white.map( ( q ) => apart( p, q ) ) );
		if ( r > gap[ 2 ] ) gap = [ ...p, r ];

	}

	if ( gap[ 2 ] < clump[ 2 ] ) throw new Error( 'blue-noise: the gap of the white noise is smaller than its clump.' );

	const square = ( id, x0, points, { counts }, fill, name ) => group( id, [
		rect( x0, Y, S, S, { fill: C.ground } ),
		counts.map( ( count, i ) => rect( x0 + ( i % CELLS ) * S / CELLS, Y + Math.floor( i / CELLS ) * S / CELLS, S / CELLS + 0.5, S / CELLS + 0.5, { fill: `rgb(${ Array( 3 ).fill( Math.round( 245 - count / most * 190 ) ).join( ',' ) })`, cls: 'cell' } ) ),
		points.map( ( [ x, y ] ) => circle( x0 + R + x * ( S - 2 * R ), Y + R + y * ( S - 2 * R ), R, { fill, cls: 'dot' } ) ),
		rect( x0, Y, S, S, { stroke: C.ink, sw: 5 } ),
		text( x0 + S / 2, Y - 34, name, { size: 48, weight: 700, anchor: 'middle', fill } ),
	] );

	// the clump is named under the square and the gap inside its circle
	const px = ( v ) => LEFT + R + v * ( S - 2 * R ), py = ( v ) => Y + R + v * ( S - 2 * R ), scale = S - 2 * R;
	const ring = ( [ x, y, r ], pad ) => circle( px( x ), py( y ), r * scale + pad, { fill: 'none', stroke: C.warn, sw: 7 } );
	const marks = [
		ring( clump, 6 ), line( px( clump[ 0 ] ), py( clump[ 1 ] ) + clump[ 2 ] * scale + 6, px( clump[ 0 ] ), Y + S + 24, { stroke: C.warn, sw: 6 } ),
		text( px( clump[ 0 ] ), Y + S + 72, 'clump', { size: 46, weight: 700, anchor: 'middle', fill: C.warn } ),
		ring( gap, - R - 4 ), text( px( gap[ 0 ] ), py( gap[ 1 ] ) + 15, 'gap', { size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
	];

	d.add(
		square( 'white', LEFT, white, sums[ 0 ], C.ink, 'white noise' ),
		square( 'blue', RIGHT, blue, sums[ 1 ], C.sun, 'blue noise' ),
		group( 'marks', marks ),
		text( 540, Y + S + 76, 'after a blur', { id: 'blurred', size: 48, weight: 700, anchor: 'middle', fill: C.dim } ),
	);

	const ordinary = d.cue( 'In ordinary random noise' ), forced = d.cue( 'In blue noise' ), grain = d.cue( 'And fine grain' );

	tl.set( '.cell, #marks, #blurred', { opacity: 0 }, 0 );

	// the white noise, its clump and its gap
	tl.to( '#blue', { opacity: 0.2, duration: 0.3 }, ordinary );
	tl.to( '#marks', { opacity: 1, duration: 0.3 }, d.cue( 'clumps and blotches' ) );

	// the blue noise
	tl.to( '#white, #marks', { opacity: 0.2, duration: 0.3 }, forced );
	tl.to( '#blue', { opacity: 1, duration: 0.3 }, forced );
	tl.pulse( '#blue', d.cue( 'No clumps, no gaps' ), { amount: 1.05 } );

	// both, averaged over coarse cells
	tl.to( '#marks', { opacity: 0, duration: 0.3 }, grain - 0.3 );
	tl.to( '#white', { opacity: 1, duration: 0.3 }, grain - 0.3 );
	tl.to( '.cell, #blurred', { opacity: 1, duration: 0.5 }, d.cue( 'a blur filter' ) );
	tl.to( '.dot', { opacity: 0, duration: 0.5 }, d.cue( 'removes best' ) );
	tl.to( '.dot', { opacity: 1, duration: 0.4 }, d.cue( 'Same amount of error' ) );

	// back to the first picture
	tl.to( '.cell, #blurred', { opacity: 0, duration: 0.4 }, d.duration - 0.6 );

}
