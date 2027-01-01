// Screen-space global illumination from the side: a camera, a floor of pixels and a red wall. Cosine-distributed rays
// leave a pixel of the floor into the hemisphere above it and are marched against the depth the camera stored; those
// that pass behind the wall read its colour, the others leave the screen. Below them the floor itself: the red every
// pixel gathers with two rays in one frame, the running average of many frames, and that average filtered.
// The rays, the marches, the estimates of every pixel and their errors are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const CAMERA = [ 140, 660 ], FLOOR = 1090, WALL = { x: 820, w: 80, top: 560 };
const CELLS = 16, CELL = 45, LEFT = WALL.x - CELLS * CELL, DEEP = 80; // the pixels of the floor
const TOP = [ 850, - 140 ], BOTTOM = [ LEFT - CAMERA[ 0 ], FLOOR - CAMERA[ 1 ] ]; // the directions of the edges of the screen
const FROM = 11; // the pixel the rays are drawn from
const SHOWN = 6, STEP = 55, MOST = 40;
const RAYS = 2, FRAMES = 32, EARLY = 4; // rays per pixel per frame, and the frames that are averaged
const RED = [ 255, 74, 66 ], BASE = [ 62, 70, 100 ];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const cross = ( a, b ) => a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ];
const f = ( v ) => v.toFixed( 1 );
const css = ( level ) => `rgb(${ BASE.map( ( v, i ) => Math.round( v + ( RED[ i ] - v ) * Math.min( 1, level * 1.7 ) ) ).join( ',' ) })`;

// How far along a line of sight the camera sees the floor or the wall, as a multiple of ( dx, dy ): the depth buffer.
function stored( dx, dy ) {

	let t = Infinity;
	const floor = ( FLOOR - CAMERA[ 1 ] ) / dy, face = ( WALL.x - CAMERA[ 0 ] ) / dx, top = ( WALL.top - CAMERA[ 1 ] ) / dy;

	if ( floor > 0 && CAMERA[ 0 ] + floor * dx <= WALL.x ) t = Math.min( t, floor );
	if ( face > 0 && CAMERA[ 1 ] + face * dy >= WALL.top && CAMERA[ 1 ] + face * dy <= FLOOR ) t = Math.min( t, face );
	if ( top > 0 && CAMERA[ 0 ] + top * dx >= WALL.x && CAMERA[ 0 ] + top * dx <= WALL.x + WALL.w ) t = Math.min( t, top );

	return t;

}

// Marches a ray from the floor at `x`. `s` is the sine of its angle to the normal: uniform in -1..1 is cosine-distributed.
function march( x, s ) {

	const dir = [ s, - Math.sqrt( 1 - s * s ) ], points = [];

	for ( let k = 1; k <= MOST; k ++ ) {

		const point = [ x + dir[ 0 ] * STEP * k, FLOOR + dir[ 1 ] * STEP * k ], sight = [ point[ 0 ] - CAMERA[ 0 ], point[ 1 ] - CAMERA[ 1 ] ];

		// off screen there is nothing to read
		if ( cross( TOP, sight ) < 0 || cross( BOTTOM, sight ) > 0 ) return { points, left: point };

		const t = stored( ...sight );

		if ( t < 1 - 1e-6 ) return { points, hit: [ CAMERA[ 0 ] + t * sight[ 0 ], CAMERA[ 1 ] + t * sight[ 1 ] ] };

		points.push( point );

	}

	throw new Error( 'screen-space-global-illumination: a ray neither hits nor leaves the screen.' );

}

