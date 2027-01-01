// A room in cross-section, path-traced in flatland: a camera, a light in the ceiling, a skylight, a box and a coloured
// wall. One path is followed from the camera, a random direction at every bounce, until it reaches the light; another
// leaves by the skylight. The rows below are the camera's image, a strip of pixels, as the average of 1, 16, 256 and
// 4096 paths per pixel. The paths, the pixels and their error against a reference are computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const ROOM = { x0: 110, x1: 970, y0: 590, y1: 910 };
const LIGHT = [ 640, 860 ], SKY = [ 250, 420 ], BOX = { x0: 520, x1: 640, y: 800 };
const CAMERA = [ 170, 740 ], AIM = 22 * Math.PI / 180, HALF = 22 * Math.PI / 180;
const PIXELS = 16, STAGES = [ 1, 16, 256, 4096 ], REFERENCE = 40000, DEPTH = 16, GREY = [ 0.7, 0.7, 0.7 ];
const STRIP = { x: 346, y: 940, w: 39, h: 56, gap: 8 };

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

const rgb = ( hex ) => [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) / 255 );

// The surfaces: a normal that points into the room, what they reflect, and whether they emit or open on the outside.
const scene = ( wall ) => [
	{ a: [ ROOM.x0, ROOM.y1 ], b: [ ROOM.x1, ROOM.y1 ], n: [ 0, - 1 ], albedo: GREY },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ SKY[ 0 ], ROOM.y0 ], n: [ 0, 1 ], albedo: GREY },
	{ a: [ SKY[ 0 ], ROOM.y0 ], b: [ SKY[ 1 ], ROOM.y0 ], n: [ 0, 1 ], exit: true },
	{ a: [ SKY[ 1 ], ROOM.y0 ], b: [ LIGHT[ 0 ], ROOM.y0 ], n: [ 0, 1 ], albedo: GREY },
	{ a: [ LIGHT[ 0 ], ROOM.y0 ], b: [ LIGHT[ 1 ], ROOM.y0 ], n: [ 0, 1 ], emit: true },
	{ a: [ LIGHT[ 1 ], ROOM.y0 ], b: [ ROOM.x1, ROOM.y0 ], n: [ 0, 1 ], albedo: GREY },
	{ a: [ ROOM.x0, ROOM.y0 ], b: [ ROOM.x0, ROOM.y1 ], n: [ 1, 0 ], albedo: wall, wall: true },
	{ a: [ ROOM.x1, ROOM.y0 ], b: [ ROOM.x1, ROOM.y1 ], n: [ - 1, 0 ], albedo: GREY },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x0, ROOM.y1 ], n: [ - 1, 0 ], albedo: GREY, side: true },
	{ a: [ BOX.x0, BOX.y ], b: [ BOX.x1, BOX.y ], n: [ 0, - 1 ], albedo: GREY },
	{ a: [ BOX.x1, BOX.y ], b: [ BOX.x1, ROOM.y1 ], n: [ 1, 0 ], albedo: GREY },
];

// The first surface a ray meets.
function cast( o, dx, dy, all, skip ) {

	let best = Infinity, found = null;

	for ( const seg of all ) {

		if ( seg === skip ) continue;

		const ex = seg.b[ 0 ] - seg.a[ 0 ], ey = seg.b[ 1 ] - seg.a[ 1 ], wx = seg.a[ 0 ] - o[ 0 ], wy = seg.a[ 1 ] - o[ 1 ], det = ex * dy - ey * dx;

		if ( Math.abs( det ) < 1e-9 ) continue;

		const t = ( ex * wy - ey * wx ) / det, s = ( dx * wy - dy * wx ) / det;

		if ( t > 1e-6 && s >= 0 && s <= 1 && t < best ) {

			best = t; found = seg;

		}

	}

	return found === null ? null : { seg: found, p: [ o[ 0 ] + best * dx, o[ 1 ] + best * dy ] };

}

