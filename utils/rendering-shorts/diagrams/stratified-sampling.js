// Two squares with the same number of points: on the left purely random, with its tightest clump and its largest
// hole circled, on the right one point at a random position in each cell of a grid. Then the area of a disc, estimated
// from the points of many runs of each, as two rows of dots around the true area. The points are seeded, the clump
// and the hole are found, and it is checked that the stratified estimates are the tighter.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

const GRID = 6, COUNT = GRID * GRID, SEED = 66, RUNS = 20, RUN_SEED = 300;
const SIZE = 420, TOP = 550, SIDES = [ 90, 570 ];
const DISC = 0.35, TRUTH = Math.PI * DISC * DISC;
const PLOT = { y: 1180, unit: 700, top: 1030 };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The points of a seed, in a square of side 1: purely random, and one in each cell.
const SAMPLERS = [
	( random ) => Array.from( { length: COUNT }, () => [ random(), random() ] ),
	( random ) => Array.from( { length: COUNT }, ( _, i ) => [ ( i % GRID + random() ) / GRID, ( Math.floor( i / GRID ) + random() ) / GRID ] ),
];

// The area of the disc, as the share of the points that are in it.
const estimate = ( points ) => points.filter( ( [ x, y ] ) => Math.hypot( x - 0.5, y - 0.5 ) < DISC ).length / COUNT;
const distance = ( a, b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] );

