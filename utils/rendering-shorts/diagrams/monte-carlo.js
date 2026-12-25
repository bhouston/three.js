// A square with a blob in it, and random points that land in the square: the share of them inside the blob, times the
// area of the square (which is 1), estimates the area of the blob. The estimate and its error are read after 10, 40,
// 160 and 640 points, each four times the last. The blob is a polar curve, so its true area is integrated numerically.
// The points are seeded, and it is checked that each checkpoint about halves the error, for this seed and on average.

import { C, circle, group, path, rect, text } from '../shared/draw.js';

const SEED = 1156, CHECKPOINTS = [ 10, 40, 160, 640 ], TOTAL = CHECKPOINTS.at( - 1 );
const BOX = { x: 250, y: 430, size: 580 };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// the blob, in a square of side 1
const radius = ( a ) => 0.3 * ( 1 + 0.28 * Math.cos( 3 * a ) + 0.14 * Math.sin( 5 * a + 1 ) );
const inside = ( x, y ) => Math.hypot( x - 0.5, y - 0.5 ) < radius( Math.atan2( y - 0.5, x - 0.5 ) );

// The points of a seed, and the count inside the blob at each checkpoint.
function scatter( seed ) {

	const random = rng( seed ), points = [], counts = [];

	for ( let i = 1, hits = 0; i <= TOTAL; i ++ ) {

		const x = random(), y = random(), hit = inside( x, y );

		if ( hit ) hits ++;
		points.push( { x, y, hit } );
		if ( CHECKPOINTS.includes( i ) ) counts.push( hits );

	}

	return { points, counts };

}

export default function ( d ) {

	const { tl } = d, STEPS = 4000;
	let area = 0;

	for ( let i = 0; i < STEPS; i ++ ) area += 0.5 * radius( ( i + 0.5 ) / STEPS * 2 * Math.PI ) ** 2 * 2 * Math.PI / STEPS;

	const { points, counts } = scatter( SEED ), errors = counts.map( ( count, i ) => Math.abs( count / CHECKPOINTS[ i ] - area ) );

	// four times the points, about half the error: at the checkpoints of this seed, and as the root mean square of many seeds
	const mean = CHECKPOINTS.map( () => 0 ), RUNS = 300;

	for ( let run = 0; run < RUNS; run ++ ) scatter( 9000 + run ).counts.forEach( ( count, i ) => mean[ i ] += ( count / CHECKPOINTS[ i ] - area ) ** 2 / RUNS );

	for ( let i = 1; i < CHECKPOINTS.length; i ++ ) {

		const here = errors[ i - 1 ] / errors[ i ], typical = Math.sqrt( mean[ i - 1 ] / mean[ i ] );

		if ( here < 1.6 || here > 2.5 || typical < 1.7 || typical > 2.3 ) throw new Error( `monte-carlo: ${ CHECKPOINTS[ i ] } points do not halve the error of ${ CHECKPOINTS[ i - 1 ] }.` );
		if ( errors[ i ] < Math.sqrt( mean[ i ] ) * 0.5 || errors[ i ] > Math.sqrt( mean[ i ] ) * 1.5 ) throw new Error( 'monte-carlo: the error of this seed is not a typical one.' );

	}

	const px = ( x ) => BOX.x + x * BOX.size, py = ( y ) => BOX.y + y * BOX.size;
	const outline = Array.from( { length: 180 }, ( _, i ) => {

		const a = i / 180 * 2 * Math.PI, r = radius( a );
		return `${ i === 0 ? 'M' : 'L' } ${ px( 0.5 + r * Math.cos( a ) ).toFixed( 1 ) } ${ py( 0.5 + r * Math.sin( a ) ).toFixed( 1 ) }`;

	} ).join( ' ' ) + ' Z';

	// the readout of a checkpoint
	const readout = ( i ) => group( `r${ i }`, [
		text( 90, 1085, `${ counts[ i ] } of ${ CHECKPOINTS[ i ] } inside`, { id: `count${ i }`, size: 44, weight: 700 } ),
		text( 90, 1170, [[ 'estimate ', C.dim ], ( counts[ i ] / CHECKPOINTS[ i ] ).toFixed( 3 ) ], { id: `estimate${ i }`, size: 56, weight: 900, fill: C.sun } ),
		text( 990, 1170, [[ 'error ', C.dim ], Math.round( errors[ i ] / area * 100 ) + '%' ], { id: `error${ i }`, size: 56, weight: 900, fill: C.warn, anchor: 'end' } ),
	] );

	d.add(
		rect( BOX.x, BOX.y, BOX.size, BOX.size, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		path( outline, { fill: C.sun, 'fill-opacity': 0.16, stroke: C.sun, sw: 7 } ),
		points.map( ( point, i ) => circle( px( point.x ), py( point.y ), 8, { fill: point.hit ? C.good : C.faint, cls: 'point b' + CHECKPOINTS.findIndex( ( n ) => i < n ), id: i < CHECKPOINTS[ 0 ] ? `p${ i }` : undefined } ) ),
		CHECKPOINTS.map( ( _, i ) => readout( i ) ),
		text( 990, 1085, [ 'true area ', [ area.toFixed( 3 ), C.ink ]], { id: 'true', size: 44, weight: 700, fill: C.dim, anchor: 'end' } ),
	);

	const scatterAt = d.cue( 'Scatter random points' ), count = d.cue( 'count how many' ), last = CHECKPOINTS.length - 1;

	tl.set( '#count0, #estimate0, #error0, #r1, #r2', { opacity: 0 }, 0 );

	// the square is emptied, and the first points land one by one
	tl.to( `.point, #r${ last }, #true`, { opacity: 0, duration: 0.4 }, d.cue( 'Throw darts' ) - 0.4 );

	for ( let i = 0; i < CHECKPOINTS[ 0 ]; i ++ ) tl.fromTo( `#p${ i }`, { opacity: 0, scale: 3, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.25, ease: 'power2.out', immediateRender: false }, scatterAt + 0.2 + i * ( count - scatterAt - 0.4 ) / CHECKPOINTS[ 0 ] );

	tl.to( '#count0', { opacity: 1, duration: 0.3 }, count + 0.4 );
	tl.to( '#estimate0', { opacity: 1, duration: 0.3 }, d.cue( 'is your estimate' ) );
	tl.to( '#true, #error0', { opacity: 1, duration: 0.3 }, d.cue( 'give a rough answer' ) );

	// four times the points, three times
	[ d.cue( 'More points give a better one' ), d.cue( 'though the error shrinks' ), d.cue( 'four times the points' ) ].forEach( ( at, i ) => {

		const burst = 0.7;

		tl.to( `.b${ i + 1 }`, { opacity: 1, duration: 0.15, stagger: burst / ( CHECKPOINTS[ i + 1 ] - CHECKPOINTS[ i ] ) }, at );
		tl.to( i === 0 ? '#count0, #estimate0, #error0' : `#r${ i }`, { opacity: 0, duration: 0.2 }, at + burst - 0.2 );
		tl.to( `#r${ i + 1 }`, { opacity: 1, duration: 0.2 }, at + burst );

	} );

	// the last checkpoint is the first picture

}
