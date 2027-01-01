// Two grids of pixels: a new frame with one sample per pixel, and the running average of the frames so far (the
// history). First a thin line: every frame the samples are nudged by a Halton offset, the line breaks up differently,
// and the average settles on its true coverage. Then a soft shadow: every frame each pixel casts one ray to a random
// point of an area light, and the same average settles on the penumbra. Every frame and every average is computed.

import { C, AREA, circle, group, rect, text } from '../shared/draw.js';

const W = 18, H = 5, CELL = 50, TOP = [ 610, 950 ]; // the new frame and the history
const FRAMES = 16;
const LINE = { from: [ 0, 1.15 ], to: [ W, 3.85 ], half: 0.3 }; // a line 0.6 pixels wide
const LIGHT = { x: [ 0, 18 ], h: 10 }, BLOCKER = { x: 9, h: 4 }; // an area light over the floor, and an edge under it that covers x < 9
const DARK = [ 6, 18, 38 ], BRIGHT = [ 255, 244, 214 ];

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

function halton( index, base ) {

	let f = 1, r = 0;
	for ( let i = index; i > 0; i = Math.floor( i / base ) ) r += ( f /= base ) * ( i % base );
	return r;

}

// brightness is light, so it is encoded for the screen
const css = ( v ) => `rgb(${ DARK.map( ( a, k ) => Math.round( a + ( BRIGHT[ k ] - a ) * v ** ( 1 / 2.2 ) ) ).join( ',' ) })`;

// Whether a point is on the line.
function onLine( x, y ) {

	const [ ax, ay ] = LINE.from, dx = LINE.to[ 0 ] - ax, dy = LINE.to[ 1 ] - ay;
	return Math.abs( ( x - ax ) * dy - ( y - ay ) * dx ) / Math.hypot( dx, dy ) < LINE.half ? 1 : 0;

}

// Whether the point x of the floor sees the point `u` (0 to 1) of the light past the blocker.
function sees( x, u ) {

	const lx = LIGHT.x[ 0 ] + ( LIGHT.x[ 1 ] - LIGHT.x[ 0 ] ) * u;
	return x + ( lx - x ) * BLOCKER.h / LIGHT.h >= BLOCKER.x ? 1 : 0;

}

const pixels = ( fn ) => Array.from( { length: W * H }, ( _, k ) => fn( k % W, Math.floor( k / W ) ) );
// The mean of `fn` over a pixel.
const fine = ( fn ) => {

	let sum = 0;
	for ( let a = 0; a < 32; a ++ ) for ( let b = 0; b < 32; b ++ ) sum += fn( ( a + 0.5 ) / 32, ( b + 0.5 ) / 32 );
	return sum / 1024;

};

const error = ( image, truth ) => Math.sqrt( image.reduce( ( sum, v, k ) => sum + ( v - truth[ k ] ) ** 2, 0 ) / image.length );

// The running averages of frames.
const averages = ( frames ) => frames.map( ( _, n ) => frames[ 0 ].map( ( _, k ) => frames.slice( 0, n + 1 ).reduce( ( sum, frame ) => sum + frame[ k ], 0 ) / ( n + 1 ) ) );

const jitter = Array.from( { length: FRAMES }, ( _, n ) => [ halton( n + 1, 2 ), halton( n + 1, 3 ) ] );
const random = mulberry32( 7 );

const edge = { frames: jitter.map( ( [ jx, jy ] ) => pixels( ( i, j ) => onLine( i + jx, j + jy ) ) ), truth: pixels( ( i, j ) => fine( ( a, b ) => onLine( i + a, j + b ) ) ) };
const shadow = { frames: jitter.map( () => pixels( ( i ) => sees( i + 0.5, random() ) ) ), truth: pixels( ( i ) => fine( ( a ) => sees( i + 0.5, a ) ) ) };

for ( const [ name, scene ] of Object.entries( { edge, shadow } ) ) {

	scene.averages = averages( scene.frames );
	if ( error( scene.averages.at( - 1 ), scene.truth ) > 0.5 * Math.min( ...scene.frames.map( ( frame ) => error( frame, scene.truth ) ) ) ) throw new Error( `why-taa: the average of the ${ name } is not much closer to the truth than a frame.` );

}

// with one sample per pixel the line is in pieces: some columns have none of it
if ( ! edge.frames.every( ( frame ) => Array.from( { length: W }, ( _, i ) => frame.some( ( v, k ) => k % W === i && v === 1 ) ).includes( false ) ) ) throw new Error( 'why-taa: the line does not break up.' );
if ( new Set( shadow.frames.map( ( frame ) => frame.join( '' ) ) ).size < FRAMES ) throw new Error( 'why-taa: the frames of the shadow do not differ.' );

