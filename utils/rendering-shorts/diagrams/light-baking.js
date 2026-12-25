// A lightmap, in a side view of a room: a lamp in the ceiling, a green and a red wall, and a box on the floor.
// Every texel of the floor, the walls and the ceiling is path traced in the plane of the picture (cosine-weighted
// directions, up to five bounces, a seeded generator), so the soft shadow of the box and the colour that the walls
// bleed on the floor are computed. The light paths that are drawn are paths the tracer found.

import { C, circle, group, line, path, polygon, rect, text, textWidth } from '../shared/draw.js';

const XL = 150, XR = 930, YC = 540, YF = 1090, T = 44; // the room, and the depth of a texel
const ACROSS = 18, DOWN = 13, W = ( XR - XL ) / ACROSS, H = ( YF - YC ) / DOWN;
const LAMP = [ 1, 6 ], LAMP_X = [ XL + LAMP[ 0 ] * W, XL + ( LAMP[ 1 ] + 1 ) * W ], LE = [ 4.2, 4, 3.4 ]; // the ceiling texels that are the lamp, and its radiance
const BOX = { x0: 480, x1: 600, y0: 900 }, MOVE = - 210;
const WHITE = [ 0.8, 0.8, 0.78 ], SAMPLES = 1600, DEPTH = 5, GLOW = '#ffd65a'; // the colour light is drawn in

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The scene: segments with a normal toward the room and an albedo.
const SCENE = [
	{ a: [ XL, YF ], b: [ XR, YF ], n: [ 0, - 1 ], albedo: WHITE },
	{ a: [ XL, YC ], b: [ XL, YF ], n: [ 1, 0 ], albedo: [ 0.2, 0.62, 0.3 ] },
	{ a: [ XR, YC ], b: [ XR, YF ], n: [ - 1, 0 ], albedo: [ 0.85, 0.2, 0.14 ] },
	{ a: [ XL, YC ], b: [ LAMP_X[ 0 ], YC ], n: [ 0, 1 ], albedo: WHITE },
	{ a: [ LAMP_X[ 0 ], YC ], b: [ LAMP_X[ 1 ], YC ], n: [ 0, 1 ], lamp: true },
	{ a: [ LAMP_X[ 1 ], YC ], b: [ XR, YC ], n: [ 0, 1 ], albedo: WHITE },
	{ a: [ BOX.x0, BOX.y0 ], b: [ BOX.x0, YF ], n: [ - 1, 0 ], albedo: [ 0.6, 0.6, 0.6 ] },
	{ a: [ BOX.x0, BOX.y0 ], b: [ BOX.x1, BOX.y0 ], n: [ 0, - 1 ], albedo: [ 0.6, 0.6, 0.6 ] },
	{ a: [ BOX.x1, BOX.y0 ], b: [ BOX.x1, YF ], n: [ 1, 0 ], albedo: [ 0.6, 0.6, 0.6 ] },
];

// The first thing a ray hits.
function cast( p, dx, dy ) {

	let best = null, nearest = Infinity;

	for ( const segment of SCENE ) {

		const ex = segment.b[ 0 ] - segment.a[ 0 ], ey = segment.b[ 1 ] - segment.a[ 1 ], det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-9 ) continue;

		const t = ( ex * ( segment.a[ 1 ] - p[ 1 ] ) - ey * ( segment.a[ 0 ] - p[ 0 ] ) ) / det, s = ( dx * ( segment.a[ 1 ] - p[ 1 ] ) - dy * ( segment.a[ 0 ] - p[ 0 ] ) ) / det;

		if ( t > 1e-6 && t < nearest && s >= 0 && s <= 1 ) {

			nearest = t; best = segment;

		}

	}

	return { segment: best, point: [ p[ 0 ] + nearest * dx, p[ 1 ] + nearest * dy ] };

}

// One light path, traced back from a point of a surface: the radiance that arrives along it, and the points it visits.
function trace( p, n, random, u ) {

	const through = [ 1, 1, 1 ], points = [ p ];

	for ( let depth = 0; depth < DEPTH; depth ++ ) {

		const sin = 2 * ( depth === 0 ? u : random() ) - 1, cos = Math.sqrt( 1 - sin * sin ); // cosine-weighted, in a plane
		const hit = cast( p, n[ 0 ] * cos - n[ 1 ] * sin, n[ 1 ] * cos + n[ 0 ] * sin );

		points.push( hit.point );

		if ( hit.segment.lamp ) return { L: through.map( ( v, ch ) => v * LE[ ch ] ), points };

		hit.segment.albedo.forEach( ( v, ch ) => through[ ch ] *= v );
		p = hit.point;
		n = hit.segment.n;

	}

	return { L: [ 0, 0, 0 ], points };

}