// One path from the camera through pixel `pixel`: a random direction at every bounce, weighted by the cosine, so
// that the path carries the product of what its surfaces reflect. It is worth that when it reaches the light.
function trace( pixel, random, all ) {

	const s = ( ( pixel + random() ) / PIXELS * 2 - 1 ) * Math.tan( HALF ), angle = AIM + Math.atan( s );
	const points = [ CAMERA ], carried = [ 1, 1, 1 ];
	let o = CAMERA, dx = Math.cos( angle ), dy = Math.sin( angle ), skip = null;

	for ( let depth = 0; depth < DEPTH; depth ++ ) {

		const hit = cast( o, dx, dy, all, skip );

		if ( hit === null ) break;

		points.push( hit.p );

		if ( hit.seg.emit ) return { points, value: carried, end: 'light', first: points.length === 2 ? hit.seg : undefined };
		if ( hit.seg.exit ) return { points, value: [ 0, 0, 0 ], end: 'exit' };

		hit.seg.albedo.forEach( ( c, i ) => carried[ i ] *= c );

		const [ nx, ny ] = hit.seg.n, sin = 2 * random() - 1, cos = Math.sqrt( 1 - sin * sin );

		o = hit.p; skip = hit.seg;
		dx = nx * cos - ny * sin; dy = ny * cos + nx * sin;

	}

	return { points, value: [ 0, 0, 0 ], end: 'lost' };

}

const length = ( [ a, b ] ) => Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] );
const legs = ( points ) => points.slice( 1 ).map( ( p, i ) => [ points[ i ], p ] );

