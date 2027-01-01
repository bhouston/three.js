// A wall and three spheres rasterized into a grid of pixels, twice. Forward: each object is drawn and lit in turn, and
// the pixels lit are counted, with those that a later object covers. Deferred: the objects are drawn into four images
// (colour, normal, roughness, depth), and the lighting then runs once per pixel from those images. The coverage, the
// surfaces, the lighting (Lambert and Blinn-Phong, one directional light) and both counts are computed, and the two
// images are checked to be the same.

import { C, group, rect, text } from '../shared/draw.js';

const N = 10, CELL = 60, LEFT = 90, TOP = 580, SIZE = N * CELL; // the image
const SMALL = 32, AT = [[ 190, 474 ], [ 570, 474 ], [ 190, 858 ], [ 570, 858 ]]; // the images of the G-buffer
const RIGHT = 990;

// The objects, far to near, in pixels. Depth is 0 at the camera and 1 at the far plane.
const SPHERES = [
	{ centre: [ 3.1, 3.3 ], radius: 3, depth: 0.7, albedo: [ 0.62, 0.42, 0.95 ], roughness: 0.75 },
	{ centre: [ 6.8, 4.7 ], radius: 3, depth: 0.5, albedo: [ 0.3, 0.85, 0.95 ], roughness: 0.25 },
	{ centre: [ 4.4, 7.1 ], radius: 2.8, depth: 0.3, albedo: [ 1, 0.8, 0.25 ], roughness: 0.5 },
];

// What an object is at the centre of a pixel, or null where it does not cover it.
const OBJECTS = [
	() => ( { albedo: [ 0.3, 0.36, 0.5 ], normal: [ 0, 0, 1 ], roughness: 0.95, depth: 0.9 } ),
	...SPHERES.map( ( { centre, radius, depth, albedo, roughness } ) => ( i, j ) => {

		const x = ( i + 0.5 - centre[ 0 ] ) / radius, y = - ( j + 0.5 - centre[ 1 ] ) / radius, z2 = 1 - x * x - y * y;

		return z2 <= 0 ? null : { albedo, normal: [ x, y, Math.sqrt( z2 ) ], roughness, depth: depth - 0.08 * Math.sqrt( z2 ) };

	} ),
];

const normalize = ( v ) => v.map( ( c ) => c / Math.hypot( ...v ) ), dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const LIGHT = normalize( [ - 0.55, 0.6, 0.6 ] ), HALFWAY = normalize( [ LIGHT[ 0 ], LIGHT[ 1 ], LIGHT[ 2 ] + 1 ] ); // the camera looks along z

// The lighting. It needs nothing but what the G-buffer stores.
function light( { albedo, normal, roughness } ) {

	const power = 2 / roughness ** 4 - 2, specular = ( 1 - roughness ) * Math.max( 0, dot( normal, HALFWAY ) ) ** power;

	return albedo.map( ( c ) => c * ( 0.14 + 0.86 * Math.max( 0, dot( normal, LIGHT ) ) ) + specular );

}

