// One square, half filled with random points and half with the points of a low-discrepancy sequence (R2), and then five
// small pictures, one for each property of good samples. Fair: the running average of samples that miss a region, and
// of samples that do not. Even: random and evenly spread samples on a line, with their largest gap and their error.
// Uncorrelated: pixels that each have their own offset, and pixels whose offsets line up. Fine-grained: an error in fine
// grain, before and after a blur. Progressive: half the points of a grid filled row by row, and of a sequence.
// Every point, curve and pixel is computed from seeded numbers, and what each picture claims is checked.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const SQ = { x: 220, y: 500, s: 640 }, COUNT = 80;
const STRIP = { x: 90, y: 570, w: 900, h: 90 }, MISSED = 0.75, RUN = 200, TICKS = 40;
const PLOT = { x0: 150, x1: 960, y0: 730, y1: 1150, lo: 0.25, hi: 0.65 };
const LINE = { x0: 130, x1: 950, y: [ 620, 930 ] }, ON_LINE = 16;
const N = 12, GRID = { x: 228, y: 540, cell: 52 };
const PAIR = { y: 640, s: 384, left: 90, right: 606 };
const HALF = { y: 620, s: 400, left: 90, right: 590 }, SIDE = 4;

const PHI = ( Math.sqrt( 5 ) - 1 ) / 2, PLASTIC = 1.324717957244746;

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

const fract = ( v ) => v - Math.floor( v );
const mean = ( values ) => values.reduce( ( a, b ) => a + b, 0 ) / values.length;
const rms = ( values ) => Math.sqrt( mean( values.map( ( v ) => v * v ) ) );
const uniform = ( count, seed ) => Array.from( { length: count }, ( ( random ) => () => [ random(), random() ] )( rng( seed ) ) );

// The R2 sequence (Roberts): steps by the powers of the inverse of the plastic number.
const r2 = ( count ) => Array.from( { length: count }, ( _, i ) => [ fract( 0.5 + ( i + 1 ) / PLASTIC ), fract( 0.5 + ( i + 1 ) / PLASTIC ** 2 ) ] );

const closest = ( points ) => Math.min( ...points.flatMap( ( a, i ) => points.slice( 0, i ).map( ( b ) => Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] ) ) ) );

// The radius of the largest circle inside the unit square with no point in it, searched on a grid.
function hole( points ) {

	let best = 0;

	for ( let i = 1; i < 40; i ++ ) for ( let j = 1; j < 40; j ++ ) best = Math.max( best, Math.min( i / 40, j / 40, 1 - i / 40, 1 - j / 40, ...points.map( ( p ) => Math.hypot( p[ 0 ] - i / 40, p[ 1 ] - j / 40 ) ) ) );

	return best;

}

// The largest gap of values on a line from 0 to 1, as [ start, length ].
function largestGap( values ) {

	const sorted = [ 0, ...values, 1 ].sort( ( a, b ) => a - b );

	return sorted.slice( 1 ).map( ( v, i ) => [ sorted[ i ], v - sorted[ i ] ] ).reduce( ( best, gap ) => gap[ 1 ] > best[ 1 ] ? gap : best );

}

// A blur of a grid that tiles: the weights 1 2 1 along each axis.
const blur = ( grid ) => grid.map( ( _, i ) => {

	let sum = 0;

	for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) sum += grid[ ( Math.floor( i / N ) + v + N ) % N * N + ( i % N + u + N ) % N ] * ( 2 - Math.abs( u ) ) * ( 2 - Math.abs( v ) ) / 16;

	return sum;

} );

// An integer hash (PCG), for the offset of a pixel.
function pcg( v ) {

	const state = Math.imul( v, 747796405 ) + 2891336453 >>> 0, word = Math.imul( state >>> ( state >>> 28 ) + 4 ^ state, 277803737 ) >>> 0;

	return ( word >>> 22 ^ word ) >>> 0;

}

