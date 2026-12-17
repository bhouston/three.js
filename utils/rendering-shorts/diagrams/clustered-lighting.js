// The view frustum from above, with the camera at the bottom: point lights with their ranges, the frustum cut into tiles
// across the screen and into slices in depth that grow with distance, and for every box (cluster) the list of the lights
// whose range touches it. One pixel is tested against every light, and then only against the list of its box.
// The slices (exponential in depth), the lights (seeded), every list (circle against box, exact) and both counts are computed.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';

const CAMERA = [ 540, 1195 ], SPREAD = 0.625; // the eye, and the tangent of half the field of view
const NEAR = 130, FAR = 720, TILES = 6, SLICES = 5;
const LIGHTS = 56;

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// A point of the frustum: u is -1 to 1 across the screen, z is the depth.
const point = ( u, z ) => [ CAMERA[ 0 ] + u * z * SPREAD, CAMERA[ 1 ] - z ];
const slice = ( k ) => NEAR * ( FAR / NEAR ) ** ( k / SLICES ), tile = ( k ) => - 1 + 2 * k / TILES;

// The distance from a point to a segment.
function distance( [ px, py ], [ ax, ay ], [ bx, by ] ) {

	const dx = bx - ax, dy = by - ay, t = Math.min( 1, Math.max( 0, ( ( px - ax ) * dx + ( py - ay ) * dy ) / ( dx * dx + dy * dy ) ) );
	return Math.hypot( px - ax - t * dx, py - ay - t * dy );

}