export default function ( d ) {

	const { tl } = d, all = scene( rgb( C.bounce ).map( ( c ) => 0.15 + 0.75 * c ) );

	// what each pixel sees first
	const seen = Array.from( { length: PIXELS }, ( _, i ) => {

		const angle = AIM + Math.atan( ( ( i + 0.5 ) / PIXELS * 2 - 1 ) * Math.tan( HALF ) );
		return cast( CAMERA, Math.cos( angle ), Math.sin( angle ), all, null );

	} );

	// the reference: many more paths, from other numbers
	const truth = seen.map( ( _, i ) => {

		const random = rng( 77000 + i ), sum = [ 0, 0, 0 ];

		for ( let k = 0; k < REFERENCE; k ++ ) trace( i, random, all ).value.forEach( ( c, j ) => sum[ j ] += c / REFERENCE );

		return sum;

	} );

	// The paths of a seed: for every pixel its first paths, and its average at each stage.
	const render = ( seed ) => seen.map( ( _, i ) => {

		const random = rng( seed * 100 + i ), sum = [ 0, 0, 0 ], first = [], stages = [];

		for ( let k = 1; k <= STAGES.at( - 1 ); k ++ ) {

			const path = trace( i, random, all );

			if ( k <= 2 ) first.push( path );
			path.value.forEach( ( c, j ) => sum[ j ] += c );
			if ( STAGES.includes( k ) ) stages.push( sum.map( ( c ) => c / k ) );

		}

		return { first, stages };

	} );

	// the path that is followed: the first of a pixel of the floor, three bounces long, with legs that can be told apart
	const floor = seen.findLastIndex( ( hit ) => hit.seg === all[ 0 ] ) - 2;
	const fine = ( path, end, bounces ) => path.end === end && path.points.length === bounces + 2 && legs( path.points ).every( ( leg ) => length( leg ) > 170 ) && path.points.slice( 1, - 1 ).every( ( p ) => p[ 0 ] > 300 || p[ 1 ] > 640 );
	let seed = 1;

	while ( seed < 3000 && ! fine( trace( floor, rng( seed * 100 + floor ), all ), 'light', 3 ) ) seed ++;

	const pixels = render( seed ), hero = pixels[ floor ].first[ 0 ];

	if ( ! fine( hero, 'light', 3 ) ) throw new Error( 'path-tracing: no path to follow.' );

	// a path that leaves by the skylight
	let other = 1, escape;

	do escape = trace( floor + 1, rng( 500000 + other ), all ); while ( ! ( fine( escape, 'exit', 2 ) && escape.points[ 1 ][ 0 ] < hero.points[ 1 ][ 0 ] - 20 ) && ++ other < 3000 );

	if ( ! fine( escape, 'exit', 2 ) ) throw new Error( 'path-tracing: no path that leaves the scene.' );

	// more paths, less error: every stage is closer to the reference, and the last is close
	const error = STAGES.map( ( _, k ) => Math.sqrt( pixels.reduce( ( sum, pixel, i ) => sum + pixel.stages[ k ].reduce( ( e, c, j ) => e + ( c - truth[ i ][ j ] ) ** 2, 0 ), 0 ) / PIXELS / 3 ) );
	const level = Math.max( ...truth.flat() );

	if ( error.some( ( e, k ) => k > 0 && e > 0.6 * error[ k - 1 ] ) || error.at( - 1 ) > 0.04 * level ) throw new Error( `path-tracing: the error does not fall with more paths (${ error.map( ( e ) => ( e / level ).toFixed( 3 ) ) }).` );

	// what comes for free: a penumbra across the floor, and the colour of the wall on the side of the box that no light reaches
	const ground = truth.filter( ( _, i ) => seen[ i ].seg === all[ 0 ] ).map( ( v ) => v[ 0 ] ), side = truth.filter( ( _, i ) => seen[ i ].seg.side );
	const steps = ground.filter( ( v ) => v > 0.3 * Math.max( ...ground ) && v < 0.8 * Math.max( ...ground ) ).length;

	if ( steps < 2 ) throw new Error( 'path-tracing: the shadow on the floor is not soft.' );
	if ( side.length < 2 || side.some( ( v ) => v[ 2 ] < 1.15 * v[ 0 ] && v[ 1 ] < 1.15 * v[ 0 ] ) ) throw new Error( 'path-tracing: the wall does not colour the box.' );

	const shade = ( v ) => `rgb(${ v.map( ( c ) => Math.round( 255 * Math.min( 1, c / level ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`;
	const raw = ( id, [ a, b ], opts ) => `<line id="${ id }" x1="${ a[ 0 ].toFixed( 1 ) }" y1="${ a[ 1 ].toFixed( 1 ) }" x2="${ b[ 0 ].toFixed( 1 ) }" y2="${ b[ 1 ].toFixed( 1 ) }" stroke-linecap="round" ${ opts } />`;

	// the room
	const wallColor = shade( all.find( ( seg ) => seg.wall ).albedo.map( ( c ) => c * level ) );
	const lens = [ Math.cos( AIM ), Math.sin( AIM ) ], across = [ - lens[ 1 ], lens[ 0 ] ];
	const cam = ( along, side ) => [ CAMERA[ 0 ] + lens[ 0 ] * along + across[ 0 ] * side, CAMERA[ 1 ] + lens[ 1 ] * along + across[ 1 ] * side ];

	// more paths: the first of every pixel, and the second of every other one
	const many = pixels.flatMap( ( pixel, i ) => pixel.first.slice( 0, 1 + i % 2 ) ).filter( ( path ) => path !== hero );

	d.add(
		group( 'many', many.map( ( path ) => legs( path.points ).map( ( [ a, b ] ) => line( ...a, ...b, { stroke: path.end === 'light' ? C.sun : C.faint, sw: 4 } ) ) ), { opacity: 0.55 } ),
		line( ROOM.x0, ROOM.y0, SKY[ 0 ], ROOM.y0, { stroke: C.ink, sw: 8 } ),
		line( SKY[ 1 ], ROOM.y0, ROOM.x1, ROOM.y0, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x1, ROOM.y0, ROOM.x1, ROOM.y1, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x0, ROOM.y1, ROOM.x1, ROOM.y1, { stroke: C.ink, sw: 8 } ),
		line( ROOM.x0, ROOM.y0, ROOM.x0, ROOM.y1, { stroke: wallColor, sw: 18 } ),
		rect( BOX.x0, BOX.y, BOX.x1 - BOX.x0, ROOM.y1 - BOX.y, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		rect( LIGHT[ 0 ], ROOM.y0 - 12, LIGHT[ 1 ] - LIGHT[ 0 ], 24, { id: 'light', fill: '#fff6d8', stroke: C.ink, sw: 4, rx: 6 } ),
		group( 'camera', [
			polygon( [ cam( 0, - 26 ), cam( - 62, - 26 ), cam( - 62, 26 ), cam( 0, 26 ) ], { fill: C.ink } ),
			polygon( [ cam( 0, - 10 ), cam( 26, - 24 ), cam( 26, 24 ), cam( 0, 10 ) ], { fill: C.ink } ),
		] ),
	);

	// the directions a bounce chooses from, at the first hit
	const P1 = hero.points[ 1 ];

	d.add( group( 'fan', Array.from( { length: 7 }, ( _, i ) => {

		const a = ( - 75 + 25 * i ) * Math.PI / 180;
		return line( P1[ 0 ] + Math.sin( a ) * 30, P1[ 1 ] - Math.cos( a ) * 30, P1[ 0 ] + Math.sin( a ) * 120, P1[ 1 ] - Math.cos( a ) * 120, { stroke: C.dim, sw: 4, dash: '10 10' } );

	} ) ) );

	// the two paths that are followed
	const out = escape.points.at( - 1 ), before = escape.points.at( - 2 ), away = [ out[ 0 ] - before[ 0 ], out[ 1 ] - before[ 1 ] ].map( ( v ) => v / length( [ before, out ] ) * 44 );
	const gone = [ out[ 0 ] + away[ 0 ], out[ 1 ] + away[ 1 ] ];

	d.add(
		group( 'escape', [
			legs( [ ...escape.points.slice( 0, - 1 ), gone ] ).map( ( leg, i ) => raw( `e${ i }`, leg, `stroke="${ C.warn }" stroke-width="7" stroke-dasharray="18 14"` ) ),
			escape.points.slice( 1, - 1 ).map( ( p, i ) => circle( ...p, 11, { id: `ed${ i }`, fill: C.warn } ) ),
		] ),
		legs( hero.points ).map( ( leg, i ) => raw( `h${ i }`, leg, `stroke="${ C.sun }" stroke-width="9"` ) ),
		hero.points.slice( 1 ).map( ( p, i, list ) => circle( ...p, 13, { id: `hd${ i }`, fill: i === list.length - 1 ? C.good : C.sun, stroke: C.ground, sw: 4 } ) ),
	);

	// the image, a row per stage: the average of that many paths
	const row = ( k ) => STRIP.y + k * ( STRIP.h + STRIP.gap );

	d.add(
		STAGES.map( ( count, k ) => group( `row${ k }`, [
			text( ROOM.x0, row( k ) + 41, count === 1 ? '1 path' : `${ count } paths`, { id: `name${ k }`, size: 38, weight: 700, fill: k === 0 ? C.warn : k === STAGES.length - 1 ? C.good : C.dim } ),
			pixels.map( ( pixel, i ) => rect( STRIP.x + i * STRIP.w, row( k ), STRIP.w + 0.5, STRIP.h, { fill: shade( pixel.stages[ k ] ) } ) ),
			rect( STRIP.x, row( k ), PIXELS * STRIP.w, STRIP.h, { stroke: C.edge, sw: 4 } ),
		] ) ),
		rect( STRIP.x + floor * STRIP.w, row( 0 ), STRIP.w, STRIP.h, { id: 'pixel', stroke: C.sun, sw: 7 } ),
	);

	// what the image has for free
	const plate = ( id, x, y, label ) => group( id, [
		rect( x - label.length * 10.5 - 18, y - 44, label.length * 21 + 36, 60, { fill: C.ground, stroke: C.ink, sw: 4, rx: 10 } ),
		text( x, y, label, { size: 38, weight: 700, anchor: 'middle' } ),
	] );

	d.add( plate( 'soft', 400, 870, 'soft shadow' ), plate( 'bleed', 420, 760, 'colour bleed' ) );

	const grow = ( id, [ a, b ], t, duration ) => {

		tl.set( id, { opacity: 1 }, t );
		tl.fromTo( id, { attr: { x2: + a[ 0 ].toFixed( 1 ), y2: + a[ 1 ].toFixed( 1 ) } }, { attr: { x2: + b[ 0 ].toFixed( 1 ), y2: + b[ 1 ].toFixed( 1 ) }, duration, ease: 'none', immediateRender: false }, t );

	};

	const from = d.cue( 'From the camera' ), shoot = d.cue( 'shoot a ray' ), pick = d.cue( 'pick one random' ), keep = d.cue( 'Keep bouncing' ), reach = d.cue( 'reaches a light' );
	const leaves = d.cue( 'or leaves the scene' ), one = d.cue( 'One path gives' ), average = d.cue( 'Average thousands' ), free = d.cue( 'with soft shadows' );
	const heroLegs = legs( hero.points ), escapeLegs = legs( [ ...escape.points.slice( 0, - 1 ), gone ] );

	tl.set( '#fan, #escape, #soft, #bleed, #pixel', { opacity: 0 }, 0 );
	tl.set( '#e0, #e1, #e2, #ed0, #ed1', { opacity: 0 }, 0 );

	// one path, from the camera
	tl.to( '#many, #row0, #row1, #row2, #row3, #h0, #h1, #h2, #h3, #hd0, #hd1, #hd2, #hd3', { opacity: 0, duration: 0.3 }, from - 0.4 );
	tl.pulse( '#camera', from, { amount: 1.25 } );
	grow( '#h0', heroLegs[ 0 ], shoot, 0.7 );
	tl.to( '#hd0', { opacity: 1, duration: 0.2 }, d.cue( 'hits a surface' ) );
	tl.to( '#fan', { opacity: 1, duration: 0.3 }, pick );
	grow( '#h1', heroLegs[ 1 ], d.cue( 'and follow that' ), 0.5 );
	tl.to( '#hd1', { opacity: 1, duration: 0.2 }, d.cue( 'and follow that' ) + 0.5 );
	tl.to( '#fan', { opacity: 0, duration: 0.3 }, keep - 0.2 );
	grow( '#h2', heroLegs[ 2 ], keep + 0.1, 0.5 );
	tl.to( '#hd2', { opacity: 1, duration: 0.2 }, keep + 0.6 );
	grow( '#h3', heroLegs[ 3 ], reach - 0.5, 0.5 );
	tl.to( '#hd3', { opacity: 1, duration: 0.2 }, reach );
	tl.pulse( '#light', reach, { amount: 1.15 } );

	// another leaves
	tl.set( '#escape', { opacity: 1 }, leaves - 0.2 );
	escapeLegs.forEach( ( leg, i ) => {

		grow( `#e${ i }`, leg, leaves - 0.2 + i * 0.3, 0.3 );
		if ( i < 2 ) tl.to( `#ed${ i }`, { opacity: 1, duration: 0.15 }, leaves + 0.1 + i * 0.3 );

	} );

	// one guess
	tl.to( '#escape', { opacity: 0, duration: 0.3 }, one - 0.1 );
	tl.to( '#row0', { opacity: 1, duration: 0.3 }, d.cue( 'one noisy guess' ) );
	tl.to( '#pixel', { opacity: 1, duration: 0.3 }, d.cue( 'at that pixel' ) );

	// many
	tl.to( '#many', { opacity: 0.55, duration: 0.5 }, average );
	tl.to( '#pixel', { opacity: 0, duration: 0.3 }, average );
	tl.to( '#row1', { opacity: 1, duration: 0.3 }, average + 0.5 );
	tl.to( '#row2', { opacity: 1, duration: 0.3 }, d.cue( 'and the guesses settle' ) );
	tl.to( '#row3', { opacity: 1, duration: 0.3 }, d.cue( 'the true image' ) );
	tl.to( '#soft', { opacity: 1, duration: 0.3 }, free + 0.2 );
	tl.to( '#bleed', { opacity: 1, duration: 0.3 }, d.cue( 'colour bleeding' ) );
	tl.to( '#soft, #bleed', { opacity: 0, duration: 0.3 }, d.cue( 'Nothing is faked' ) );
	tl.pulse( '#name3', d.cue( 'very slow' ), { amount: 1.15 } );

}