// The texels, around the room: the floor, up the right wall, back along the ceiling, down the left wall.
function texels() {

	const all = [], add = ( face, index, x, y, w, h, a, b, n, albedo ) => all.push( { face, index, x, y, w, h, a, b, n, albedo } );

	for ( let i = 0; i < ACROSS; i ++ ) add( 'floor', i, XL + i * W, YF, W, T, [ XL + i * W, YF ], [ XL + ( i + 1 ) * W, YF ], [ 0, - 1 ], WHITE );
	for ( let i = DOWN - 1; i >= 0; i -- ) add( 'right', i, XR, YC + i * H, T, H, [ XR, YC + i * H ], [ XR, YC + ( i + 1 ) * H ], [ - 1, 0 ], SCENE[ 2 ].albedo );
	for ( let i = ACROSS - 1; i >= 0; i -- ) if ( i < LAMP[ 0 ] || i > LAMP[ 1 ] ) add( 'ceiling', i, XL + i * W, YC - T, W, T, [ XL + i * W, YC ], [ XL + ( i + 1 ) * W, YC ], [ 0, 1 ], WHITE );
	for ( let i = 0; i < DOWN; i ++ ) add( 'left', i, XL - T, YC + i * H, T, H, [ XL, YC + i * H ], [ XL, YC + ( i + 1 ) * H ], [ 1, 0 ], SCENE[ 1 ].albedo );

	return all;

}

// Bakes a texel: the light that leaves it, all of it and the part that came straight from the lamp.
function bake( texel, random ) {

	const total = [ 0, 0, 0 ], direct = [ 0, 0, 0 ];
	let count = 0;

	for ( let i = 0; i < SAMPLES; i ++ ) {

		const s = random(), p = [ texel.a[ 0 ] + ( texel.b[ 0 ] - texel.a[ 0 ] ) * s, texel.a[ 1 ] + ( texel.b[ 1 ] - texel.a[ 1 ] ) * s ];

		if ( texel.face === 'floor' && p[ 0 ] > BOX.x0 && p[ 0 ] < BOX.x1 ) continue; // under the box

		const { L, points } = trace( p, texel.n, random, ( i + random() ) / SAMPLES );

		count ++;
		L.forEach( ( v, ch ) => {

			total[ ch ] += v * texel.albedo[ ch ]; if ( points.length === 2 ) direct[ ch ] += v * texel.albedo[ ch ];

		} );

	}

	texel.L = total.map( ( v ) => count ? v / count : 0 );
	texel.direct = direct.map( ( v ) => count ? v / count : 0 );

}

// A path that the tracer finds from the middle of a texel to the lamp, with `bounces` surfaces between them.
function example( texel, bounces, seed ) {

	const random = mulberry32( seed ), p = [ ( texel.a[ 0 ] + texel.b[ 0 ] ) / 2, ( texel.a[ 1 ] + texel.b[ 1 ] ) / 2 ];

	for ( let i = 0; i < 20000; i ++ ) {

		const { L, points } = trace( p, texel.n, random, random() );
		if ( L[ 0 ] > 0 && points.length === bounces + 2 ) return points.reverse();

	}

	throw new Error( 'light-baking: no such light path.' );

}