const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( 255 * Math.min( 1, Math.max( 0, v ) ) ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, pixels = Array.from( { length: N * N }, ( _, k ) => [ k % N, Math.floor( k / N ) ] );
	const cell = ( left, top, size, [ i, j ], fill, cls ) => rect( left + i * size + 1, top + j * size + 1, size - 2, size - 2, { fill, cls, rx: 3 } );

	// forward: an object is drawn over the image, and each of its pixels that passes the depth test is lit there and then
	const depth = Array( N * N ).fill( 1 ), image = Array( N * N ).fill( null ), lit = OBJECTS.map( () => [] );

	OBJECTS.forEach( ( object, o ) => pixels.forEach( ( pixel, k ) => {

		const surface = object( ...pixel );

		if ( surface === null || surface.depth >= depth[ k ] ) return;

		depth[ k ] = surface.depth;
		image[ k ] = light( surface );
		lit[ o ].push( cell( LEFT, TOP, CELL, pixel, css( image[ k ] ), 'fw fw' + o ) );

	} ) );

	const forward = lit.reduce( ( a, list ) => a + list.length, 0 );

	// deferred: the nearest surface of each pixel is stored, and the lighting runs on what is stored
	const gbuffer = pixels.map( ( pixel ) => OBJECTS.map( ( object ) => object( ...pixel ) ).filter( ( s ) => s !== null ).reduce( ( a, b ) => b.depth < a.depth ? b : a ) );
	const deferred = gbuffer.map( light );

	if ( deferred.some( ( c, k ) => c.some( ( v, n ) => Math.abs( v - image[ k ][ n ] ) > 1e-12 ) ) ) throw new Error( 'forward-vs-deferred: the two images differ.' );

	const wasted = forward - deferred.length;

	if ( wasted < deferred.length * 0.3 ) throw new Error( 'forward-vs-deferred: too few pixels are lit for nothing.' );

	// the image, and the pixels lit
	const count = ( id, y, name, value, fill ) => group( id, [
		text( RIGHT, y, name, { size: 40, weight: 700, anchor: 'end', fill: C.dim } ),
		text( RIGHT, y + 84, value, { id: id + '-n', size: 88, weight: 700, anchor: 'end', mono: true, fill } ),
	] );

	d.add( group( 'big', [
		rect( LEFT - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.edge, sw: 4, rx: 10 } ),
		lit, pixels.map( ( pixel, k ) => cell( LEFT, TOP, CELL, pixel, css( deferred[ k ] ), 'df' ) ),
		text( RIGHT, 620, 'pixels lit', { size: 40, weight: 700, anchor: 'end' } ),
		count( 'fwd', 716, 'forward', forward, C.warn ),
		text( RIGHT, 852, `${ wasted } wasted`, { id: 'waste', size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		count( 'dfr', 950, 'deferred', deferred.length, C.good ),
		text( RIGHT, 1110, '+ 4 images', { id: 'memory', size: 36, weight: 700, anchor: 'end', fill: C.warn } ),
		text( RIGHT, 1166, '+ glass pass', { id: 'glass', size: 36, weight: 700, anchor: 'end', fill: C.warn } ),
	] ) );

	const title = ( id, content ) => text( LEFT, TOP - 34, content, { id, size: 52, weight: 700, head: true } );

	d.add( title( 't-fwd', 'FORWARD' ), title( 't-dfr', 'DEFERRED' ) );

	// the G-buffer: the colour image is drawn object by object, as every one of them is
	const grey = ( v ) => css( [ v, v, v ] );
	const LAYERS = [
		[ 'colour', ( s ) => css( s.albedo ) ],
		[ 'normal', ( s ) => css( s.normal.map( ( c ) => c * 0.5 + 0.5 ) ) ],
		[ 'roughness', ( s ) => grey( s.roughness ) ],
		[ 'depth', ( s ) => grey( 1.1 - s.depth ) ],
	];

	d.add( group( 'gbuffer', LAYERS.map( ( [ name, fill ], n ) => {

		const [ left, top ] = AT[ n ];

		return [
			rect( left - 5, top - 5, N * SMALL + 10, N * SMALL + 10, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
			text( left, top - 16, name, { size: 40, weight: 700, cls: 'g' + n } ),
			n === 0
				? OBJECTS.map( ( object, o ) => group( 'drawn' + o, pixels.map( ( pixel ) => object( ...pixel ) ).map( ( s, k ) => s === null ? '' : cell( left, top, SMALL, pixels[ k ], fill( s ) ) ) ) )
				: group( null, gbuffer.map( ( s, k ) => cell( left, top, SMALL, pixels[ k ], fill( s ) ) ), { cls: 'g' + n } ),
		];

	} ) ) );

	const on = ( selector, t ) => tl.to( selector, { opacity: 1, duration: 0.3 }, t ), off = ( selector, t ) => tl.to( selector, { opacity: 0, duration: 0.3 }, t );
	const counting = ( id, to, t, duration ) => tl.to( `#${ id }-n`, { textContent: to, snap: { textContent: 1 }, duration, ease: 'none' }, t );

	tl.set( '.df, #memory, #glass, #t-fwd, #t-dfr, #gbuffer, .g0, .g1, .g2, .g3, #drawn0, #drawn1, #drawn2, #drawn3', { opacity: 0 }, 0 );

	// forward: object after object, lit as it is drawn
	const fwd = d.cue( 'Forward shading' ), covered = d.cue( 'but pixels that are later' ), span = ( covered - fwd - 0.4 ) / OBJECTS.length;
	let sum = 0;

	off( '.fw, #dfr, #waste', fwd - 0.4 );
	tl.set( '#fwd-n', { textContent: 0 }, fwd - 0.1 );
	on( '#t-fwd', fwd );

	lit.forEach( ( list, o ) => {

		const t = fwd + 0.2 + o * span;

		tl.to( '.fw' + o, { opacity: 1, duration: 0.12, stagger: span * 0.75 / list.length }, t );
		counting( 'fwd', sum += list.length, t, span * 0.75 );

	} );

	on( '#waste', d.cue( 'lit for nothing' ) );
	tl.pulse( '#waste', d.cue( 'lit for nothing' ) + 0.3, { amount: 1.15 } );

	// deferred: the geometry first
	const split = d.cue( 'Deferred shading' ), first = d.cue( 'First, draw all the geometry' ), then = d.cue( 'Then light each screen pixel' ), cost = d.cue( 'Lighting cost' );

	off( '#big, #t-fwd', split );
	on( '#gbuffer', split + 0.4 );
	OBJECTS.forEach( ( _, o ) => on( '#drawn' + o, first + 0.2 + o * 0.45 ) );
	[ 'colour, normal', 'normal, roughness', 'roughness and depth', 'depth, in a set' ].forEach( ( phrase, n ) => on( '.g' + n, d.cue( phrase ) ) );

	// and the lighting after, once per pixel
	off( '#gbuffer', then - 0.3 );
	tl.set( '.fw, #fwd, #waste', { opacity: 0 }, then - 0.3 );
	tl.set( '#dfr-n', { textContent: 0 }, then - 0.3 );
	on( '#big, #dfr, #t-dfr', then );
	tl.to( '.df', { opacity: 1, duration: 0.12, stagger: ( cost - then - 0.6 ) / deferred.length }, then + 0.3 );
	counting( 'dfr', deferred.length, then + 0.3, cost - then - 0.5 );
	on( '#fwd, #waste', d.cue( 'not the amount of geometry' ) );

	on( '#memory', d.cue( 'memory' ) );
	on( '#glass', d.cue( 'glass needs' ) );

	// back to the first picture
	off( '#memory, #glass, #t-dfr', d.end );
	tl.set( '.fw', { opacity: 1 }, d.end );

}