// Whether a point is inside a convex polygon.
function within( p, corners ) {

	const sides = corners.map( ( a, k ) => {

		const b = corners[ ( k + 1 ) % corners.length ];
		return ( b[ 0 ] - a[ 0 ] ) * ( p[ 1 ] - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( p[ 0 ] - a[ 0 ] );

	} );

	return sides.every( ( s ) => s >= 0 ) || sides.every( ( s ) => s <= 0 );

}

const touches = ( light, corners ) => within( light.at, corners ) || corners.some( ( a, k ) => distance( light.at, a, corners[ ( k + 1 ) % corners.length ] ) <= light.reach );

export default function ( d ) {

	const { tl } = d, random = mulberry32( 21 );

	for ( let k = 1; k < SLICES; k ++ ) if ( slice( k + 1 ) - slice( k ) <= slice( k ) - slice( k - 1 ) ) throw new Error( 'clustered-lighting: the slices do not get thicker with depth.' );

	// the lights, evenly over the frustum, each with a short range that stays inside it
	const lights = [];

	while ( lights.length < LIGHTS ) {

		const z = Math.sqrt( NEAR * NEAR + random() * ( FAR * FAR - NEAR * NEAR ) ), u = random() * 2 - 1, reach = 18 + random() * 14;

		if ( Math.abs( u ) * z * SPREAD + reach * 1.2 > z * SPREAD || z + reach > FAR || z - reach < NEAR ) continue;
		if ( lights.some( ( l ) => Math.hypot( l.at[ 0 ] - point( u, z )[ 0 ], l.at[ 1 ] - point( u, z )[ 1 ] ) < 30 ) ) continue;

		lights.push( { at: point( u, z ), reach } );

	}

	// the boxes, and the list of each
	const boxes = [];

	for ( let s = 0; s < SLICES; s ++ ) for ( let t = 0; t < TILES; t ++ ) {

		const corners = [ point( tile( t ), slice( s ) ), point( tile( t + 1 ), slice( s ) ), point( tile( t + 1 ), slice( s + 1 ) ), point( tile( t ), slice( s + 1 ) ) ];
		const list = lights.map( ( _, k ) => k ).filter( ( k ) => touches( lights[ k ], corners ) );

		boxes.push( { s, t, corners, list, centre: point( ( tile( t ) + tile( t + 1 ) ) / 2, ( slice( s ) + slice( s + 1 ) ) / 2 ) } );

	}

	const longest = Math.max( ...boxes.map( ( box ) => box.list.length ) );

	// the pixel: a surface in the middle of a box with a typical list
	const box = boxes.find( ( b ) => b.s >= 2 && b.s <= 3 && b.t >= 1 && b.t <= 4 && b.list.length >= 3 && b.list.length <= 5 );

	if ( box === undefined ) throw new Error( 'clustered-lighting: no box with a handful of lights for the pixel.' );
	if ( box.list.length * 8 > LIGHTS || longest * 4 > LIGHTS ) throw new Error( 'clustered-lighting: the lists are not short.' );

	const pixel = box.centre;

	// the list of a box misses no light that reaches a point of it
	lights.forEach( ( l, k ) => {

		if ( Math.hypot( l.at[ 0 ] - pixel[ 0 ], l.at[ 1 ] - pixel[ 1 ] ) <= l.reach && ! box.list.includes( k ) ) throw new Error( 'clustered-lighting: the list of the box misses a light that reaches the pixel.' );

	} );

	const corners = [ point( - 1, NEAR ), point( - 1, FAR ), point( 1, FAR ), point( 1, NEAR ) ];
	const lamp = ( { at, reach }, fill ) => [ circle( ...at, reach, { fill, 'fill-opacity': 0.2, stroke: fill, sw: 4, cls: 'reach' } ), circle( ...at, 7, { fill } ) ];

	d.add(
		line( ...CAMERA, ...corners[ 0 ], { stroke: C.faint, sw: 4 } ), line( ...CAMERA, ...corners[ 3 ], { stroke: C.faint, sw: 4 } ),
		group( 'boxes', boxes.map( ( b ) => polygon( b.corners, { fill: C.bounce, 'fill-opacity': + ( 0.6 * b.list.length / longest ).toFixed( 2 ), cls: 'box' } ) ) ),
		group( 'tiles', Array.from( { length: TILES - 1 }, ( _, k ) => line( ...point( tile( k + 1 ), NEAR ), ...point( tile( k + 1 ), FAR ), { stroke: C.ink, sw: 4, cls: 'tile' } ) ) ),
		group( 'slices', Array.from( { length: SLICES - 1 }, ( _, k ) => line( ...point( - 1, slice( k + 1 ) ), ...point( 1, slice( k + 1 ) ), { stroke: C.ink, sw: 4, cls: 'slice' } ) ) ),
		polygon( corners, { id: 'frustum', fill: 'none', stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } ),
		group( 'lights', lights.map( ( l ) => lamp( l, C.sun ) ) ),
		group( 'every', lights.map( ( l ) => line( ...pixel, ...l.at, { stroke: C.warn, sw: 4, cls: 'test' } ) ) ),
		group( 'lengths', boxes.filter( ( b ) => b.s >= 2 ).map( ( b ) => [
			rect( b.centre[ 0 ] - 22, b.centre[ 1 ] - 24, 44, 48, { fill: C.ground, rx: 8 } ),
			text( b.centre[ 0 ], b.centre[ 1 ] + 14, b.list.length, { size: 38, weight: 700, anchor: 'middle', mono: true } ),
		] ) ),
		line( ...CAMERA, ...pixel, { id: 'ray', stroke: C.ink, sw: 5, dash: '14 10' } ),
		polygon( box.corners, { id: 'mine', fill: 'none', stroke: C.good, sw: 9, 'stroke-linejoin': 'round' } ),
		group( 'list', box.list.map( ( k ) => [ line( ...pixel, ...lights[ k ].at, { stroke: C.good, sw: 6 } ), lamp( lights[ k ], C.good ) ] ) ),
		circle( ...pixel, 13, { id: 'pixel', fill: C.ink, stroke: C.ground, sw: 5 } ),
		polygon( [[ CAMERA[ 0 ] - 26, CAMERA[ 1 ] + 4 ], [ CAMERA[ 0 ] + 26, CAMERA[ 1 ] + 4 ], [ CAMERA[ 0 ], CAMERA[ 1 ] - 34 ]], { fill: C.ink } ),
		group( 'all', [ text( 90, 1096, 'every light', { size: 40, weight: 700, fill: C.dim } ), text( 90, 1188, LIGHTS, { size: 92, weight: 700, mono: true, fill: C.warn } ) ] ),
		group( 'few', [ text( 990, 1096, 'its box', { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ), text( 990, 1188, box.list.length, { size: 92, weight: 700, mono: true, fill: C.good, anchor: 'end' } ) ] ),
	);

	const on = ( selector, t, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, t ), off = ( selector, t ) => tl.to( selector, { opacity: 0, duration: 0.3 }, t );
	const DIM = 0.4;

	tl.set( '#every, .test, #lengths', { opacity: 0 }, 0 );
	tl.set( '#lights', { opacity: DIM }, 0 );

	// the lights alone
	off( '#boxes, #tiles, #slices, #ray, #mine, #list, #pixel, #all, #few', 1.2 );
	on( '#lights', 1.2 );
	tl.to( '.reach', { keyframes: [ { scale: 1.5 }, { scale: 1 } ], transformOrigin: '50% 50%', duration: 0.6, stagger: 0.01 }, d.cue( 'but each one reaches' ) );

	// a pixel against every light
	const testing = d.cue( 'Testing every pixel' ), divide = d.cue( 'So divide the view frustum' );

	on( '#pixel, #every, #all', testing );
	tl.to( '.test', { opacity: 0.75, duration: 0.1, stagger: Math.min( 1.6, divide - testing - 0.6 ) / LIGHTS }, testing + 0.2 );

	// the grid
	off( '#every, #pixel', divide - 0.2 );
	on( '#lights', divide, DIM );
	tl.set( '.tile, .slice, .box', { opacity: 0 }, divide );
	on( '#tiles, #slices, #boxes', divide + 0.1 );
	tl.to( '.tile', { opacity: 1, duration: 0.25, stagger: 0.08 }, d.cue( 'tiles across the screen' ) );
	tl.to( '.slice', { opacity: 1, duration: 0.25, stagger: 0.15 }, d.cue( 'sliced again in depth' ) );

	// the lists
	const once = d.cue( 'Once per frame' ), shade = d.cue( 'To shade a pixel' );

	off( '#all', once - 0.2 );
	tl.to( '.box', { opacity: 1, duration: 0.2, stagger: 0.04 }, once + 0.2 );
	on( '#lengths', d.cue( 'store a short list' ) );

	// the pixel and the list of its box
	off( '#lengths', shade - 0.2 );
	on( '#pixel, #ray', shade );
	on( '#mine', d.cue( 'find its box' ) );
	on( '#list', d.cue( 'loop over only that list' ) );
	on( '#few', d.cue( 'a handful of lights' ) );
	on( '#all', d.cue( 'instead of thousands' ) );

}
