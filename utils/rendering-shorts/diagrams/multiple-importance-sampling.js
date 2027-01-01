// A point on a surface under a sky of directions, twice: a big light with a shiny surface (a narrow reflection lobe), and
// a small light with a rough one (a wide lobe). Rays aimed at the light (light sampling) and rays aimed along the lobe
// (BRDF sampling) are drawn from seeded numbers, and a ray counts when it lands on the light where the lobe is not
// negligible. With both, each ray is as thick as its weight of the balance heuristic, and the bar is the share of the
// estimate that each strategy carries. The samples, the weights, the shares and the noise of the three estimators are computed.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const P = [ 540, 990 ], R = 420, RAD = Math.PI / 180, SHOWN = 8, COUNT = 16, RUNS = 3000;
const BAR = { x: 110, y: 1085, w: 860, h: 52 };
const SCENES = [
	{ key: 'A', title: 'big light, shiny surface', light: [ - 55 * RAD, 50 * RAD ], centre: 22 * RAD, power: 400, seed: 1 },
	{ key: 'B', title: 'small light, rough surface', light: [ 32 * RAD, 41 * RAD ], centre: 22 * RAD, power: 4, seed: 3 },
];

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// A scene in angles from the normal: what a direction reflects (the lobe, the cosine folded in), the two densities, and a sampler of the lobe.
function model( { light, centre, power } ) {

	const lobe = ( a ) => Math.abs( a - centre ) < Math.PI / 2 && Math.abs( a ) < Math.PI / 2 ? Math.cos( a - centre ) ** power : 0;
	const BINS = 4000, step = Math.PI / BINS, cdf = [];
	let sum = 0;

	for ( let i = 0; i < BINS; i ++ ) cdf.push( sum += lobe( - Math.PI / 2 + ( i + 0.5 ) * step ) * step );

	const onLight = ( a ) => a >= light[ 0 ] && a <= light[ 1 ];

	return {
		lobe, onLight,
		value: ( a ) => onLight( a ) ? lobe( a ) : 0, // the light is as bright everywhere
		pLight: ( a ) => onLight( a ) ? 1 / ( light[ 1 ] - light[ 0 ] ) : 0,
		pBrdf: ( a ) => lobe( a ) / sum,
		sampleLight: ( u ) => light[ 0 ] + u * ( light[ 1 ] - light[ 0 ] ),
		sampleBrdf: ( u ) => {

			let lo = 0, hi = BINS - 1;

			while ( lo < hi ) {

				const mid = lo + hi >> 1;
				if ( cdf[ mid ] < u * sum ) lo = mid + 1; else hi = mid;

			}

			return - Math.PI / 2 + ( lo + 0.5 ) * step;

		},
	};

}

// The noise of light sampling, of BRDF sampling and of both with the balance heuristic, for the same number of rays.
function noise( m ) {

	const random = rng( 9 ), sums = [ 0, 0, 0 ], squares = [ 0, 0, 0 ];

	for ( let run = 0; run < RUNS; run ++ ) {

		const estimate = [ 0, 0, 0 ];

		for ( let i = 0; i < COUNT; i ++ ) {

			const a = m.sampleLight( random() ), b = m.sampleBrdf( random() ), both = i % 2 === 0 ? a : b;

			estimate[ 0 ] += m.value( a ) / m.pLight( a ) / COUNT;
			estimate[ 1 ] += m.value( b ) / m.pBrdf( b ) / COUNT;
			estimate[ 2 ] += m.value( both ) / ( 0.5 * m.pLight( both ) + 0.5 * m.pBrdf( both ) ) / COUNT;

		}

		estimate.forEach( ( e, k ) => {

			sums[ k ] += e / RUNS; squares[ k ] += e * e / RUNS;

		} );

	}

	if ( Math.max( ...sums ) / Math.min( ...sums ) > 1.05 ) throw new Error( 'multiple-importance-sampling: the three estimators disagree.' );

	return sums.map( ( mean, k ) => Math.sqrt( Math.max( 0, squares[ k ] - mean * mean ) ) );

}