export default function ( d ) {

	const { tl } = d, colors = [ C.bounce, C.sun ];

	const spread = SAMPLERS.map( ( sampler ) => Math.sqrt( Array.from( { length: 2000 }, ( _, run ) => ( estimate( sampler( rng( 7000 + run ) ) ) - TRUTH ) ** 2 ).reduce( ( a, b ) => a + b ) / 2000 ) );

	if ( spread[ 1 ] > spread[ 0 ] / 1.5 ) throw new Error( 'stratified-sampling: the stratified estimates are not much closer to the truth.' );

	const sets = SAMPLERS.map( ( sampler ) => sampler( rng( SEED ) ) ), [ random, jittered ] = sets;

	// the largest empty circle of the random points, and the tightest three of them
	let hole = [ 0, 0, 0 ], clump = null;

	for ( let i = 1; i < 60; i ++ ) for ( let j = 1; j < 60; j ++ ) {

		const c = [ i / 60, j / 60 ], r = Math.min( c[ 0 ], c[ 1 ], 1 - c[ 0 ], 1 - c[ 1 ], ...random.map( ( p ) => distance( p, c ) - 0.03 ) );
		if ( r > hole[ 2 ] ) hole = [ ...c, r ];

	}

	for ( const p of random ) {

		const near = [ ...random ].sort( ( a, b ) => distance( a, p ) - distance( b, p ) ).slice( 0, 3 ), c = [ 0, 1 ].map( ( k ) => ( near[ 0 ][ k ] + near[ 1 ][ k ] + near[ 2 ][ k ] ) / 3 );
		const r = Math.max( ...near.map( ( q ) => distance( q, c ) ) ) + 0.04;

		if ( clump === null || r < clump[ 2 ] ) clump = [ ...c, r ];

	}

	if ( hole[ 2 ] < 0.17 || clump[ 2 ] > 0.075 ) throw new Error( 'stratified-sampling: the random points have no clear clump and hole.' );
	if ( hole[ 2 ] < 1 / GRID ) throw new Error( 'stratified-sampling: the hole is no larger than a cell.' );

	SIDES.forEach( ( left, side ) => {

		const key = side === 0 ? 'random' : 'jittered', color = colors[ side ], at = ( [ x, y ] ) => [ left + x * SIZE, TOP + y * SIZE ];
		const lines = [];

		for ( let i = 1; side === 1 && i < GRID; i ++ ) lines.push( line( left + i * SIZE / GRID, TOP, left + i * SIZE / GRID, TOP + SIZE, { stroke: C.faint, sw: 4, cls: 'cell' } ), line( left, TOP + i * SIZE / GRID, left + SIZE, TOP + i * SIZE / GRID, { stroke: C.faint, sw: 4, cls: 'cell' } ) );

		d.add( group( key, [
			text( left + SIZE / 2, TOP - 30, side === 0 ? 'random' : 'one per cell', { size: 44, weight: 700, anchor: 'middle', fill: color } ),
			rect( left, TOP, SIZE, SIZE, { fill: C.panel, stroke: C.ink, sw: 5 } ),
			lines,
			circle( ...at( [ 0.5, 0.5 ] ), DISC * SIZE, { fill: C.ink, 'fill-opacity': 0.1, stroke: C.ink, sw: 5, dash: '14 10', cls: 'disc' } ),
			sets[ side ].map( ( p, i ) => circle( ...at( p ), 10, { fill: color, id: side === 1 ? `s${ i }` : undefined, cls: side === 1 ? 'sample' : undefined } ) ),
			side === 0 ? [
				group( 'clump', [ circle( ...at( clump ), clump[ 2 ] * SIZE, { fill: 'none', stroke: C.warn, sw: 7 } ) ] ),
				group( 'hole', [ circle( ...at( hole ), hole[ 2 ] * SIZE, { fill: 'none', stroke: C.warn, sw: 7, dash: '16 12' } ), text( at( hole )[ 0 ], at( hole )[ 1 ] + 14, 'hole', { size: 40, weight: 700, anchor: 'middle', fill: C.warn } ) ] ),
			] : '',
		] ) );

		// the estimates of the runs, stacked where they fall
		const stacks = new Map(), dots = [], x = left + SIZE / 2;

		for ( let run = 0; run < RUNS; run ++ ) {

			const bin = Math.round( ( estimate( SAMPLERS[ side ]( rng( RUN_SEED + run ) ) ) - TRUTH ) * PLOT.unit / 19 ), height = stacks.get( bin ) ?? 0;

			if ( Math.abs( bin * 19 ) > SIZE / 2 - 10 || height * 18 > PLOT.y - PLOT.top - 20 ) throw new Error( 'stratified-sampling: an estimate does not fit the plot.' );

			stacks.set( bin, height + 1 );
			dots.push( circle( x + bin * 19, PLOT.y - 14 - height * 18, 8, { fill: color, cls: 'run' } ) );

		}

		d.add( group( null, [
			line( left, PLOT.y, left + SIZE, PLOT.y, { stroke: C.faint, sw: 4 } ),
			line( x, PLOT.top, x, PLOT.y, { stroke: C.ink, sw: 4, dash: '10 8' } ),
			text( x, PLOT.top - 12, 'true area', { size: 34, anchor: 'middle', fill: C.dim } ),
			dots,
		], { cls: 'plot' } ) );

	} );

	const fix = d.cue( 'The fix is simple' ), one = d.cue( 'put exactly one sample' ), where = d.cue( 'at a random position' ), covered = d.cue( 'But every region is covered' ), lands = d.cue( 'so the estimate lands' );

	tl.set( '.plot, .disc', { opacity: 0 }, 0 );

	// the random points: a clump, and a hole
	tl.to( '#jittered', { opacity: 0.15, duration: 0.3 }, 0.9 );
	tl.to( '#clump, #hole', { opacity: 0, duration: 0.3 }, 0.9 );
	tl.to( '#clump', { opacity: 1, duration: 0.3 }, d.cue( 'bunch up in some places' ) );
	tl.to( '#hole', { opacity: 1, duration: 0.3 }, d.cue( 'leave holes in others' ) );
	tl.pulse( '#hole', d.cue( 'a hole is a part' ) + 0.3, { amount: 1.15 } );

	// the grid, and a point in each cell: at its middle, then at a random position in it
	tl.to( '#random', { opacity: 0.2, duration: 0.3 }, fix );
	tl.to( '.cell, .sample', { opacity: 0, duration: 0.2 }, fix );
	tl.to( '#jittered', { opacity: 1, duration: 0.3 }, fix + 0.3 );
	tl.to( '.cell', { opacity: 1, duration: 0.2, stagger: 0.08 }, d.cue( 'Divide the area' ) );

	jittered.forEach( ( [ x, y ], i ) => {

		const middle = { x: ( ( i % GRID + 0.5 ) / GRID - x ) * SIZE, y: ( ( Math.floor( i / GRID ) + 0.5 ) / GRID - y ) * SIZE };

		tl.fromTo( `#s${ i }`, { opacity: 0, ...middle }, { opacity: 1, ...middle, duration: 0.15, immediateRender: false }, one + i * Math.min( 0.04, ( where - one - 0.3 ) / COUNT ) );
		tl.to( `#s${ i }`, { x: 0, y: 0, duration: 0.6, ease: 'power2.out' }, where );

	} );

	// both estimate the area of a disc
	tl.to( '#random', { opacity: 1, duration: 0.3 }, covered );
	tl.to( '#clump, #hole', { opacity: 0, duration: 0.3 }, lands - 0.3 );
	tl.to( '.disc, .plot', { opacity: 1, duration: 0.3 }, lands );
	tl.fromTo( '.run', { opacity: 0 }, { opacity: 1, duration: 0.15, stagger: 0.04, immediateRender: false }, lands + 0.3 );

	// back to the first picture
	tl.to( '.plot, .disc', { opacity: 0, duration: 0.3 }, d.duration - 0.7 );
	tl.to( '#clump, #hole', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
