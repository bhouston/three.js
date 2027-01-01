// A room from the side: the sun outside, a wall with two windows, and the two slabs of lit air behind them. An eye looks
// across the room through a column of pixels; the view ray of each pixel is marched in even steps, each step is looked
// up in the shadow map of the sun (the distance at which its light first meets the wall, the ceiling or the floor), and
// the lit steps of a ray are summed into the glow of its pixel. The shadow map, the steps, what each is and the glow are
// computed, and the map is checked against the slabs that are drawn.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const WALL = 200, TOP = 560, FLOOR = 1150, RIGHT = 990, WINDOWS = [[ 640, 760 ], [ 860, 960 ]];
const SLOPE = 0.7, LENGTH = Math.hypot( 1, SLOPE ), L = [ 1 / LENGTH, SLOPE / LENGTH ], P = [ - L[ 1 ], L[ 0 ] ]; // the sunlight: down and to the right
const EYE = [ 940, 900 ], SCREEN = 822, PIXELS = 5, CELL = 44, STEP = 34, TEXELS = 512;

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

// What stops the sunlight: the wall around the windows, the ceiling and the floor.
const OCCLUDERS = [
	[[ WALL, TOP ], [ WALL, WINDOWS[ 0 ][ 0 ] ]], [[ WALL, WINDOWS[ 0 ][ 1 ] ], [ WALL, WINDOWS[ 1 ][ 0 ] ]], [[ WALL, WINDOWS[ 1 ][ 1 ] ], [ WALL, FLOOR ]],
	[[ WALL, TOP ], [ RIGHT + 400, TOP ]], [[ WALL, FLOOR ], [ RIGHT + 400, FLOOR ]],
];

const along = ( p ) => p[ 0 ] * L[ 0 ] + p[ 1 ] * L[ 1 ], across = ( p ) => p[ 0 ] * P[ 0 ] + p[ 1 ] * P[ 1 ];

// The shadow map: for each texel across the light, how far along it the light gets.
function shadowMap() {

	const corners = [[ WALL, TOP ], [ RIGHT, TOP ], [ WALL, FLOOR ], [ RIGHT, FLOOR ]].map( across ), from = Math.min( ...corners ), size = ( Math.max( ...corners ) - from ) / TEXELS;

	const depth = Array.from( { length: TEXELS }, ( _, k ) => {

		const u = from + ( k + 0.5 ) * size;
		let nearest = Infinity;

		for ( const [ a, b ] of OCCLUDERS ) {

			// the point of the segment that is at u across the light
			const ua = across( a ), ub = across( b ), s = ( u - ua ) / ( ub - ua );
			if ( s >= 0 && s <= 1 ) nearest = Math.min( nearest, along( a ) + s * ( along( b ) - along( a ) ) );

		}

		return nearest;

	} );

	return { lit: ( p ) => along( p ) < depth[ Math.min( TEXELS - 1, Math.max( 0, Math.floor( ( across( p ) - from ) / size ) ) ) ] - 1 };

}

// Where the light that reaches a point crossed the wall.
const atWall = ( p ) => p[ 1 ] - ( p[ 0 ] - WALL ) * SLOPE;

