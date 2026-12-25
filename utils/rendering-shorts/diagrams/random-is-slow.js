// The error of an average against the number of samples, on logarithmic axes: random samples, with a staircase of "four
// times the samples, half the error", and a low-discrepancy sequence (Sobol), which falls faster. Between them, as many
// random points in a square, with the empty cells and the crowded cells of a grid lit, move to the points of the
// sequence; and an error in blotches and one in fine grain are blurred. The errors are those of the integral of
// exp( - x² - y² ) over the unit square, as the root mean square of many seeded runs (of the sequence: many random
// shifts). The curves, the points and the blur are computed, and what is said of them is checked.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const SIZES = [ 4, 16, 64, 256, 1024, 4096 ], RUNS = 400;
const PLOT = { x0: 200, x1: 950, y0: 600, y1: 1100 };
const SQ = { x: 220, y: 480, s: 640 }, COUNT = 64, CELLS = 8, R = 11;
const N = 12, DUO = { y: 640, s: 420, left: 90, right: 570 }, LEVEL = 0.17;

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

const fract = ( v ) => v - Math.floor( v );

// The direction numbers of the first two dimensions of the Sobol sequence, and point i of it.
const DIRECTIONS = [[], []];

for ( let j = 0, m = 1; j < 32; j ++ ) {

	DIRECTIONS[ 0 ].push( 1 << ( 31 - j ) >>> 0 );
	DIRECTIONS[ 1 ].push( m << ( 31 - j ) >>> 0 );
	m = ( m ^ m << 1 ) >>> 0;

}

const sobol = ( i ) => DIRECTIONS.map( ( numbers ) => {

	let x = 0;

	for ( let j = 0; i >> j; j ++ ) if ( i >> j & 1 ) x ^= numbers[ j ];

	return ( x >>> 0 ) / 4294967296;

} );

// What is integrated, and its integral over the unit square: the square of that of exp( - x² ), by Simpson's rule.
const f = ( x, y ) => Math.exp( - x * x - y * y );

function truth() {

	const steps = 1000;
	let sum = 0;

	for ( let i = 0; i <= steps; i ++ ) sum += Math.exp( - ( ( i / steps ) ** 2 ) ) * ( i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2 );

	return ( sum / steps / 3 ) ** 2;

}

// The root mean square error of the average of f, for each size: of random samples, and of the sequence shifted at random.
function errors() {

	const exact = truth(), sequence = Array.from( { length: SIZES.at( - 1 ) }, ( _, i ) => sobol( i ) );

	return SIZES.map( ( size ) => {

		let random = 0, even = 0;

		for ( let run = 0; run < RUNS; run ++ ) {

			const next = rng( 1000 + run ), dx = next(), dy = next();
			let a = 0, b = 0;

			for ( let i = 0; i < size; i ++ ) {

				a += f( next(), next() );
				b += f( fract( sequence[ i ][ 0 ] + dx ), fract( sequence[ i ][ 1 ] + dy ) );

			}

			random += ( a / size - exact ) ** 2 / RUNS;
			even += ( b / size - exact ) ** 2 / RUNS;

		}

		return [ Math.sqrt( random ), Math.sqrt( even ) ];

	} );

}

// A blur of a grid that tiles: the weights 1 2 1 along each axis.
const blur = ( grid ) => grid.map( ( _, i ) => {

	let sum = 0;

	for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) sum += grid[ ( Math.floor( i / N ) + v + N ) % N * N + ( i % N + u + N ) % N ] * ( 2 - Math.abs( u ) ) * ( 2 - Math.abs( v ) ) / 16;

	return sum;

} );

const rms = ( grid ) => Math.sqrt( grid.reduce( ( sum, v ) => sum + v * v, 0 ) / grid.length );

// A grid with a mean of zero and a root mean square of LEVEL.
function level( grid ) {

	const mean = grid.reduce( ( a, b ) => a + b ) / grid.length, centred = grid.map( ( v ) => v - mean ), scale = LEVEL / rms( centred );

	return centred.map( ( v ) => v * scale );

}