export default function ( d ) {

	const { tl } = d, at = ( a, r = R ) => [ P[ 0 ] + Math.sin( a ) * r, P[ 1 ] - Math.cos( a ) * r ];
	const f = ( p ) => p.map( ( v ) => v.toFixed( 1 ) ).join( ' ' );
	const thick = ( w ) => ( { sw: + ( 4 + 9 * w ).toFixed( 1 ), opacity: + ( 0.3 + 0.7 * w ).toFixed( 2 ) } ), tweens = {};

	const shares = SCENES.map( ( scene, index ) => {

		const m = model( scene ), { key, light } = scene, [ sLight, sBrdf, sBoth ] = noise( m );

		// each strategy fails in one of the scenes, and the two together stay close to the better one
		const [ bad, good ] = index === 0 ? [ sLight, sBrdf ] : [ sBrdf, sLight ];
		if ( bad < 2 * good || sBoth > 0.6 * bad ) throw new Error( `multiple-importance-sampling: scene ${ key } does not show what is said.` );

		// the share of the estimate that the rays aimed at the light carry
		let carried = 0, total = 0;

		for ( let i = 0; i < 2000; i ++ ) {

			const a = m.sampleLight( ( i + 0.5 ) / 2000 ), pl = m.pLight( a ), pb = m.pBrdf( a );
			carried += m.value( a ) * pl / ( pl + pb );
			total += m.value( a );

		}

		// the rays that are shown
		const random = rng( scene.seed ), weighted = index === 0;
		const sets = [[ 'L', C.sun, m.sampleLight, ( a ) => m.lobe( a ) >= 0.05, m.pLight ], [ 'B', C.bounce, m.sampleBrdf, m.onLight, m.pBrdf ]].map( ( [ name, color, sample, hits, density ] ) => {

			let count = 0;

			const rays = Array.from( { length: SHOWN }, ( _, i ) => {

				const a = sample( random() ), end = at( a ), id = `${ key }-${ name }-${ i }`;

				if ( ! hits( a ) ) return group( null, [ line( ...P, ...end, { stroke: C.faint, sw: 4 } ), circle( ...end, 10, { fill: C.ground, stroke: C.warn, sw: 5 } ) ] );

				const w = density( a ) / ( m.pLight( a ) + m.pBrdf( a ) );

				count ++;
				tweens[ id ] = [ { attr: { 'stroke-width': 5 }, opacity: 1, duration: 0.4 }, { attr: { 'stroke-width': thick( w ).sw }, opacity: thick( w ).opacity, duration: 0.4 } ];

				return group( null, [ line( ...P, ...end, { id, stroke: color, ...( weighted ? thick( w ) : { sw: 5 } ) } ), circle( ...end, 10, { fill: color, stroke: C.ground, sw: 4 } ) ] );

			} );

			return { name, count, svg: group( `${ key }-${ name }`, rays ) };

		} );

		// most of the rays of the strategy that fails here miss, and one at least lands
		const failing = sets[ index ].count;
		if ( failing < 1 || failing > SHOWN / 3 || sets[ 1 - index ].count < SHOWN ) throw new Error( `multiple-importance-sampling: the rays shown in scene ${ key } do not show what is said (${ sets.map( ( set ) => set.count ) }).` );

		const outline = Array.from( { length: 181 }, ( _, i ) => ( i - 90 ) * RAD ).map( ( a ) => f( at( a, 0.82 * R * m.lobe( a ) ) ) );

		d.add( group( key, [
			text( 540, 500, scene.title, { size: 44, weight: 700, anchor: 'middle' } ),
			path( `M ${ f( at( - Math.PI / 2 ) ) } A ${ R } ${ R } 0 0 1 ${ f( at( Math.PI / 2 ) ) }`, { stroke: C.faint, sw: 4, dash: '6 14' } ),
			path( 'M ' + outline.join( ' L ' ) + ' Z', { fill: C.bounce, 'fill-opacity': 0.3, stroke: C.bounce, sw: 4, cls: 'lobe' } ),
			path( `M ${ f( at( light[ 0 ], R + 18 ) ) } A ${ R + 18 } ${ R + 18 } 0 0 1 ${ f( at( light[ 1 ], R + 18 ) ) }`, { stroke: C.sun, sw: 22, 'stroke-linecap': 'butt', cls: 'light' } ),
			sets.map( ( set ) => set.svg ),
		] ) );

		return carried / total;

	} );

	// whichever strategy is good in a scene carries the estimate
	if ( shares[ 0 ] > 0.3 || shares[ 1 ] < 0.7 ) throw new Error( `multiple-importance-sampling: the good strategy does not dominate (${ shares }).` );

	const widths = shares.map( ( share ) => + ( share * BAR.w ).toFixed( 1 ) );

	d.add(
		line( 110, P[ 1 ], 970, P[ 1 ], { stroke: C.ink, sw: 8 } ),
		group( null, [ arrow( ...at( - 22 * RAD, 0.6 * R ), ...at( - 22 * RAD, 30 ), { stroke: C.dim, sw: 5, head: 20, dash: '12 10' } ) ] ),
		circle( ...P, 14, { fill: C.ink } ),
		text( BAR.x, 1062, 'light sampling', { id: 'name-light', size: 40, weight: 700, fill: C.sun } ),
		text( BAR.x + BAR.w, 1062, 'BRDF sampling', { id: 'name-brdf', size: 40, weight: 700, anchor: 'end', fill: C.bounce } ),
		group( 'bar', [
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { fill: C.bounce } ),
			rect( BAR.x, BAR.y, widths[ 0 ], BAR.h, { id: 'bar-light', fill: C.sun } ),
			text( 540, 1186, 'share of the estimate', { size: 38, fill: C.dim, anchor: 'middle' } ),
		] ),
	);

	const style = ( key, weighted, t ) => Object.keys( tweens ).filter( ( id ) => id.startsWith( key ) ).forEach( ( id ) => tl.to( '#' + id, tweens[ id ][ weighted ? 1 : 0 ], t ) );
	const lights = d.cue( 'Aim at the lights' ), along = d.cue( 'Aim along the reflection' ), uses = d.cue( 'Multiple importance sampling uses' ), every = d.cue( 'It is how path tracers' );

	tl.set( '#B, #B-L', { opacity: 0 }, 0 );

	// aimed at the big light: most miss the narrow lobe
	tl.to( '#A-B, #bar', { opacity: 0, duration: 0.3 }, lights - 0.3 );
	tl.to( '#name-brdf', { opacity: 0.25, duration: 0.3 }, lights - 0.3 );
	style( 'A', false, lights - 0.3 );
	tl.pulse( '#A .lobe', d.cue( 'because most of those rays miss the narrow' ) + 0.6, { amount: 1.15 } );

	// aimed along the wide lobe: most miss the small light
	tl.to( '#A', { opacity: 0, duration: 0.3 }, along - 0.3 );
	tl.to( '#B', { opacity: 1, duration: 0.3 }, along );
	tl.to( '#name-light', { opacity: 0.25, duration: 0.3 }, along );
	tl.to( '#name-brdf', { opacity: 1, duration: 0.3 }, along );
	tl.set( '#bar-light', { attr: { width: widths[ 1 ] } }, along );
	tl.pulse( '#B .light', d.cue( 'because most of those rays miss the light' ) + 0.6, { amount: 1.15 } );

	// both, weighted
	tl.to( '#B-L, #name-light', { opacity: 1, duration: 0.3 }, uses );
	style( 'B', true, d.cue( 'and weights every sample' ) );
	tl.to( '#bar', { opacity: 1, duration: 0.3 }, d.cue( 'Whichever one' ) );

	// and the other mix: the first picture
	style( 'A', true, every - 0.4 );
	tl.to( '#B', { opacity: 0, duration: 0.3 }, every - 0.3 );
	tl.to( '#A, #A-B', { opacity: 1, duration: 0.3 }, every );
	tl.to( '#bar-light', { attr: { width: widths[ 0 ] }, duration: 0.5 }, every );

}