export default function ( d ) {

	const { tl } = d;
	const grid = ( id, image, top ) => group( id, image.map( ( v, k ) => rect( AREA.x + ( k % W ) * CELL + 1.5, top + Math.floor( k / W ) * CELL + 1.5, CELL - 3, CELL - 3, { fill: css( v ) } ) ), { cls: 'img' } );

	d.add(
		TOP.map( ( top ) => rect( AREA.x - 6, top - 6, W * CELL + 12, H * CELL + 12, { fill: C.ground, stroke: C.faint, sw: 4, rx: 8 } ) ),
		Object.entries( { edge, shadow } ).map( ( [ name, scene ] ) => group( name, [
			scene.frames.map( ( frame, n ) => grid( `${ name }-new${ n }`, frame, TOP[ 0 ] ) ),
			scene.averages.map( ( image, n ) => grid( `${ name }-avg${ n }`, image, TOP[ 1 ] ) ),
		] ) ),
		group( 'samples', pixels( ( i, j ) => circle( AREA.x + i * CELL, TOP[ 0 ] + j * CELL, 7, { fill: C.warn, stroke: C.ground, sw: 4 } ) ) ),
		text( AREA.x, TOP[ 0 ] - 26, 'new frame', { size: 44, weight: 700, head: true } ),
		text( AREA.x, TOP[ 1 ] - 26, 'history', { size: 44, weight: 700, head: true, fill: C.sun } ),
		text( AREA.right, TOP[ 0 ] - 26, 'thin line', { id: 'what1', size: 44, weight: 700, head: true, anchor: 'end', fill: C.dim } ),
		text( AREA.right, TOP[ 0 ] - 26, 'soft shadow', { id: 'what2', size: 44, weight: 700, head: true, anchor: 'end', fill: C.dim } ),
		text( AREA.right, TOP[ 1 ] - 26, 'averaged', { id: 'count', size: 44, weight: 700, head: true, anchor: 'end', fill: C.sun } ),
	);

	// Shows frame `n` of a scene and the average up to it.
	const put = ( name, n, time ) => {

		tl.set( `#${ name } .img`, { opacity: 0 }, time );
		tl.set( `#${ name }-new${ n }, #${ name }-avg${ n }`, { opacity: 1 }, time );

	};

	// Plays the frames of a scene from `from` to `to`, and leaves it on the last.
	const play = ( name, from, to ) => {

		for ( let n = 0; n < FRAMES; n ++ ) put( name, n, from + ( to - from ) * n / FRAMES );

	};

	const idea = d.cue( 'nudge the camera' ), same = d.cue( 'But the same average' ), noisy = d.cue( 'one random ray' );

	// the first picture: one frame of the line over the average of them all
	tl.set( '.img, #shadow, #samples, #what2', { opacity: 0 }, 0 );
	tl.set( '#edge-new0, #edge-avg15', { opacity: 1 }, 0 );

	// the samples of each frame, nudged, and the average building up
	tl.to( '#count', { opacity: 0, duration: 0.3 }, idea - 0.3 );
	tl.to( '#samples', { opacity: 1, duration: 0.3 }, idea );
	play( 'edge', idea, same - 0.6 );
	jitter.forEach( ( [ jx, jy ], n ) => tl.set( '#samples', { x: jx * CELL, y: jy * CELL }, idea + ( same - 0.6 - idea ) * n / FRAMES ) );
	tl.to( '#count', { opacity: 1, duration: 0.3 }, d.cue( 'many samples' ) );

	// the same average over a noisy effect
	tl.to( '#edge, #samples, #what1, #count', { opacity: 0, duration: 0.3 }, same - 0.3 );
	tl.to( '#shadow, #what2', { opacity: 1, duration: 0.3 }, same );
	put( 'shadow', 0, same - 0.3 );
	play( 'shadow', noisy, d.end - 1.2 );
	tl.to( '#count', { opacity: 1, duration: 0.3 }, d.cue( 'Monte Carlo' ) );

	// back to the first picture
	put( 'edge', 0, same );
	tl.set( '#edge-avg0', { opacity: 0 }, same );
	tl.set( '#edge-avg15', { opacity: 1 }, same );
	tl.to( '#shadow, #what2', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#edge, #what1', { opacity: 1, duration: 0.3 }, d.end + 0.2 );

}