export default function ( d ) {

	const { tl } = d, map = shadowMap();

	// the view rays, a pixel each, marched from the screen to the first wall
	const rays = Array.from( { length: PIXELS }, ( _, j ) => {

		const through = [ SCREEN, EYE[ 1 ] + ( j - ( PIXELS - 1 ) / 2 ) * CELL ], length = Math.hypot( through[ 0 ] - EYE[ 0 ], through[ 1 ] - EYE[ 1 ] ), dir = [ ( through[ 0 ] - EYE[ 0 ] ) / length, ( through[ 1 ] - EYE[ 1 ] ) / length ];
		const steps = [];

		for ( let k = 1; k < 100; k ++ ) {

			const p = [ through[ 0 ] - CELL / 2 + dir[ 0 ] * STEP * k, through[ 1 ] + dir[ 1 ] * STEP * k ];
			if ( p[ 0 ] < WALL + 20 || p[ 1 ] < TOP + 14 || p[ 1 ] > FLOOR - 14 ) break;

			const lit = map.lit( p ), y = atWall( p ), edge = Math.min( ...WINDOWS.flat().map( ( v ) => Math.abs( v - y ) ) );

			// the map agrees with the slabs, away from their edges
			if ( edge > 4 && lit !== WINDOWS.some( ( [ y0, y1 ] ) => y > y0 && y < y1 ) ) throw new Error( 'god-rays: the shadow map does not match the beams.' );

			steps.push( { p, lit } );

		}

		return { through, steps, end: steps.at( - 1 ).p, glow: steps.filter( ( step ) => step.lit ).length * STEP };

	} );

	const most = Math.max( ...rays.map( ( ray ) => ray.glow ) ), MID = ( PIXELS - 1 ) / 2, mid = rays[ MID ], dark = rays.findIndex( ( ray ) => ray.glow === 0 );

	if ( dark === - 1 || most === 0 ) throw new Error( 'god-rays: no ray is all in shadow, or none crosses a beam.' );
	if ( ! mid.steps.some( ( step ) => step.lit ) || ! mid.steps.some( ( step ) => ! step.lit ) ) throw new Error( 'god-rays: the ray that is shown does not cross both lit air and shadow.' );

	console.log( `god-rays: lit steps of ${ rays.map( ( ray ) => `${ ray.steps.filter( ( step ) => step.lit ).length }/${ ray.steps.length }` ).join( ', ' ) }.` );

	// the room, the sun and the beams
	const lands = ( y ) => WALL + ( FLOOR - y ) / SLOPE;

	d.add(
		WINDOWS.map( ( [ y0, y1 ] ) => polygon( [[ WALL, y0 ], [ lands( y0 ), FLOOR ], [ lands( y1 ), FLOOR ], [ WALL, y1 ]], { fill: C.sun, opacity: 0.3, cls: 'beam' } ) ),
		group( 'sun', [
			...Array.from( { length: 8 }, ( _, i ) => line( 132 + Math.cos( i * Math.PI / 4 ) * 44, 482 + Math.sin( i * Math.PI / 4 ) * 44, 132 + Math.cos( i * Math.PI / 4 ) * 62, 482 + Math.sin( i * Math.PI / 4 ) * 62, { stroke: C.sun, sw: 7 } ) ),
			circle( 132, 482, 32, { fill: C.sun } ),
		] ),
		group( 'light', WINDOWS.map( ( [ y0, y1 ] ) => arrow( WALL - 14 - L[ 0 ] * 100, ( y0 + y1 ) / 2 - 10 - L[ 1 ] * 100, WALL - 14, ( y0 + y1 ) / 2 - 10, { stroke: C.sun, sw: 8, head: 26 } ) ) ),
	);

	// dust: lit inside the beams, dark outside
	const random = rng( 5 ), dust = Array.from( { length: 110 }, () => [ 230 + random() * 560, 585 + random() * 545 ] ).filter( ( p ) => Math.hypot( p[ 0 ] - EYE[ 0 ], p[ 1 ] - EYE[ 1 ] ) > 190 );
	const bright = dust.filter( ( p ) => map.lit( p ) ), toEye = [ bright[ 2 ], bright[ 9 ], bright[ 17 ] ];

	d.add(
		group( 'dust-dark', dust.filter( ( p ) => ! map.lit( p ) ).map( ( p ) => circle( ...p, 7, { fill: C.faint } ) ) ),
		group( 'dust-lit', bright.map( ( p ) => circle( ...p, 9, { fill: C.sun, stroke: C.ink, sw: 4 } ) ) ),
		group( 'to-eye', toEye.map( ( p ) => {

			const r = Math.hypot( EYE[ 0 ] - p[ 0 ], EYE[ 1 ] - p[ 1 ] ), dir = [ ( EYE[ 0 ] - p[ 0 ] ) / r, ( EYE[ 1 ] - p[ 1 ] ) / r ];
			return arrow( p[ 0 ] + dir[ 0 ] * 16, p[ 1 ] + dir[ 1 ] * 16, EYE[ 0 ] - dir[ 0 ] * 64, EYE[ 1 ] - dir[ 1 ] * 64, { stroke: C.bounce, sw: 6, head: 24 } );

		} ) ),
		group( 'shade', [ rect( 500, 596, 300, 64, { fill: C.ground, rx: 10 } ), text( 650, 642, 'air in shadow', { size: 40, weight: 700, anchor: 'middle', fill: C.dim } ) ] ),
	);

	// the view rays and their steps
	const dot = ( step, cls ) => step.lit ? circle( ...step.p, 12, { fill: C.sun, stroke: C.ink, sw: 4, cls } ) : circle( ...step.p, 9, { fill: C.faint, stroke: C.ground, sw: 4, cls } );

	d.add(
		rays.map( ( ray, j ) => line( ...ray.through, ...ray.end, { stroke: C.ink, sw: 4, dash: '8 12', opacity: 0.7, cls: `ray ray${ j }` } ) ),
		rays.map( ( ray, j ) => ray.steps.map( ( step ) => dot( step, `dot dot${ j }` ) ) ),
		mid.steps.map( ( step ) => circle( ...step.p, 10, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'plain' } ) ),
	);

	// two steps of the middle ray, looked up in the shadow map: the light that would reach them, back to the wall
	const lit = mid.steps.filter( ( step ) => step.lit ), shadowed = mid.steps.filter( ( step ) => ! step.lit && step.p[ 0 ] < lit[ 0 ].p[ 0 ] );
	const A = lit[ Math.floor( lit.length / 2 ) ].p, B = shadowed[ Math.floor( shadowed.length / 2 ) ].p, stop = [ WALL + 10, atWall( B ) + 10 * SLOPE ];
	const says = ( x, y, label, fill ) => [ rect( x - 75, y - 40, 150, 54, { fill: C.ground, rx: 10 } ), text( x, y, label, { size: 38, weight: 700, anchor: 'middle', fill } ) ];

	d.add( group( 'test', [
		line( ...A, WALL - 60, atWall( A ) - 60 * SLOPE, { stroke: C.bounce, sw: 6 } ),
		line( ...B, ...stop, { stroke: C.bounce, sw: 6 } ),
		line( stop[ 0 ] - 14, stop[ 1 ] + 20, stop[ 0 ] + 14, stop[ 1 ] - 20, { stroke: C.bounce, sw: 8 } ),
		circle( ...A, 17, { fill: 'none', stroke: C.bounce, sw: 6 } ), circle( ...B, 17, { fill: 'none', stroke: C.bounce, sw: 6 } ),
		group( 'verdict', [ says( A[ 0 ] + 60, A[ 1 ] - 36, 'lit', C.sun ), says( B[ 0 ], B[ 1 ] + 66, 'shadow', C.dim ) ] ),
		text( 980, 520, 'shadow map', { size: 48, weight: 700, anchor: 'end', fill: C.bounce } ),
	] ) );

	// the walls, the screen and the eye
	const top = EYE[ 1 ] - PIXELS * CELL / 2;

	d.add(
		line( WALL, TOP, RIGHT, TOP, { stroke: C.ink, sw: 8 } ), line( WALL, FLOOR, RIGHT, FLOOR, { stroke: C.ink, sw: 8 } ),
		OCCLUDERS.slice( 0, 3 ).map( ( [ a, b ] ) => line( ...a, ...b, { stroke: C.ink, sw: 16, 'stroke-linecap': 'butt' } ) ),
		group( 'screen', [
			rect( SCREEN - CELL / 2 - 4, top - 4, CELL + 8, PIXELS * CELL + 8, { fill: C.ground, stroke: C.ink, sw: 4 } ),
			text( SCREEN, top - 22, 'pixels', { size: 36, weight: 700, anchor: 'middle' } ),
		] ),
		rays.map( ( ray, j ) => rect( SCREEN - CELL / 2 + 2, top + j * CELL + 2, CELL - 4, CELL - 4, { fill: C.sun, 'fill-opacity': ray.glow / most, cls: `px px${ j }` } ) ),
		path( `M ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] - 44 } ${ EYE[ 0 ] + 46 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] + 44 } ${ EYE[ 0 ] - 46 } ${ EYE[ 1 ] } Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
		circle( ...EYE, 14, { fill: C.ink } ),
		rect( SCREEN - CELL / 2 - 6, top + dark * CELL - 6, CELL + 12, CELL + 12, { id: 'none', stroke: C.bounce, sw: 7 } ),
	);

	const seeing = d.cue( 'You\'re not seeing' ), haze = d.cue( 'You\'re seeing dust' ), outside = d.cue( 'Outside the beam' ), render = d.cue( 'To render it' ), sum = d.cue( 'Add up the lit' ), glows = d.cue( 'Where the ray crosses' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );

	tl.set( '#dust-dark, #dust-lit, #to-eye, #shade, .plain, #test, #verdict, #none', { opacity: 0 }, 0 );

	// what is seen is the air
	fade( '.ray, .dot, .px, #screen', 0, seeing - 0.2 );
	tl.pulse( '#light', seeing + 0.3, { amount: 1.15 } );
	fade( '#dust-lit', 1, haze ); fade( '#to-eye', 1, d.cue( 'scattering a little' ) );
	fade( '#to-eye', 0, outside - 0.2 ); fade( '#dust-dark, #shade', 1, outside + 0.3 );

	// one view ray, in steps
	fade( '#dust-dark, #dust-lit, #shade', 0, render - 0.3 ); fade( `#screen, .ray${ MID }`, 1, render );
	tl.to( '.plain', { opacity: 1, duration: 0.15, stagger: 1.4 / mid.steps.length }, d.cue( 'march along' ) );

	// each step against the shadow map
	fade( '#test', 1, d.cue( 'check the shadow map' ) ); fade( '#verdict', 1, d.cue( 'is this point lit' ) );
	tl.set( `.dot${ MID }`, { opacity: 1 }, d.cue( 'is this point lit' ) );
	tl.to( '.plain', { opacity: 0, duration: 0.15, stagger: 1 / mid.steps.length }, d.cue( 'is this point lit', 0.4 ) );

	// the lit steps, summed
	fade( '#test', 0, sum - 0.2 ); fade( `.px${ MID }`, 1, sum + 0.5 );
	tl.to( '.ray', { opacity: 0.7, duration: 0.3 }, glows ); fade( '.dot, .px', 1, glows + 0.1 );
	fade( '#none', 1, d.cue( 'Where it crosses shadow' ) );

	// back to the first picture
	fade( '#none', 0, d.duration - 0.6 );

}