export default function ( d ) {

	const { tl } = d, random = mulberry32( 7 );
	const centre = ( i ) => LEFT + ( i + 0.5 ) * CELL;

	// how much of what a pixel sees is the wall: a frame, the average of frames, and many rays as the reference
	const gather = ( i, count, jitter ) => Array.from( { length: count }, ( _, k ) => march( centre( i ), ( k + jitter() ) / count * 2 - 1 ).hit !== undefined ? 1 : 0 ).reduce( ( a, b ) => a + b ) / count;
	const reference = Array.from( { length: CELLS }, ( _, i ) => gather( i, 2000, () => 0.5 ) );
	const sums = Array( CELLS ).fill( 0 ), averages = {};
	let noisy;

	for ( let frame = 1; frame <= FRAMES; frame ++ ) {

		const estimate = sums.map( ( _, i ) => gather( i, RAYS, random ) );

		estimate.forEach( ( v, i ) => {

			sums[ i ] += v;

		} );
		if ( frame === 1 ) noisy = estimate;
		if ( frame === EARLY || frame === FRAMES ) averages[ frame ] = sums.map( ( v ) => v / frame );

	}

	const average = averages[ FRAMES ], clean = average.map( ( v, i ) => ( average[ Math.max( 0, i - 1 ) ] + 2 * v + average[ Math.min( CELLS - 1, i + 1 ) ] ) / 4 );
	const error = ( values ) => Math.sqrt( values.reduce( ( sum, v, i ) => sum + ( v - reference[ i ] ) ** 2, 0 ) / CELLS );
	const rough = ( values ) => values.slice( 2 ).reduce( ( sum, v, i ) => sum + Math.abs( v - 2 * values[ i + 1 ] + values[ i ] ), 0 );

	if ( reference[ CELLS - 1 ] < 0.25 || reference[ CELLS - 1 ] < 3 * reference[ 0 ] ) throw new Error( 'screen-space-global-illumination: the wall does not bleed onto the floor beside it.' );
	if ( error( average ) > error( noisy ) / 2 || error( averages[ EARLY ] ) > error( noisy ) ) throw new Error( 'screen-space-global-illumination: accumulation does not clean up the noise.' );
	if ( rough( clean ) >= rough( average ) || error( clean ) > error( noisy ) / 2 ) throw new Error( 'screen-space-global-illumination: the filter does not clean up the average.' );

	// the rays that are drawn: one per stratum of the hemisphere
	const P = [ centre( FROM ), FLOOR ], rays = Array.from( { length: SHOWN }, ( _, k ) => march( P[ 0 ], ( k + 0.2 + 0.6 * random() ) / SHOWN * 2 - 1 ) );
	const hits = rays.filter( ( ray ) => ray.hit !== undefined ), misses = rays.filter( ( ray ) => ray.left !== undefined );

	if ( hits.length < 2 || misses.length < 2 ) throw new Error( 'screen-space-global-illumination: the rays do not show both a hit and a miss.' );

	const most = Math.max( ...rays.map( ( ray ) => ray.points.length ) ) + 1;
	const strip = ( id, values ) => group( id, values.map( ( v, i ) => rect( LEFT + i * CELL + 2, FLOOR + 4, CELL - 4, DEEP - 4, { fill: css( v ) } ) ) );
	const surface = [ `M ${ LEFT } ${ FLOOR } L ${ WALL.x } ${ FLOOR } L ${ WALL.x } ${ WALL.top + 6 }` ];

	d.add(
		// the scene: the screen, the wall, the floor and what it gathers
		[ TOP, BOTTOM ].map( ( dir ) => line( ...CAMERA, CAMERA[ 0 ] + dir[ 0 ], CAMERA[ 1 ] + dir[ 1 ], { stroke: C.dim, sw: 4, dash: '6 16' } ) ),
		rect( WALL.x, WALL.top, WALL.w, FLOOR + DEEP - WALL.top, { fill: css( 1 ) } ),
		rect( LEFT - 4, FLOOR, CELLS * CELL + 4, DEEP + 4, { fill: C.ground } ),
		strip( 'plain', reference.map( () => 0 ) ), strip( 'noisy', noisy ), strip( 'early', averages[ EARLY ] ), strip( 'average', average ), strip( 'clean', clean ),
		line( LEFT - 4, FLOOR, WALL.x, FLOOR, { stroke: C.ink, sw: 6 } ),
		path( surface.join( ' ' ), { id: 'seen', stroke: C.bounce, sw: 12 } ),
		group( 'camera', [
			rect( CAMERA[ 0 ] - 50, CAMERA[ 1 ] - 30, 64, 60, { fill: C.ink, rx: 8 } ),
			polygon( [[ CAMERA[ 0 ] + 14, CAMERA[ 1 ] - 12 ], [ CAMERA[ 0 ] + 44, CAMERA[ 1 ] - 26 ], [ CAMERA[ 0 ] + 44, CAMERA[ 1 ] + 38 ], [ CAMERA[ 0 ] + 14, CAMERA[ 1 ] + 16 ]], { fill: C.ink } ),
		] ),

		// the hemisphere above the pixel, and its rays, step by step
		path( `M ${ P[ 0 ] - 150 } ${ FLOOR } A 150 150 0 0 1 ${ P[ 0 ] + 150 } ${ FLOOR }`, { id: 'dome', stroke: C.sun, sw: 5, fill: C.sun, 'fill-opacity': 0.14, dash: '12 12' } ),
		rays.map( ( ray ) => {

			const points = [ P, ...ray.points, ray.hit ?? ray.left ];
			return points.slice( 1 ).map( ( point, k ) => line( ...points[ k ], ...point, { stroke: C.sun, sw: 6, cls: 'ray step' + k } ) );

		} ),
		rays.map( ( ray ) => ray.points.map( ( point, k ) => circle( ...point, 9, { fill: C.sun, cls: 'ray step' + k } ) ) ),
		misses.map( ( ray ) => path( `M ${ f( ray.left[ 0 ] - 16 ) } ${ f( ray.left[ 1 ] - 16 ) } l 32 32 m 0 -32 l -32 32`, { stroke: C.warn, sw: 8, cls: 'out' } ) ),
		hits.map( ( ray ) => circle( ...ray.hit, 46, { fill: css( 1 ), opacity: 0.45, cls: 'glow' } ) ),
		hits.map( ( ray ) => circle( ...ray.hit, 16, { fill: css( 1 ), stroke: C.ink, sw: 5, cls: 'hit' } ) ),
		hits.map( ( ray, k ) => `<circle id="carry${ k }" class="carry" cx="${ f( ray.hit[ 0 ] ) }" cy="${ f( ray.hit[ 1 ] ) }" r="16" fill="${ css( 1 ) }" stroke="${ C.ink }" stroke-width="5" />` ),
		circle( ...P, 14, { id: 'pixel', fill: C.ink, stroke: C.ground, sw: 4 } ),

		[[ 'seen', 'ON SCREEN', C.bounce ], [ 'march', 'DEPTH BUFFER', C.bounce ], [ 'last', 'LAST FRAME', C.ink ], [ 'light', 'A SMALL LIGHT', C.sun ], [ 'noisy', 'ONE FRAME', C.warn ], [ 'average', 'ACCUMULATED', C.ink ], [ 'clean', 'DENOISED', C.good ], [ 'out', 'OFF SCREEN', C.warn ]]
			.map( ( [ id, label, fill ] ) => text( 100, 490, label, { id: 'n-' + id, size: 50, weight: 700, fill, cls: 'name' } ) ),
	);

	const image = d.cue( 'treats the image itself' ), each = d.cue( 'From each pixel' ), send = d.cue( 'send a few rays' ), marching = d.cue( 'and march them' ), where = d.cue( 'Where a ray hits' );
	const read = d.cue( 'read the colour' ), light = d.cue( 'that surface is now' ), bleeds = d.cue( 'A red wall bleeds' ), noise = d.cue( 'That is noisy' ), temporal = d.cue( 'so temporal accumulation' );
	const denoiser = d.cue( 'and a denoiser' ), trick = d.cue( 'Like every screen-space trick' ), only = d.cue( 'it only knows' ), home = d.end + 0.2;
	const fade = ( selector, opacity, at, duration = 0.35 ) => tl.to( selector, { opacity, duration }, at );
	const swap = ( from, to, at ) => {

		if ( from ) fade( '#n-' + from, 0, at - 0.2, 0.2 ); if ( to ) fade( '#n-' + to, 1, at );

	};

	tl.set( '#seen, #noisy, #early, #average, .glow, .carry, .out, .name', { opacity: 0 }, 0 );

	// the image is the scene: what the camera sees, before any bounce
	fade( '.ray, .hit, #dome, #clean', 0, image - 0.2 ); fade( '#seen', 1, image ); swap( null, 'seen', image );
	tl.pulse( '#camera', image, { amount: 1.25 } );

	// the rays of one pixel, marched together
	swap( 'seen', null, each ); fade( '#seen', 0.3, each ); tl.pulse( '#pixel', each, { amount: 1.8 } );
	fade( '#dome', 1, send );

	const begin = send + 0.7, span = ( where - 0.3 - begin ) / most;

	for ( let k = 0; k <= most; k ++ ) fade( '.step' + k, 1, begin + k * span, 0.2 );

	fade( '#seen', 1, marching ); swap( null, 'march', marching );

	// a hit reads last frame's colour, and is a light
	fade( '.hit', 1, where ); swap( 'march', 'last', read ); fade( '#seen', 0, read );
	swap( 'last', 'light', light ); fade( '.glow', 1, light ); tl.pulse( '.glow', light + 0.3, { amount: 1.3, duration: 0.8 } );

	// the red comes back to the pixel, and every pixel of the floor does the same
	swap( 'light', null, bleeds ); fade( '.carry', 1, bleeds, 0.2 );
	tl.to( '.carry', { attr: { cx: P[ 0 ], cy: FLOOR }, duration: 0.9, ease: 'power2.inOut' }, bleeds + 0.3 );
	fade( '.carry', 0, bleeds + 1.2 ); fade( '#noisy', 1, bleeds + 1.1 ); fade( '.ray, .hit, .glow, #dome', 0.2, bleeds + 1.4 );
	swap( null, 'noisy', noise );
	swap( 'noisy', 'average', temporal ); fade( '#early', 1, temporal ); fade( '#average', 1, temporal + ( denoiser - temporal ) / 2 );
	swap( 'average', 'clean', denoiser + 0.3 ); fade( '#clean', 1, denoiser + 0.3 );
	fade( '#noisy, #early, #average', 0, denoiser + 0.8 );

	// what is off screen is not gathered
	swap( 'clean', null, trick ); fade( '.ray, .hit, #dome', 1, trick ); fade( '.glow', 0, trick );
	fade( '.out', 1, only ); swap( null, 'out', only ); tl.pulse( '.out', only + 0.2, { amount: 1.3 } );

	// back to the first picture
	fade( '.out, #n-out', 0, home );
	hits.forEach( ( ray, k ) => tl.set( '#carry' + k, { attr: { cx: + f( ray.hit[ 0 ] ), cy: + f( ray.hit[ 1 ] ) } }, home ) );

	// the real thing, over the diagram: clips of scenes/, on a plate that comes and goes with them
	const CLIP = [ 96, 480, 888, 632 ];
	const clip = ( name, at, to ) => {

		d.video( name, { at, duration: to - at, rect: CLIP } );
		if ( at > 0 ) fade( '#stage', 1, at, 0.25 );
		if ( to < d.duration ) fade( '#stage', 0, to - 0.25, 0.25 );

	};

	const label = ( id, x, anchor, word, fill ) => text( x, 1172, word, { id, size: 40, weight: 700, anchor, fill } );

	d.add( group( 'stage', [
		rect( 90, 474, 900, 726, { fill: C.panel, stroke: C.edge, sw: 4 } ),
		label( 'real', 540, 'middle', 'REAL-TIME RENDER', C.dim ), label( 'on', 114, 'start', 'BOUNCED LIGHT', C.good ), label( 'off', 966, 'end', 'DIRECT ONLY', C.warn ),
	] ) );

	tl.set( '#on, #off', { opacity: 0 }, 0 );

	// the room of the opening, then the bounced light wiped on, then the first picture again
	clip( 'screen-space-global-illumination', 0, image - 0.15 );
	fade( '#real', 0, image ); fade( '#off', 1, bleeds - 0.2, 0.2 );
	clip( 'screen-space-global-illumination-wipe', bleeds, noise - 0.1 );
	fade( '#on', 1, bleeds + 0.7 ); fade( '#off', 0, noise - 1.1 );
	fade( '#on', 0, noise - 0.4, 0.2 ); fade( '#real', 1, home - 0.2, 0.2 );
	clip( 'screen-space-global-illumination-end', home, d.duration );

}