const lum = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( ( 1 - Math.exp( - 2 * v ) ) ** ( 1 / 1.5 ) * 255 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, random = mulberry32( 3 ), all = texels();

	all.forEach( ( texel ) => bake( texel, random ) );

	const floor = ( x ) => all.find( ( texel ) => texel.face === 'floor' && texel.a[ 0 ] <= x && texel.b[ 0 ] > x );
	const lit = floor( 300 ), umbra = floor( 650 ), bled = floor( XR - 10 ), bounced = ( texel ) => texel.L.map( ( v, ch ) => v - texel.direct[ ch ] );
	const soft = all.filter( ( texel ) => texel.face === 'floor' && texel.a[ 0 ] >= BOX.x1 && lum( texel.direct ) > 0.12 * lum( lit.direct ) && lum( texel.direct ) < 0.88 * lum( lit.direct ) );

	// the claims: the shadow has light only from bounces, its edge is soft, and the floor by the red wall is reddened by it
	if ( ! ( lum( umbra.direct ) === 0 && lum( umbra.L ) > 0.02 ) ) throw new Error( 'light-baking: the shadow is not lit by bounces alone.' );
	if ( soft.length < 2 ) throw new Error( 'light-baking: the shadow has no soft edge.' );
	if ( ! ( bounced( bled )[ 0 ] / bounced( bled )[ 1 ] > 1.2 * bounced( lit )[ 0 ] / bounced( lit )[ 1 ] ) ) throw new Error( 'light-baking: the red wall does not bleed on the floor.' );

	const cell = ( texel, opts ) => rect( texel.x, texel.y, texel.w, texel.h, { stroke: C.dim, sw: 4, ...opts } );
	const plate = ( id, x, y, label, fill ) => {

		const w = textWidth( label, 42 ) + 48;
		return group( id, [ rect( x - w / 2, y - 44, w, 62, { fill: C.ground, stroke: fill, sw: 4, rx: 10 } ), text( x, y, label, { size: 42, weight: 700, anchor: 'middle', fill } ) ] );

	};

	// the first and the last picture: the room in its baked light
	d.add(
		all.map( ( texel ) => cell( texel, { fill: C.panel } ) ),
		all.map( ( texel ) => cell( texel, { fill: css( texel.L ), cls: 'texel' } ) ),
		rect( XL - T, YC - T, XR - XL + 2 * T, YF - YC + 2 * T, { stroke: C.ink, sw: 5 } ),
		rect( XL, YC, XR - XL, YF - YC, { fill: C.ink, stroke: C.ink, sw: 5 } ), // the air of the room is dark: only surfaces are lit
		group( 'lamp', [
			polygon( [[ LAMP_X[ 0 ], YC ], [ LAMP_X[ 1 ], YC ], [ LAMP_X[ 1 ] + 50, YC + 90 ], [ LAMP_X[ 0 ] - 50, YC + 90 ]], { fill: GLOW, opacity: 0.3 } ),
			rect( LAMP_X[ 0 ], YC - T, LAMP_X[ 1 ] - LAMP_X[ 0 ], T, { fill: GLOW, stroke: C.ink, sw: 5 } ),
		] ),
	);

	// light paths with two bounces, and the paths of the bake, one of a texel in eight
	const route = ( points, opts ) => path( 'M ' + points.map( ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }` ).join( ' L ' ), { stroke: GLOW, sw: 5, ...opts } );
	const bounces = [ umbra, bled, all.find( ( texel ) => texel.face === 'left' && texel.index === 9 ), all.find( ( texel ) => texel.face === 'ceiling' && texel.index === 13 ) ].map( ( texel, i ) => example( texel, 2, 20 + i ) );
	const tried = all.filter( ( texel, i ) => i % 8 === 3 && ! ( texel.face === 'floor' && texel.b[ 0 ] > BOX.x0 && texel.a[ 0 ] < BOX.x1 ) ).map( ( texel, i ) => example( texel, lum( texel.direct ) > 0 && i % 2 === 0 ? 0 : 1, 40 + i ) );

	d.add(
		bounces.map( ( points ) => group( null, [ route( points, { draw: true, cls: 'bounce' } ), points.slice( 1, - 1 ).map( ( p ) => circle( ...p, 10, { fill: GLOW, cls: 'turn' } ) ) ] ) ),
		tried.map( ( points, i ) => route( points, { id: `tried${ i }`, cls: 'tried' } ) ),
	);

	// what the bake caught
	const span = ( texels, opts ) => rect( Math.min( ...texels.map( ( texel ) => texel.x ) ) - 6, YF - 6, Math.max( ...texels.map( ( texel ) => texel.x + texel.w ) ) - Math.min( ...texels.map( ( texel ) => texel.x ) ) + 12, T + 12, { sw: 8, rx: 6, ...opts } );
	const shadow = all.filter( ( texel ) => texel.face === 'floor' && texel.a[ 0 ] >= BOX.x1 && lum( texel.direct ) < 0.88 * lum( lit.direct ) );

	d.add(
		span( soft, { id: 'soft', stroke: C.bounce } ),
		span( [ floor( XR - 10 ), floor( XR - 10 - W ) ], { id: 'bleed', stroke: C.sun } ),
		plate( 'name', ( XL + XR ) / 2, 760, 'lightmap', C.sun ),
	);

	// run time: a ray of the camera reads one texel
	const EYE = [ 520, 650 ], read = soft[ 1 ], target = [ read.x + W / 2, YF ], angle = Math.atan2( target[ 1 ] - EYE[ 1 ], target[ 0 ] - EYE[ 0 ] ) * 180 / Math.PI;

	if ( cast( EYE, target[ 0 ] - EYE[ 0 ], target[ 1 ] - EYE[ 1 ] ).segment !== SCENE[ 0 ] ) throw new Error( 'light-baking: the camera does not see the texel it reads.' );

	d.add( group( 'run', [
		line( ...EYE, ...target, { stroke: C.ground, sw: 6, dash: '16 12' } ),
		group( null, [ polygon( [[ EYE[ 0 ] + 20, EYE[ 1 ] ], [ EYE[ 0 ] + 66, EYE[ 1 ] - 30 ], [ EYE[ 0 ] + 66, EYE[ 1 ] + 30 ]], { fill: C.ground } ), rect( EYE[ 0 ] - 44, EYE[ 1 ] - 30, 80, 60, { fill: C.ground, rx: 8 } ) ], { transform: `rotate(${ angle.toFixed( 1 ) } ${ EYE[ 0 ] } ${ EYE[ 1 ] })` } ),
		cell( read, { fill: 'none', stroke: C.good, sw: 9 } ),
		rect( EYE[ 0 ] - 190, EYE[ 1 ] - 44, 88, 88, { fill: css( read.L ), stroke: C.ground, sw: 5 } ),
		text( EYE[ 0 ] - 146, EYE[ 1 ] + 92, 'pixel', { size: 40, weight: 700, anchor: 'middle', fill: C.ground } ),
	] ), plate( 'once', ( EYE[ 0 ] + target[ 0 ] ) / 2 + 130, ( EYE[ 1 ] + target[ 1 ] ) / 2, '1 read', C.good ) );

	// the box, which moves and leaves its shadow behind
	d.add(
		rect( BOX.x0, BOX.y0, BOX.x1 - BOX.x0, YF - BOX.y0, { id: 'box', fill: C.faint, stroke: C.ground, sw: 5 } ),
		span( shadow, { id: 'stale', stroke: C.warn } ),
		plate( 'left', ( BOX.x1 + shadow.at( - 1 ).x + W ) / 2, YF - 40, 'stale shadow', C.warn ),
	);

	const once = d.cue( 'Light baking does it once' ), tracer = d.cue( 'A path tracer spends' ), stores = d.cue( 'stores it in a texture' ), run = d.cue( 'At run time' ), catches = d.cue( 'The catch' ), moves = d.cue( 'nothing baked can move' );

	tl.set( '.bounce, .turn, .tried, #soft, #bleed, #name, #run, #once, #stale, #left', { opacity: 0 }, 0 );

	// the bounces, which never change
	tl.set( '.bounce', { opacity: 1 }, d.cue( 'is the bounces' ) );
	tl.draw( '.bounce', d.cue( 'is the bounces' ), { duration: 0.9, stagger: 0.25 } );
	tl.to( '.turn', { opacity: 1, duration: 0.3 }, d.cue( 'is the bounces', 0.8 ) );
	tl.pulse( '.texel', d.cue( 'The walls do not move' ), { amount: 1.12 } );
	tl.pulse( '#lamp', d.cue( 'The lamps do not move' ), { amount: 1.12 } );
	tl.to( '.bounce, .turn', { opacity: 0, duration: 0.3 }, d.cue( 'So why compute', 1 ) );

	// the bake: texel after texel, around the room
	const baking = d.cue( 'bounces and soft shadows' ) - tracer - 0.4;

	tl.to( '.texel', { opacity: 0, duration: 0.3 }, once );
	tl.to( '.texel', { opacity: 1, duration: 0.15, stagger: baking / all.length }, tracer );
	tried.forEach( ( _, i ) => tl.to( `#tried${ i }`, { keyframes: [ { opacity: 1, duration: 0.1 }, { opacity: 1, duration: 0.35 }, { opacity: 0, duration: 0.15 } ] }, tracer + baking * i / tried.length ) );
	tl.to( '#bleed', { opacity: 1, duration: 0.3 }, d.cue( 'bounces and soft shadows' ) );
	tl.to( '#soft', { opacity: 1, duration: 0.3 }, d.cue( 'soft shadows included' ) );
	tl.to( '#bleed, #soft', { opacity: 0, duration: 0.3 }, stores - 0.2 );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'called a lightmap' ) );

	// run time: one read
	tl.to( '#name', { opacity: 0, duration: 0.3 }, run - 0.2 );
	tl.to( '#run', { opacity: 1, duration: 0.4 }, d.cue( 'just reads that texture' ) );
	tl.to( '#once', { opacity: 1, duration: 0.3 }, d.cue( 'for the price of one' ) );

	// the catch
	tl.to( '#run, #once', { opacity: 0, duration: 0.3 }, catches - 0.2 );
	tl.to( '#box', { x: MOVE, duration: 0.8, ease: 'power2.inOut' }, moves );
	tl.to( '#stale, #left', { opacity: 1, duration: 0.3 }, moves + 0.7 );

	// back to the first picture
	tl.to( '#stale, #left', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#box', { x: 0, duration: 0.6, ease: 'power2.inOut' }, d.end + 0.2 );

}