export default function ( d ) {

	const { tl } = d, all = errors();

	// four times the samples halves the random error, and the sequence is closer at every size and falls about twice as fast
	for ( let i = 1; i < SIZES.length; i ++ ) {

		const ratio = all[ i - 1 ][ 0 ] / all[ i ][ 0 ];
		if ( ratio < 1.75 || ratio > 2.3 ) throw new Error( `random-is-slow: four times the samples do not halve the random error (${ ratio }).` );

	}

	const slope = ( k ) => Math.log( all.at( - 1 )[ k ] / all[ 0 ][ k ] ) / Math.log( SIZES.at( - 1 ) / SIZES[ 0 ] );

	if ( all.some( ( [ random, even ] ) => even >= random ) || slope( 1 ) > - 0.85 || slope( 0 ) < - 0.55 ) throw new Error( `random-is-slow: the sequence does not fall much faster (${ slope( 0 ) }, ${ slope( 1 ) }).` );

	// the plot: the first and the last picture
	const logs = all.flat().map( Math.log ), lo = Math.min( ...logs ), hi = Math.max( ...logs );
	const px = ( i ) => PLOT.x0 + 30 + ( PLOT.x1 - PLOT.x0 - 30 ) * i / ( SIZES.length - 1 ), py = ( e ) => PLOT.y0 + 20 + ( PLOT.y1 - PLOT.y0 - 40 ) * ( hi - Math.log( e ) ) / ( hi - lo );
	const curve = ( k, id, stroke ) => path( 'M ' + all.map( ( e, i ) => `${ px( i ).toFixed( 1 ) } ${ py( e[ k ] ).toFixed( 1 ) }` ).join( ' L ' ), { id, stroke, sw: 9, pathLength: 1, dash: 1, 'stroke-dashoffset': 0 } );
	const SAME = 3, less = Math.round( all[ SAME ][ 0 ] / all[ SAME ][ 1 ] );

	// the staircase over the random curve: across by four times the samples, down by the error that is left
	const stairs = SIZES.slice( 1 ).map( ( _, i ) => path( `M ${ px( i ).toFixed( 1 ) } ${ ( py( all[ i ][ 0 ] ) - 22 ).toFixed( 1 ) } H ${ px( i + 1 ).toFixed( 1 ) } V ${ ( py( all[ i + 1 ][ 0 ] ) - 22 ).toFixed( 1 ) }`, { stroke: C.ink, sw: 5, cls: 'stair' } ) );

	d.add( group( 'plot', [
		line( PLOT.x0, PLOT.y0, PLOT.x0, PLOT.y1, { stroke: C.dim, sw: 6 } ), line( PLOT.x0, PLOT.y1, PLOT.x1, PLOT.y1, { stroke: C.dim, sw: 6 } ),
		text( PLOT.x0 - 40, ( PLOT.y0 + PLOT.y1 ) / 2, 'error', { size: 44, weight: 700, anchor: 'middle', fill: C.dim, transform: `rotate( -90 ${ PLOT.x0 - 40 } ${ ( PLOT.y0 + PLOT.y1 ) / 2 } )` } ),
		text( PLOT.x1, PLOT.y1 + 62, 'more samples →', { size: 44, weight: 700, anchor: 'end', fill: C.dim } ),
		group( 'stairs', [
			stairs,
			text( ( px( 1 ) + px( 2 ) ) / 2, py( all[ 1 ][ 0 ] ) - 44, '×4', { size: 46, weight: 700, anchor: 'middle', cls: 'stair' } ),
			text( px( 2 ) + 16, ( py( all[ 1 ][ 0 ] ) + py( all[ 2 ][ 0 ] ) ) / 2 - 12, '÷2', { size: 46, weight: 700, cls: 'stair' } ),
		] ),
		curve( 0, 'curve-r', C.bounce ), curve( 1, 'curve-q', C.sun ),
		text( px( 5 ) + 40, py( all[ 4 ][ 0 ] ) - 54, 'random', { id: 'name-r', size: 46, weight: 700, anchor: 'end', fill: C.bounce } ),
		text( px( 3 ) - 6, py( all[ 4 ][ 1 ] ) + 24, 'low-discrepancy', { id: 'name-q', size: 46, weight: 700, anchor: 'end', fill: C.sun } ),
		group( 'same', [
			line( px( SAME ), py( all[ SAME ][ 0 ] ) + 14, px( SAME ), py( all[ SAME ][ 1 ] ) - 14, { stroke: C.good, sw: 8, dash: '4 16' } ),
			circle( px( SAME ), py( all[ SAME ][ 0 ] ), 15, { fill: C.bounce, stroke: C.ground, sw: 5 } ), circle( px( SAME ), py( all[ SAME ][ 1 ] ), 15, { fill: C.sun, stroke: C.ground, sw: 5 } ),
			rect( px( SAME ) + 26, py( all[ SAME ][ 0 ] ) + 100, 276, 70, { fill: C.ground, rx: 10 } ),
			text( px( SAME ) + 40, py( all[ SAME ][ 0 ] ) + 150, `${ less }× less`, { size: 46, weight: 700, fill: C.good } ),
		] ),
	] ) );

	// as many points in a square: random ones, which move to those of the sequence
	const next = rng( 5 ), scattered = Array.from( { length: COUNT }, () => [ next(), next() ] ), even = Array.from( { length: COUNT }, ( _, i ) => sobol( i ) );
	const counts = ( points ) => points.reduce( ( all, [ x, y ] ) => ( all[ Math.floor( y * CELLS ) * CELLS + Math.floor( x * CELLS ) ] ++, all ), Array( CELLS * CELLS ).fill( 0 ) );
	const crowd = counts( scattered ), empty = crowd.filter( ( count ) => count === 0 ).length;

	if ( counts( even ).some( ( count ) => count !== 1 ) || empty < COUNT / 4 || ! crowd.some( ( count ) => count >= 3 ) ) throw new Error( 'random-is-slow: the random points do not clump and leave gaps, or the sequence does.' );

	// each point of the sequence is reached by the nearest random point that is still free
	const free = scattered.map( ( _, i ) => i ), from = even.map( ( target ) => {

		const nearest = free.reduce( ( best, i ) => Math.hypot( scattered[ i ][ 0 ] - target[ 0 ], scattered[ i ][ 1 ] - target[ 1 ] ) < Math.hypot( scattered[ best ][ 0 ] - target[ 0 ], scattered[ best ][ 1 ] - target[ 1 ] ) ? i : best );

		free.splice( free.indexOf( nearest ), 1 );
		return scattered[ nearest ];

	} );

	const S = SQ.s, side = S / CELLS, at = ( [ x, y ] ) => [ + ( SQ.x + R + 4 + x * ( S - 2 * R - 8 ) ).toFixed( 1 ), + ( SQ.y + S - R - 4 - y * ( S - 2 * R - 8 ) ).toFixed( 1 ) ];
	const cell = ( i, opts ) => rect( SQ.x + ( i % CELLS ) * side + 5, SQ.y + S - ( Math.floor( i / CELLS ) + 1 ) * side + 5, side - 10, side - 10, opts );

	d.add( group( 'points', [
		text( SQ.x + S / 2, SQ.y - 26, 'random', { id: 'kind-r', size: 48, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( SQ.x + S / 2, SQ.y - 26, 'low-discrepancy', { id: 'kind-q', size: 48, weight: 700, anchor: 'middle', fill: C.sun } ),
		rect( SQ.x, SQ.y, S, S, { fill: C.panel } ),
		Array.from( { length: CELLS - 1 }, ( _, i ) => [ line( SQ.x + ( i + 1 ) * side, SQ.y, SQ.x + ( i + 1 ) * side, SQ.y + S, { stroke: C.edge, sw: 4 } ), line( SQ.x, SQ.y + ( i + 1 ) * side, SQ.x + S, SQ.y + ( i + 1 ) * side, { stroke: C.edge, sw: 4 } ) ] ),
		crowd.map( ( count, i ) => count === 0 ? cell( i, { fill: C.warn, 'fill-opacity': 0.55, cls: 'gap' } ) : count >= 3 ? cell( i, { stroke: C.warn, sw: 7, cls: 'clump' } ) : '' ),
		rect( SQ.x, SQ.y, S, S, { stroke: C.ink, sw: 6 } ),
		from.map( ( p, i ) => circle( ...at( p ), R, { id: `s${ i }`, fill: C.bounce } ) ),
		text( SQ.x + S / 2, SQ.y + S + 58, `${ empty } of ${ CELLS * CELLS } cells empty`, { id: 'empty', size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( SQ.x + S / 2, SQ.y + S + 58, 'no cell empty', { id: 'full', size: 44, weight: 700, anchor: 'middle', fill: C.good } ),
	] ) );

	// the same amount of error as blotches and as fine grain, and each after a blur
	const noise = ( seed ) => Array.from( { length: N * N }, ( ( random ) => () => random() - 0.5 )( rng( seed ) ) ), less2 = ( a, b ) => a.map( ( v, i ) => v - b[ i ] );
	const sharp = less2( noise( 1 ), blur( noise( 1 ) ) ), grain = level( less2( sharp, blur( sharp ) ) ), blotches = level( blur( blur( blur( noise( 2 ) ) ) ) );
	const left = [ blotches, grain ].map( ( grid ) => rms( blur( grid ) ) / LEVEL );

	if ( Math.abs( rms( grain ) - rms( blotches ) ) > 1e-9 || Math.max( ...grain.map( Math.abs ), ...blotches.map( Math.abs ) ) > 0.5 ) throw new Error( 'random-is-slow: the two errors are not as large.' );
	if ( left[ 1 ] > 0.25 * left[ 0 ] ) throw new Error( `random-is-slow: the blur does not remove the fine grain (${ left }).` );

	const grey = ( v ) => `rgb(${ Array( 3 ).fill( Math.round( ( 0.5 + v ) * 255 ) ).join( ',' ) })`, small = DUO.s / N;
	const grid = ( id, x0, values ) => group( id, values.map( ( v, i ) => rect( x0 + ( i % N ) * small, DUO.y + Math.floor( i / N ) * small, small + 0.5, small + 0.5, { fill: grey( v ) } ) ), { 'shape-rendering': 'crispEdges' } );
	const pair = ( x0, values, name, share, fill ) => [
		text( x0 + DUO.s / 2, DUO.y - 34, name, { size: 48, weight: 700, anchor: 'middle' } ),
		grid( null, x0, values ), grid( null, x0, blur( values ) ).replace( '<g', '<g class="blurred"' ),
		rect( x0, DUO.y, DUO.s, DUO.s, { stroke: C.ink, sw: 6 } ),
		text( x0 + DUO.s / 2, DUO.y + DUO.s + 62, `${ Math.round( share * 100 ) }% left`, { size: 46, weight: 700, anchor: 'middle', fill, cls: 'share' } ),
	];

	d.add( group( 'grain', [
		pair( DUO.left, blotches, 'blotches', left[ 0 ], C.warn ), pair( DUO.right, grain, 'fine grain', left[ 1 ], C.good ),
		text( 540, DUO.y + DUO.s + 62, 'the same error', { id: 'before', size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
		text( 540, DUO.y + DUO.s + 130, 'after a blur', { id: 'after', size: 46, weight: 700, anchor: 'middle', fill: C.dim } ),
	] ) );

	const four = d.cue( 'Four times' ), because = d.cue( 'That\'s because' ), spread = d.cue( 'Spread the samples' ), falls = d.cue( 'and the error falls' ), same = d.cue( 'the same samples' );
	const arrange = d.cue( 'Or arrange' ), blurred = d.cue( 'and a blur' ), easiest = d.cue( 'Random is the easiest' );
	const draw = ( id, t, duration ) => {

		tl.set( id, { strokeDashoffset: 1, opacity: 1 }, t - 0.05 );
		tl.to( id, { strokeDashoffset: 0, duration, ease: 'power1.inOut' }, t );

	};

	tl.set( '#points, #kind-q, .gap, .clump, #empty, #full, #grain, .blurred, .share, #after, #same', { opacity: 0 }, 0 );

	// the random curve alone, and its staircase
	tl.to( '#curve-q, #name-q, #stairs, #curve-r', { opacity: 0, duration: 0.3 }, 0.6 );
	draw( '#curve-r', d.cue( 'the noise shrinks' ) - 0.4, 1.6 );
	tl.set( '.stair', { opacity: 0 }, four - 0.2 );
	tl.set( '#stairs', { opacity: 1 }, four - 0.1 );
	tl.to( '.stair', { opacity: 1, duration: 0.25, stagger: 0.2 }, four );

	// random points: crowded cells and empty cells
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, because - 0.3 );
	tl.to( '#points', { opacity: 1, duration: 0.3 }, because );
	tl.to( '.clump', { opacity: 1, duration: 0.3 }, d.cue( 'clump,' ) );
	tl.to( '.gap, #empty', { opacity: 1, duration: 0.3 }, d.cue( 'leave gaps' ) );
	tl.pulse( '.gap', d.cue( 'where the error hides' ), { amount: 1.15 } );

	// the points move to those of the sequence
	tl.to( '.gap, .clump, #empty, #kind-r', { opacity: 0, duration: 0.4 }, spread );
	even.forEach( ( p, i ) => tl.to( `#s${ i }`, { attr: { cx: at( p )[ 0 ], cy: at( p )[ 1 ], fill: C.sun }, duration: 1, ease: 'power2.inOut' }, spread + 0.2 ) );
	tl.to( '#kind-q', { opacity: 1, duration: 0.3 }, d.cue( 'with a low-discrepancy' ) );
	tl.to( '#full', { opacity: 1, duration: 0.3 }, d.cue( 'with a low-discrepancy' ) + 0.5 );

	// its error falls faster
	tl.to( '#points', { opacity: 0, duration: 0.3 }, falls - 0.3 );
	tl.to( '#stairs', { opacity: 0, duration: 0.2 }, falls - 0.3 );
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, falls );
	draw( '#curve-q', falls + 0.2, 1.3 );
	tl.to( '#name-q', { opacity: 1, duration: 0.3 }, falls + 0.8 );
	tl.to( '#same', { opacity: 1, duration: 0.3 }, same );

	// blotches and fine grain, and a blur
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, arrange - 0.3 );
	tl.to( '#grain', { opacity: 1, duration: 0.3 }, arrange );
	tl.to( '.blurred, .share, #after', { opacity: 1, duration: 0.6 }, blurred );
	tl.to( '#before', { opacity: 0, duration: 0.3 }, blurred );

	// back to the first picture
	tl.to( '#grain', { opacity: 0, duration: 0.3 }, easiest - 0.3 );
	tl.set( '#same', { opacity: 0 }, easiest - 0.1 );
	tl.to( '#plot, #stairs', { opacity: 1, duration: 0.3 }, easiest );

}
