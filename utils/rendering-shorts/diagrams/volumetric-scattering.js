// A beam crossing a room from the side, and an eye below it. In fog the beam is drawn in cells as bright as the light that
// is left there (Beer-Lambert), photons random-walk from the lamp (a free path, then absorbed or scattered in a new
// direction), and the light scattered toward the eye is dimmed by the fog on both legs. Then a view ray is marched in
// steps. The walks, the falloff and the dimming are computed; the free paths are checked against the falloff.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const BOX = { x0: 100, x1: 950, y0: 450, y1: 1190 }, BEAM = { x0: 200, x1: 950, y: 640, h: 120 }, EYE = [ 800, 1110 ];
const MFP = 330, ALBEDO = 0.6; // the mean free path in pixels, and the chance that an event scatters and does not absorb
const PHOTONS = 7, SEED = 2, CELL = 50, STEP = 48, DROPS = 90, INTO = [ 380, 560, 740 ];

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// The fraction of light that is left after a distance in the fog.
const left = ( dist ) => Math.exp( - dist / MFP );
const freePath = ( random ) => - Math.log( 1 - random() ) * MFP;

// A photon of the beam: free paths, each ending in an absorption or a new direction, until it leaves the room.
function walk( random, y ) {

	const points = [[ BEAM.x0, y ]];
	let angle = 0;

	for ( let i = 0; i < 6; i ++ ) {

		const [ px, py ] = points.at( - 1 ), dist = freePath( random ), dx = Math.cos( angle ), dy = Math.sin( angle );
		const edge = Math.min( dx > 0 ? ( BOX.x1 - px ) / dx : dx < 0 ? ( BOX.x0 - px ) / dx : Infinity, dy > 0 ? ( BOX.y1 - py ) / dy : dy < 0 ? ( BOX.y0 - py ) / dy : Infinity );

		if ( dist >= edge ) {

			points.push( [ px + dx * edge, py + dy * edge ] );
			return { points, end: 'left' };

		}

		points.push( [ px + dx * dist, py + dy * dist ] );

		if ( random() > ALBEDO ) return { points, end: 'absorbed' };

		angle = random() * 2 * Math.PI;

	}

	return { points, end: 'on' };

}

