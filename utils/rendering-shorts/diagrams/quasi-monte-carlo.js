// Two squares with the same number of points: seeded random numbers on the left, with their closest pair and their largest
// empty circle marked, and the Halton sequence of bases two and three on the right. Below, the error of each against the
// number of points, on logarithmic axes: the root mean square error of estimating the area of many boxes by counting
// the points inside. The points, the clump, the hole and both curves are computed, and what is said of them is checked.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const SQ = { y: 480, s: 420 }, LEFT = 90, RIGHT = 570, COUNT = 64;
const PLOT = { x0: 250, x1: 960, y0: 950, y1: 1140 }, SIZES = [ 16, 32, 64, 128, 256, 512, 1024, 2048, 4096 ], BOXES = 300, SEEDS = 12;

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

function radicalInverse( i, base ) {

	let f = 1, r = 0;

	while ( i > 0 ) {

		f /= base;
		r += f * ( i % base );
		i = Math.floor( i / base );

	}

	return r;

}

const halton = ( count ) => Array.from( { length: count }, ( _, i ) => [ radicalInverse( i + 1, 2 ), radicalInverse( i + 1, 3 ) ] );

function uniform( count, seed ) {

	const random = rng( seed );
	return Array.from( { length: count }, () => [ random(), random() ] );

}

// The two closest points.
function clump( points ) {

	let best = { dist: Infinity };

	points.forEach( ( a, i ) => points.slice( i + 1 ).forEach( ( b ) => {

		const dist = Math.hypot( a[ 0 ] - b[ 0 ], a[ 1 ] - b[ 1 ] );
		if ( dist < best.dist ) best = { dist, mid: [ ( a[ 0 ] + b[ 0 ] ) / 2, ( a[ 1 ] + b[ 1 ] ) / 2 ] };

	} ) );

	return best;

}

// The largest circle inside the square with no point in it, searched on a grid.
function hole( points ) {

	let best = { r: 0 };

	for ( let i = 1; i < 100; i ++ ) for ( let j = 1; j < 100; j ++ ) {

		const x = i / 100, y = j / 100, r = Math.min( x, y, 1 - x, 1 - y, ...points.map( ( p ) => Math.hypot( p[ 0 ] - x, p[ 1 ] - y ) ) );
		if ( r > best.r ) best = { r, at: [ x, y ] };

	}

	return best;

}

// The root mean square error of the area of boxes from the corner, estimated by the share of the points inside.
function error( points, boxes ) {

	return Math.sqrt( boxes.reduce( ( sum, [ w, h ] ) => sum + ( points.filter( ( p ) => p[ 0 ] < w && p[ 1 ] < h ).length / points.length - w * h ) ** 2, 0 ) / boxes.length );

}

