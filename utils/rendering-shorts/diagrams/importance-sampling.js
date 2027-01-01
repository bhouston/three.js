// Two hemispheres over a surface point, with the same number of rays from the same random numbers: on the left spread
// evenly over the angles, on the right cosine-weighted, so more of them point up. A ray is as bright and as thick as
// what arrives along it: the sky (brighter at the zenith) times the cosine of its angle. Below each, the estimates of
// many runs around the true value. The estimators, their means and their spreads are computed, and it is checked
// that both give the same answer and that the cosine-weighted one is the tighter.

import { C, circle, group, line, path, text } from '../shared/draw.js';

const RAYS = 12, RUNS = 20, FAN_SEED = 2495, RUN_SEED = 100; // a seed whose twelve numbers are spread well, so the two fans show their densities
const FAN = { y: 890, r: 200 }, PLOT = { y: 1175, w: 400, unit: 230, top: 990 };
const SIDES = [ { x: 300, name: 'uniform' }, { x: 780, name: 'cosine-weighted' } ];

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The light that arrives at the point is the integral of sky( a ) cos( a ) over the angles a from the normal, - 90 to 90 degrees.
const sky = ( a ) => 0.5 + 0.5 * Math.cos( a );
const TRUTH = 1 + Math.PI / 4;

// An angle from a random number, and the weight that compensates for how likely that angle is (one over its density).
const SAMPLERS = [
	( u ) => ( { angle: Math.PI * ( u - 0.5 ), weight: Math.PI } ),
	( u ) => {

		const angle = Math.asin( 2 * u - 1 ); return { angle, weight: 2 / Math.cos( angle ) };

	},
];

function estimate( sampler, seed ) {

	const random = rng( seed );
	let sum = 0;

	for ( let i = 0; i < RAYS; i ++ ) {

		const { angle, weight } = sampler( random() ); sum += sky( angle ) * Math.cos( angle ) * weight / RAYS;

	}

	return sum;

}

export default function ( d ) {

	const { tl } = d, colors = [ C.bounce, C.sun ];

	// the same answer, with less noise
	const spread = SAMPLERS.map( ( sampler ) => {

		const values = Array.from( { length: 4000 }, ( _, run ) => estimate( sampler, 5000 + run ) ), mean = values.reduce( ( a, b ) => a + b ) / values.length;

		if ( Math.abs( mean - TRUTH ) > 0.02 ) throw new Error( 'importance-sampling: the weighted rays do not give the same answer.' );

		return Math.sqrt( values.reduce( ( a, b ) => a + ( b - TRUTH ) ** 2, 0 ) / values.length );

	} );

	if ( spread[ 1 ] > spread[ 0 ] / 2 ) throw new Error( 'importance-sampling: the cosine-weighted rays are not much less noisy.' );

	const random = rng( FAN_SEED ), numbers = Array.from( { length: RAYS }, random );

	SIDES.forEach( ( { x, name }, side ) => {

		const key = side === 0 ? 'left' : 'right', color = colors[ side ];
		const angles = numbers.map( ( u ) => SAMPLERS[ side ]( u ).angle );

		d.add( group( key, [
			text( x, 650, name, { size: 44, weight: 700, anchor: 'middle', fill: color } ),
			path( `M ${ x - FAN.r } ${ FAN.y } A ${ FAN.r } ${ FAN.r } 0 0 1 ${ x + FAN.r } ${ FAN.y }`, { stroke: C.faint, sw: 4 } ),
			line( x - FAN.r - 15, FAN.y, x + FAN.r + 15, FAN.y, { stroke: C.ink, sw: 7 } ),
			angles.map( ( angle ) => {

				const arrives = sky( angle ) * Math.cos( angle ), end = [ x + Math.sin( angle ) * FAN.r, FAN.y - Math.cos( angle ) * FAN.r ];
				return group( null, [ line( x, FAN.y, ...end, { stroke: color, sw: 4 + 5 * arrives, 'stroke-opacity': 0.2 + 0.8 * arrives } ), circle( ...end, 9, { fill: color, 'fill-opacity': 0.2 + 0.8 * arrives } ) ], { cls: 'ray-' + key } );

			} ),
			side === 0 ? group( 'lobe', [ circle( x, FAN.y - FAN.r / 2, FAN.r / 2, { fill: 'none', stroke: C.ink, sw: 5, dash: '14 10' } ), text( x, FAN.y - FAN.r / 2 + 14, 'cosine', { size: 40, weight: 700, anchor: 'middle', fill: C.ink, stroke: C.ground, sw: 10, 'paint-order': 'stroke' } ) ] ) : '',
			circle( x, FAN.y, 13, { fill: C.ink } ),
		] ) );

		// the estimates of the runs, stacked where they fall
		const stacks = new Map(), dots = [];

		for ( let run = 0; run < RUNS; run ++ ) {

			const bin = Math.round( ( estimate( SAMPLERS[ side ], RUN_SEED + run ) - TRUTH ) * PLOT.unit / 18 ), height = stacks.get( bin ) ?? 0;

			if ( Math.abs( bin * 18 ) > PLOT.w / 2 - 10 || height * 18 > PLOT.y - PLOT.top - 30 ) throw new Error( 'importance-sampling: an estimate does not fit the plot.' );

			stacks.set( bin, height + 1 );
			dots.push( circle( x + bin * 18, PLOT.y - 14 - height * 18, 8, { fill: color, cls: 'run' } ) );

		}

		d.add( group( 'plot-' + key, [
			line( x - PLOT.w / 2, PLOT.y, x + PLOT.w / 2, PLOT.y, { stroke: C.faint, sw: 4 } ),
			line( x, PLOT.top, x, PLOT.y, { stroke: C.ink, sw: 4, dash: '10 8' } ),
			text( x, PLOT.top - 14, 'true value', { size: 34, anchor: 'middle', fill: C.dim } ),
			dots,
		] ) );

	} );

	const evenly = d.cue( 'Random rays spread evenly' ), dont = d.cue( 'So do not sample evenly' ), more = d.cue( 'Send more rays' );

	tl.set( '#lobe', { opacity: 0 }, 0 );

	// the even rays, and the cosine that scales them
	tl.to( '#right', { opacity: 0.12, duration: 0.3 }, evenly - 0.2 );
	tl.to( '#plot-left, #plot-right, .run', { opacity: 0, duration: 0.3 }, evenly - 0.2 );
	tl.to( '#lobe', { opacity: 1, duration: 0.4 }, d.cue( 'Light from near the horizon' ) );

	// the cosine-weighted rays
	tl.to( '#left', { opacity: 0.12, duration: 0.3 }, dont );
	tl.to( '.ray-right', { opacity: 0, duration: 0.2 }, dont );
	tl.to( '#right', { opacity: 1, duration: 0.3 }, more - 0.2 );
	tl.to( '.ray-right', { opacity: 1, duration: 0.2, stagger: 0.12 }, more );

	// the same answer, and how far the runs fall from it
	tl.to( '#lobe', { opacity: 0, duration: 0.3 }, d.cue( 'so the answer stays the same' ) - 0.3 );
	tl.to( '#left, #plot-left, #plot-right', { opacity: 1, duration: 0.3 }, d.cue( 'so the answer stays the same' ) );
	tl.to( '.run', { opacity: 1, duration: 0.15, stagger: 0.03 }, d.cue( 'Same cost, less noise' ) );

}