export default function ( d ) {

	const { tl } = d;

	// free paths drawn this way thin the beam as Beer-Lambert says
	const check = rng( 1 ), half = ( BEAM.x1 - BEAM.x0 ) / 2, far = Array.from( { length: 4000 }, () => freePath( check ) ).filter( ( dist ) => dist > half ).length / 4000;

	if ( Math.abs( far - left( half ) ) > 0.03 ) throw new Error( 'volumetric-scattering: the free paths do not follow Beer-Lambert.' );

	const random = rng( SEED );
	const cross = ( x, y ) => [ line( x - 14, y - 14, x + 14, y + 14, { stroke: C.warn, sw: 8 } ), line( x - 14, y + 14, x + 14, y - 14, { stroke: C.warn, sw: 8 } ) ];
	const kinds = { abs: 0, out: 0, thru: 0 };

	const photons = Array.from( { length: PHOTONS }, ( _, i ) => {

		const { points, end } = walk( random, BEAM.y - BEAM.h / 2 + ( i + 0.5 ) / PHOTONS * BEAM.h );
		const kind = points.length > 2 || end === 'on' ? 'out' : end === 'absorbed' ? 'abs' : 'thru', last = points.at( - 1 ), parts = [ line( ...points[ 0 ], ...points[ 1 ], { stroke: C.sun, sw: 5 } ) ];

		kinds[ kind ] ++;

		if ( kind === 'out' ) {

			if ( points.length > 3 ) parts.push( path( 'M ' + points.slice( 1, - 1 ).map( ( p ) => p.map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) ).join( ' L ' ), { stroke: C.bounce, sw: 5 } ) );

			parts.push( end === 'left' ? arrow( ...points.at( - 2 ), ...last, { stroke: C.bounce, sw: 5, head: 22 } ) : line( ...points.at( - 2 ), ...last, { stroke: C.bounce, sw: 5 } ) );
			parts.push( points.slice( 1, - 1 ).map( ( p ) => circle( ...p, 10, { fill: C.bounce } ) ) );

		}

		if ( end === 'absorbed' ) parts.push( cross( ...last ) );

		return group( null, parts, { cls: 'ph-' + kind } );

	} );

	if ( kinds.abs < 2 || kinds.out < 2 ) throw new Error( 'volumetric-scattering: the photons shown do not show both an absorption and a scattering.' );

	const drops = rng( 7 ), fog = Array.from( { length: DROPS }, () => circle( 110 + drops() * 870, 460 + drops() * 720, 7, { fill: C.faint } ) );

	// the light scattered toward the eye: dimmed on the way along the beam, and again on the way to the eye
	const reach = INTO.map( ( x ) => left( x - BEAM.x0 ) * left( Math.hypot( EYE[ 0 ] - x, EYE[ 1 ] - BEAM.y ) ) );
	const toEye = INTO.map( ( x, i ) => {

		const from = [ x, BEAM.y + 30 ], dx = EYE[ 0 ] - from[ 0 ], dy = EYE[ 1 ] - from[ 1 ], r = Math.hypot( dx, dy );
		return group( null, [ arrow( ...from, EYE[ 0 ] - dx / r * 62, EYE[ 1 ] - dy / r * 62, { stroke: C.sun, sw: 7, head: 26 } ) ], { opacity: 0.25 + 0.75 * reach[ i ] / reach[ 0 ] } );

	} );

	// the view ray through the middle of the beam, in steps
	const vx = INTO[ 1 ] - EYE[ 0 ], vy = BEAM.y - EYE[ 1 ], vr = Math.hypot( vx, vy ), steps = [];

	for ( let k = 2; EYE[ 1 ] + vy / vr * STEP * k > 490; k ++ ) steps.push( [ EYE[ 0 ] + vx / vr * STEP * k, EYE[ 1 ] + vy / vr * STEP * k ] );

	const lit = ( p ) => Math.abs( p[ 1 ] - BEAM.y ) < BEAM.h / 2;

	if ( steps.filter( lit ).length < 2 ) throw new Error( 'volumetric-scattering: the march misses the beam.' );

	const cells = Array.from( { length: ( BEAM.x1 - BEAM.x0 ) / CELL }, ( _, i ) => rect( BEAM.x0 + i * CELL, BEAM.y - BEAM.h / 2, CELL, BEAM.h, { fill: C.sun, opacity: left( ( i + 0.5 ) * CELL ) } ) );
	const name = { size: 46, weight: 700, stroke: C.ground, sw: 12, 'paint-order': 'stroke' }, row = { size: 42, weight: 700 };
	const plate = () => rect( 100, 905, 480, 275, { fill: C.panel, stroke: C.edge, sw: 4, rx: 14 } );

	d.add(
		group( 'drops', fog ),
		group( 'beam', cells ),
		photons,
		group( 'in', toEye ),
		group( 'march', [ line( ...EYE, ...steps.at( - 1 ), { stroke: C.ink, sw: 4, dash: '10 12' } ) ] ),
		steps.map( ( p ) => circle( ...p, lit( p ) ? 15 : 10, { fill: lit( p ) ? C.sun : C.dim, stroke: C.ground, sw: 4, cls: 'step' } ) ),
		polygon( [[ 100, 612 ], [ 160, 612 ], [ 200, BEAM.y - BEAM.h / 2 ], [ 200, BEAM.y + BEAM.h / 2 ], [ 160, 668 ], [ 100, 668 ]], { fill: C.panel, stroke: C.ink, sw: 5 } ),
		line( 962, 520, 962, 760, { stroke: C.ink, sw: 10 } ),
		rect( 944, BEAM.y - BEAM.h / 2, 14, BEAM.h, { id: 'spot', fill: C.sun, opacity: left( BEAM.x1 - BEAM.x0 ) } ),
		path( `M ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] - 44 } ${ EYE[ 0 ] + 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] + 44 } ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
		circle( ...EYE, 14, { fill: C.ink } ),
		group( 'path', [ line( BEAM.x0, BEAM.y - BEAM.h / 2, BEAM.x1, BEAM.y - BEAM.h / 2, { stroke: C.faint, sw: 4, dash: '14 14' } ), line( BEAM.x0, BEAM.y + BEAM.h / 2, BEAM.x1, BEAM.y + BEAM.h / 2, { stroke: C.faint, sw: 4, dash: '14 14' } ) ] ),
		text( 110, 520, 'fog', { id: 'fog', ...name } ),
		text( 110, 520, 'clear air', { id: 'clear', ...name } ),
		group( 'events', [
			plate(),
			group( 'ev0', [ cross( 150, 960 ), text( 195, 975, 'absorbed', { ...row, fill: C.warn } ) ] ),
			group( 'ev1', [ arrow( 126, 1040, 174, 1040, { stroke: C.bounce, sw: 7, head: 20 } ), text( 195, 1055, 'scattered out', { ...row, fill: C.bounce } ) ] ),
			group( 'ev2', [ arrow( 126, 1120, 174, 1120, { stroke: C.sun, sw: 7, head: 20 } ), text( 195, 1135, 'scattered in', { ...row, fill: C.sun } ) ] ),
		] ),
		group( 'legend', [
			plate(),
			circle( 150, 995, 10, { fill: C.dim } ), text( 195, 1010, 'lost', { ...row, fill: C.dim } ),
			circle( 150, 1085, 15, { fill: C.sun } ), text( 195, 1100, 'gained', { ...row, fill: C.sun } ),
		] ),
	);

	const clear = d.cue( 'In clear air' ), foggy = d.cue( 'Fog is full' ), absorbed = d.cue( 'Some light is absorbed' ), out = d.cue( 'Some is knocked out' ), into = d.cue( 'And some light from elsewhere' );
	const glow = d.cue( 'That last one' ), march = d.cue( 'Renderers march' );

	tl.set( '#clear, #path, .ph-abs, .ph-out, .ph-thru, #events, #ev0, #ev1, #ev2, #march, .step, #legend', { opacity: 0 }, 0 );

	// clear air: only where it lands
	tl.to( '#drops, #beam, #in, #fog', { opacity: 0, duration: 0.3 }, clear - 0.2 );
	tl.to( '#clear, #path', { opacity: 1, duration: 0.3 }, clear );
	tl.to( '#spot', { opacity: 1, duration: 0.3 }, clear );
	tl.pulse( '#spot', d.cue( 'so you only see it' ), { amount: 1.3 } );

	// fog, and the three things that happen
	tl.to( '#clear, #path', { opacity: 0, duration: 0.3 }, foggy - 0.2 );
	tl.to( '#fog, #drops', { opacity: 1, duration: 0.4 }, foggy );
	tl.to( '#spot', { opacity: left( BEAM.x1 - BEAM.x0 ), duration: 0.4 }, foggy );
	tl.to( '#beam, .ph-thru', { opacity: 1, duration: 0.4 }, d.cue( 'and along every ray' ) );
	tl.to( '#events, #ev0, .ph-abs', { opacity: 1, duration: 0.3 }, absorbed );
	tl.to( '.ph-abs', { opacity: 0.3, duration: 0.3 }, out - 0.2 );
	tl.to( '#ev1, .ph-out', { opacity: 1, duration: 0.3 }, out );
	tl.to( '.ph-out', { opacity: 0.3, duration: 0.3 }, into - 0.2 );
	tl.to( '#ev2, #in', { opacity: 1, duration: 0.3 }, into );
	tl.to( '.ph-abs, .ph-out, .ph-thru, #events', { opacity: 0, duration: 0.3 }, glow - 0.2 );
	tl.pulse( '#beam', glow + 0.3, { amount: 1.05 } );

	// the march
	tl.to( '#in', { opacity: 0.2, duration: 0.3 }, march - 0.2 );
	tl.to( '#march', { opacity: 1, duration: 0.3 }, march );
	tl.to( '.step', { opacity: 1, duration: 0.2, stagger: 1.6 / steps.length }, march + 0.3 );
	tl.to( '#legend', { opacity: 1, duration: 0.3 }, d.cue( 'and add up' ) );

	// back to the first picture
	tl.to( '#march, .step, #legend', { opacity: 0, duration: 0.3 }, d.duration - 0.6 );
	tl.to( '#in', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