export default function ( d ) {

	const { tl } = d, random = uniform( COUNT, 4 ), fixed = halton( COUNT );
	const pair = clump( random ), gap = hole( random );

	if ( pair.dist > 0.6 * clump( fixed ).dist ) throw new Error( 'quasi-monte-carlo: the random points do not clump more.' );
	if ( gap.r < 1.2 * hole( fixed ).r ) throw new Error( 'quasi-monte-carlo: the random points do not leave a larger hole.' );

	const boxes = uniform( BOXES, 77 );
	const errors = SIZES.map( ( size ) => [
		Math.sqrt( Array.from( { length: SEEDS }, ( _, seed ) => error( uniform( size, 500 + seed ), boxes ) ** 2 ).reduce( ( a, b ) => a + b ) / SEEDS ),
		error( halton( size ), boxes ),
	] );

	// closer for the same number of samples, and it gets there faster: a steeper slope on logarithmic axes
	const slope = ( k ) => Math.log( errors.at( - 1 )[ k ] / errors[ 0 ][ k ] ) / Math.log( SIZES.at( - 1 ) / SIZES[ 0 ] );

	if ( errors.some( ( [ r, q ] ) => q >= r ) || slope( 1 ) > slope( 0 ) - 0.2 ) throw new Error( `quasi-monte-carlo: the sequence is not closer and faster (${ slope( 0 ) }, ${ slope( 1 ) }).` );

	const square = ( x, points, color, cls ) => [
		rect( x, SQ.y, SQ.s, SQ.s, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		points.map( ( p ) => circle( x + p[ 0 ] * SQ.s, SQ.y + SQ.s - p[ 1 ] * SQ.s, 10, { fill: color, cls } ) ),
	];

	const to = ( x, p ) => [ x + p[ 0 ] * SQ.s, SQ.y + SQ.s - p[ 1 ] * SQ.s ];

	d.add(
		group( 'left', [
			text( LEFT + SQ.s / 2, 458, 'random', { size: 44, weight: 700, anchor: 'middle', fill: C.bounce } ),
			square( LEFT, random, C.bounce, 'rp' ),
			circle( ...to( LEFT, gap.at ), gap.r * SQ.s, { id: 'hole', fill: C.warn, 'fill-opacity': 0.18, stroke: C.warn, sw: 6, dash: '14 10' } ),
			circle( ...to( LEFT, pair.mid ), 30, { id: 'clump', fill: 'none', stroke: C.warn, sw: 6 } ),
		] ),
		group( 'right', [
			text( RIGHT + SQ.s / 2, 458, 'low-discrepancy', { id: 'qname', size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
			square( RIGHT, fixed, C.sun, 'qp' ),
		] ),
	);

	// the errors, on logarithmic axes
	const all = errors.flat().map( Math.log ), lo = Math.min( ...all ), hi = Math.max( ...all );
	const px = ( i ) => PLOT.x0 + 20 + ( PLOT.x1 - PLOT.x0 - 40 ) * i / ( SIZES.length - 1 ), py = ( e ) => PLOT.y0 + 10 + ( PLOT.y1 - PLOT.y0 - 30 ) * ( hi - Math.log( e ) ) / ( hi - lo );
	const curve = ( k, id, color ) => path( 'M ' + errors.map( ( e, i ) => `${ px( i ).toFixed( 1 ) } ${ py( e[ k ] ).toFixed( 1 ) }` ).join( ' L ' ), { id, stroke: color, sw: 8, pathLength: 1, dash: 1, 'stroke-dashoffset': 0 } );

	d.add( group( 'plot', [
		line( PLOT.x0, PLOT.y0 - 15, PLOT.x0, PLOT.y1, { stroke: C.dim, sw: 5 } ),
		line( PLOT.x0, PLOT.y1, PLOT.x1, PLOT.y1, { stroke: C.dim, sw: 5 } ),
		text( PLOT.x0 - 24, ( PLOT.y0 + PLOT.y1 ) / 2 + 14, 'error', { size: 40, weight: 700, anchor: 'end', fill: C.dim } ),
		text( PLOT.x1, PLOT.y1 + 48, 'more samples →', { size: 38, weight: 700, anchor: 'end', fill: C.dim } ),
		curve( 0, 'curve-r', C.bounce ),
		curve( 1, 'curve-q', C.sun ),
	] ) );

	const works = d.cue( 'Monte Carlo works' ), stop = d.cue( 'stop using random' ), built = d.cue( 'Use a sequence' ), named = d.cue( 'These are called' ), same = d.cue( 'For the same number' );
	const draw = ( id, t ) => {

		tl.set( id, { strokeDashoffset: 1, opacity: 1 }, t - 0.05 );
		tl.to( id, { strokeDashoffset: 0, duration: 1.4, ease: 'power1.inOut' }, t );

	};

	// the random points: a clump and a hole, and an error that shrinks slowly
	tl.to( '#right', { opacity: 0.2, duration: 0.3 }, 0.5 );
	tl.to( '#plot, #curve-r, #curve-q', { opacity: 0, duration: 0.3 }, 0.5 );
	tl.pulse( '#clump', d.cue( 'they clump' ), { amount: 1.5 } );
	tl.pulse( '#hole', d.cue( 'and they leave holes' ), { amount: 1.15 } );
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, works );
	draw( '#curve-r', works + 0.3 );

	// the sequence, point by point
	tl.to( '#left', { opacity: 0.25, duration: 0.3 }, stop );
	tl.to( '.qp', { opacity: 0, duration: 0.2 }, stop - 0.3 );
	tl.to( '#right', { opacity: 1, duration: 0.3 }, stop );
	tl.to( '.qp', { opacity: 1, duration: 0.2, stagger: ( named - built - 0.5 ) / COUNT }, built );
	tl.pulse( '#qname', named + 0.5, { amount: 1.1 } );
	tl.to( '#left', { opacity: 1, duration: 0.3 }, d.cue( 'They look random' ) );

	// closer, and faster
	draw( '#curve-q', same );

}