export default function ( d ) {

	const { tl } = d, grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( Math.min( 1, Math.max( 0, v ) ) * 255 ) ).join( ',' ) })`;
	const title = ( label ) => text( 90, 490, label, { size: 68, weight: 900, fill: C.sun } );

	// the first picture: random points on the left of a square, a sequence on the right, as many of each over the whole square
	const scattered = uniform( COUNT, 12 ), spread = r2( COUNT );

	if ( closest( spread ) < 3 * closest( scattered ) || hole( spread ) > 0.75 * hole( scattered ) ) throw new Error( 'good-random: the sequence is not clearly more even than the random points.' );

	const S = SQ.s, at = ( [ x, y ], r ) => [ SQ.x + r + 4 + x * ( S - 2 * r - 8 ), SQ.y + S - r - 4 - y * ( S - 2 * r - 8 ) ];

	d.add( group( 's0', [
		rect( SQ.x, SQ.y, S, S, { fill: C.panel } ),
		group( 'bad', [
			scattered.filter( ( p ) => p[ 0 ] < 0.5 ).map( ( p ) => circle( ...at( p, 13 ), 13, { fill: C.warn } ) ),
			text( SQ.x + S / 4, SQ.y + S + 62, 'random', { size: 50, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'good', [
			spread.filter( ( p ) => p[ 0 ] >= 0.5 ).map( ( p ) => circle( ...at( p, 13 ), 13, { fill: C.good } ) ),
			text( SQ.x + S * 3 / 4, SQ.y + S + 62, 'good', { size: 50, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
		line( SQ.x + S / 2, SQ.y, SQ.x + S / 2, SQ.y + S, { stroke: C.ink, sw: 6 } ),
		rect( SQ.x, SQ.y, S, S, { stroke: C.ink, sw: 6 } ),
	] ) );

	// 1. fair: a ramp of brightness, samples that never land in its last quarter, and the running averages
	const fair = ( ( random ) => Array.from( { length: RUN }, () => random() ) )( rng( 3 ) ), unfair = fair.map( ( v ) => v * MISSED );
	const running = ( values ) => values.map( ( _, i ) => mean( values.slice( 0, i + 1 ) ) ), averages = [ running( fair ), running( unfair ) ];

	if ( Math.abs( averages[ 0 ].at( - 1 ) - 0.5 ) > 0.03 || averages[ 1 ].slice( RUN / 4 ).some( ( v ) => v > 0.42 ) ) throw new Error( 'good-random: the fair average is not at the truth, or the unfair one is.' );

	const px = ( i ) => PLOT.x0 + 10 + ( PLOT.x1 - PLOT.x0 - 10 ) * i / ( RUN - 1 ), py = ( v ) => PLOT.y1 - ( PLOT.y1 - PLOT.y0 ) * ( Math.min( PLOT.hi, Math.max( PLOT.lo, v ) ) - PLOT.lo ) / ( PLOT.hi - PLOT.lo );
	const curve = ( k, stroke ) => path( 'M ' + averages[ k ].map( ( v, i ) => `${ px( i ).toFixed( 1 ) } ${ py( v ).toFixed( 1 ) }` ).join( ' L ' ), { stroke, sw: 8, draw: true, cls: `avg${ k }` } );
	const bands = 30;

	d.add( group( 's1', [
		title( 'Fair' ),
		Array.from( { length: bands }, ( _, i ) => rect( STRIP.x + i * STRIP.w / bands, STRIP.y, STRIP.w / bands + 0.5, STRIP.h, { fill: grey( ( i + 0.5 ) / bands ) } ) ),
		unfair.slice( 0, TICKS ).map( ( v ) => line( STRIP.x + v * STRIP.w, STRIP.y - 12, STRIP.x + v * STRIP.w, STRIP.y + STRIP.h + 12, { stroke: C.bounce, sw: 5, cls: 'tick' } ) ),
		rect( STRIP.x, STRIP.y, STRIP.w, STRIP.h, { stroke: C.ink, sw: 5 } ),
		group( 'missed', [
			rect( STRIP.x + MISSED * STRIP.w, STRIP.y - 12, ( 1 - MISSED ) * STRIP.w, STRIP.h + 24, { fill: C.warn, 'fill-opacity': 0.35, stroke: C.warn, sw: 6 } ),
			text( STRIP.x + ( 1 + MISSED ) / 2 * STRIP.w, STRIP.y - 30, 'missed', { size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'averages', [
			line( PLOT.x0, PLOT.y0, PLOT.x0, PLOT.y1, { stroke: C.dim, sw: 5 } ), line( PLOT.x0, PLOT.y1, PLOT.x1, PLOT.y1, { stroke: C.dim, sw: 5 } ),
			text( PLOT.x1, PLOT.y1 + 48, 'more samples →', { size: 38, weight: 700, anchor: 'end', fill: C.dim } ),
			line( PLOT.x0, py( 0.5 ), PLOT.x1, py( 0.5 ), { stroke: C.ink, sw: 5, dash: '18 14' } ),
			text( PLOT.x1, py( 0.5 ) - 22, 'truth', { size: 44, weight: 700, anchor: 'end' } ),
			curve( 1, C.warn ), curve( 0, C.good ),
			text( PLOT.x1, py( 0.5 ) + 56, 'fair', { size: 44, weight: 700, anchor: 'end', fill: C.good, cls: 'avg-name' } ),
			text( PLOT.x1, py( averages[ 1 ].at( - 1 ) ) + 58, 'unfair', { size: 44, weight: 700, anchor: 'end', fill: C.warn, cls: 'avg-name' } ),
		] ),
	] ) );

	// 2. even: random samples on a line and evenly spread ones (steps by the golden ratio), their largest gap, and the error
	// of the average of x² from them, over many seeds
	const error = ( sampler ) => rms( Array.from( { length: 400 }, ( _, run ) => mean( sampler( rng( 100 + run ) ).map( ( x ) => x * x ) ) - 1 / 3 ) );
	const samplers = [
		( random ) => Array.from( { length: ON_LINE }, () => random() ),
		( random ) => Array.from( { length: ON_LINE }, ( ( shift ) => ( _, i ) => fract( shift + i * PHI ) )( random() ) ),
	];
	const lines = samplers.map( ( sampler, k ) => sampler( rng( [ 17, 4 ][ k ] ) ) ), gaps = lines.map( largestGap ), errors = samplers.map( error );

	if ( gaps[ 1 ][ 1 ] > gaps[ 0 ][ 1 ] / 2 || errors[ 1 ] > errors[ 0 ] / 2 ) throw new Error( `good-random: the even samples do not have a smaller gap and error (${ gaps }, ${ errors }).` );

	const lx = ( v ) => LINE.x0 + v * ( LINE.x1 - LINE.x0 ), colors = [ C.warn, C.good ];

	d.add( group( 's2', [
		title( 'Even' ),
		lines.map( ( values, k ) => {

			const y = LINE.y[ k ], [ start, length ] = gaps[ k ];

			return [
				text( LINE.x0, y - 60, [ 'random', 'even' ][ k ], { size: 46, weight: 700, fill: colors[ k ] } ),
				group( null, [
					rect( lx( start ), y - 34, lx( start + length ) - lx( start ), 68, { fill: colors[ k ], 'fill-opacity': 0.3, stroke: colors[ k ], sw: 5 } ),
					text( lx( Math.min( 0.86, Math.max( 0.14, start + length / 2 ) ) ), y + 82, 'largest gap', { size: 38, weight: 700, anchor: 'middle', fill: colors[ k ] } ),
				], { cls: `gap gap${ k }` } ),
				line( LINE.x0, y, LINE.x1, y, { stroke: C.dim, sw: 6 } ), line( LINE.x0, y - 24, LINE.x0, y + 24, { stroke: C.dim, sw: 6 } ), line( LINE.x1, y - 24, LINE.x1, y + 24, { stroke: C.dim, sw: 6 } ),
				values.map( ( v ) => circle( lx( v ), y, 15, { fill: colors[ k ], stroke: C.ground, sw: 4 } ) ),
				group( null, [
					text( LINE.x0, y + 156, 'error', { size: 42, weight: 700, fill: C.dim } ),
					rect( LINE.x0 + 150, y + 122, 660 * errors[ k ] / errors[ 0 ], 44, { fill: colors[ k ], rx: 6 } ),
				], { cls: 'error' } ),
			];

		} ),
	] ) );

	// 3. uncorrelated: each pixel has an offset into the sequence. Hashed from both of its coordinates, every pixel has
	// its own; hashed from their sum, every pixel of a diagonal has the same one
	const own = Array.from( { length: N * N }, ( _, i ) => pcg( i % N + pcg( Math.floor( i / N ) ) ) / 4294967296 ), aligned = own.map( ( _, i ) => pcg( i % N + Math.floor( i / N ) ) / 4294967296 );
	const alike = ( grid ) => grid.filter( ( v, i ) => i % N < N - 1 && i >= N && Math.abs( v - grid[ i - N + 1 ] ) < 1e-9 ).length / ( ( N - 1 ) * ( N - 1 ) );

	if ( alike( aligned ) !== 1 || alike( own ) !== 0 ) throw new Error( 'good-random: the offsets that line up do not make stripes, or the hashed ones do.' );

	const pixels = ( id, x0, y0, cell, values ) => group( id, values.map( ( v, i ) => rect( x0 + ( i % N ) * cell, y0 + Math.floor( i / N ) * cell, cell + 0.5, cell + 0.5, { fill: grey( v ) } ) ), { 'shape-rendering': 'crispEdges' } );

	d.add( group( 's3', [
		title( 'Uncorrelated' ),
		pixels( null, GRID.x, GRID.y, GRID.cell, own ), pixels( 'aligned', GRID.x, GRID.y, GRID.cell, aligned ),
		rect( GRID.x, GRID.y, N * GRID.cell, N * GRID.cell, { stroke: C.ink, sw: 6 } ),
	] ) );

	// 4. fine-grained: white noise less its blur, twice, and what a blur leaves of it
	const white = ( ( random ) => Array.from( { length: N * N }, () => random() - 0.5 ) )( rng( 1 ) ), less = ( a, b ) => a.map( ( v, i ) => v - b[ i ] );
	const sharp = less( white, blur( white ) ), sharper = less( sharp, blur( sharp ) ), grain = sharper.map( ( v ) => v * 0.17 / rms( sharper ) ), left = rms( blur( grain ) ) / rms( grain );

	if ( left > 0.25 || Math.max( ...grain.map( Math.abs ) ) > 0.5 ) throw new Error( `good-random: the blur does not remove the grain (${ left }).` );

	const small = PAIR.s / N, mid = PAIR.y + PAIR.s / 2;

	d.add( group( 's4', [
		title( 'Fine-grained' ),
		pixels( null, PAIR.left, PAIR.y, small, grain.map( ( v ) => 0.5 + v ) ), rect( PAIR.left, PAIR.y, PAIR.s, PAIR.s, { stroke: C.ink, sw: 6 } ),
		text( PAIR.left + PAIR.s / 2, PAIR.y + PAIR.s + 62, 'the error', { size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'blurred', [
			arrow( PAIR.left + PAIR.s + 22, mid, PAIR.right - 22, mid, { stroke: C.sun, sw: 8, head: 26 } ),
			text( ( PAIR.left + PAIR.s + PAIR.right ) / 2, mid - 34, 'blur', { size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
			pixels( null, PAIR.right, PAIR.y, small, blur( grain ).map( ( v ) => 0.5 + v ) ), rect( PAIR.right, PAIR.y, PAIR.s, PAIR.s, { stroke: C.ink, sw: 6 } ),
			text( PAIR.right + PAIR.s / 2, PAIR.y + PAIR.s + 62, `${ Math.round( left * 100 ) }% left`, { size: 46, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
	] ) );

	// 5. progressive: the first half of a grid filled row by row, and of the sequence
	const rows = Array.from( { length: SIDE * SIDE }, ( _, i ) => [ ( i % SIDE + 0.5 ) / SIDE, ( Math.floor( i / SIDE ) + 0.5 ) / SIDE ] ), sets = [ rows, r2( SIDE * SIDE ) ], STOP = SIDE * SIDE / 2;

	for ( let k = SIDE; k <= STOP; k ++ ) if ( hole( sets[ 1 ].slice( 0, k ) ) > hole( sets[ 0 ].slice( 0, k ) ) ) throw new Error( `good-random: the first ${ k } points of the sequence are not more even than those of the grid.` );

	d.add( group( 's5', [
		title( 'Progressive' ),
		sets.map( ( points, k ) => {

			const x0 = [ HALF.left, HALF.right ][ k ], to = ( [ x, y ] ) => [ x0 + 24 + x * ( HALF.s - 48 ), HALF.y + HALF.s - 24 - y * ( HALF.s - 48 ) ];

			return [
				rect( x0, HALF.y, HALF.s, HALF.s, { fill: C.panel, stroke: C.ink, sw: 6 } ),
				points.map( ( p ) => circle( ...to( p ), 15, { fill: 'none', stroke: C.faint, sw: 5 } ) ),
				points.slice( 0, STOP ).map( ( p, i ) => circle( ...to( p ), 17, { fill: colors[ k ], cls: `taken t${ i }` } ) ),
				text( x0 + HALF.s / 2, HALF.y - 30, [ 'row by row', 'a sequence' ][ k ], { size: 46, weight: 700, anchor: 'middle', fill: colors[ k ] } ),
			];

		} ),
		text( 540, HALF.y + HALF.s + 74, 'stopped halfway', { id: 'stopped', size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
	] ) );

	const starts = [ d.cue( 'So the samples must' ), d.cue( 'They should spread' ), d.cue( 'Pixels, dimensions' ), d.cue( 'The leftover error' ), d.cue( 'And the first few' ) ], back = d.duration - 0.9;

	tl.set( '#s1, #s2, #s3, #s4, #s5, #missed, #averages, .avg-name, .gap, .error, #aligned, #blurred, .taken, #stopped', { opacity: 0 }, 0 );

	// the first picture: random is not what is wanted
	tl.to( '#good', { opacity: 0.25, duration: 0.3 }, 0.6 );
	tl.to( '#good', { opacity: 1, duration: 0.3 }, d.cue( 'It wants samples' ) );
	tl.to( '#bad', { opacity: 0.25, duration: 0.3 }, d.cue( 'It wants samples' ) );

	// one picture at a time
	starts.forEach( ( start, i ) => {

		tl.to( i === 0 ? '#s0' : `#s${ i }`, { opacity: 0, duration: 0.3 }, start - 0.3 );
		tl.to( `#s${ i + 1 }`, { opacity: 1, duration: 0.3 }, start );

	} );

	tl.to( '#s5', { opacity: 0, duration: 0.3 }, back - 0.3 );
	tl.set( '#bad', { opacity: 1 }, back - 0.1 );
	tl.to( '#s0', { opacity: 1, duration: 0.3 }, back );

	// fair: the samples, the region they miss, and where their average goes
	tl.fromTo( '.tick', { opacity: 0 }, { opacity: 1, duration: 0.15, stagger: 0.03, immediateRender: false }, starts[ 0 ] + 0.2 );
	tl.to( '#missed', { opacity: 1, duration: 0.3 }, d.cue( 'fairly' ) );
	tl.to( '#averages', { opacity: 1, duration: 0.3 }, d.cue( 'or the average' ) - 0.2 );
	tl.draw( '.avg0', d.cue( 'or the average' ), { duration: 1.2 } );
	tl.draw( '.avg1', d.cue( 'or the average' ), { duration: 1.2 } );
	tl.to( '.avg-name', { opacity: 1, duration: 0.3 }, d.cue( 'drifts away' ) + 0.4 );

	// even: the gaps, and the errors
	tl.to( '.gap0', { opacity: 1, duration: 0.3 }, d.cue( 'no clumps' ) );
	tl.to( '.gap1', { opacity: 1, duration: 0.3 }, d.cue( 'no clumps' ) + 0.5 );
	tl.to( '.error', { opacity: 1, duration: 0.3, stagger: 0.3 }, d.cue( 'so the error falls' ) );

	// uncorrelated: the offsets line up, and the noise is stripes
	tl.to( '#aligned', { opacity: 1, duration: 0.5 }, d.cue( 'line up' ) );

	// fine-grained: a blur
	tl.to( '#blurred', { opacity: 1, duration: 0.4 }, d.cue( 'that a blur' ) );

	// progressive: both are stopped halfway
	for ( let i = 0; i < STOP; i ++ ) tl.to( `.t${ i }`, { opacity: 1, duration: 0.15 }, starts[ 4 ] + 0.4 + i * ( d.cue( 'so you can stop' ) - starts[ 4 ] - 0.6 ) / STOP );
	tl.to( '#stopped', { opacity: 1, duration: 0.3 }, d.cue( 'so you can stop' ) );

}
