// A bright block crossing a dark ground of pixels, blended frame after frame with its reprojected history: the pixels
// it left keep its colour for a while, a ghost. One of those pixels on a brightness axis: its history is far outside
// the range of its 3 by 3 neighbours in the new frame, and the clamp pulls it to the edge of that range. Then the
// same frames blended with the clamp. Both pictures are simulated, frame by frame, and the range is that of the pixel.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const W = 14, H = 6, CELL = 60, X0 = 120, Y0 = 640;
const BLOCK = { w: 3, rows: [ 1, 4 ], level: 0.95 }, SPEED = 2, STEPS = 4, START = 1; // the block moves SPEED pixels a frame
const BLEND = 0.25; // how much of the new frame is blended in
const DARK = [ 20, 26, 50 ], BRIGHT = [ 255, 216, 120 ];
const AXIS = { x: 330, w: 630, y: 1120 };

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const css = ( v ) => `rgb(${ DARK.map( ( a, k ) => Math.round( a + ( BRIGHT[ k ] - a ) * v ) ).join( ',' ) })`;
const clamp = ( v, low, high ) => Math.min( high, Math.max( low, v ) );

export default function ( d ) {

	const { tl } = d, random = mulberry32( 3 );
	const ground = Array.from( { length: W * H }, () => 0.05 + 0.13 * random() ); // the ground is still
	const inBlock = ( i, j, frame ) => j >= BLOCK.rows[ 0 ] && j <= BLOCK.rows[ 1 ] && i >= START + frame * SPEED && i < START + frame * SPEED + BLOCK.w;
	const render = ( frame ) => ground.map( ( v, k ) => inBlock( k % W, Math.floor( k / W ), frame ) ? BLOCK.level : v );

	// The lowest and highest of the 3 by 3 pixels around one.
	const range = ( image, i, j ) => {

		const values = [];
		for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) values.push( image[ clamp( i + u, 0, W - 1 ) + clamp( j + v, 0, H - 1 ) * W ] );
		return [ Math.min( ...values ), Math.max( ...values ) ];

	};

	// Blends the frames, each with the history that its motion vectors lead back to. Returns the last image and the histories it read.
	function accumulate( clamped ) {

		let image = render( 0 ), histories = null;

		for ( let frame = 1; frame <= STEPS; frame ++ ) {

			const now = render( frame ), previous = image;

			histories = now.map( ( _, k ) => previous[ k - ( inBlock( k % W, Math.floor( k / W ), frame ) ? SPEED : 0 ) ] );
			image = now.map( ( v, k ) => {

				const history = clamped ? clamp( histories[ k ], ...range( now, k % W, Math.floor( k / W ) ) ) : histories[ k ];
				return history + ( v - history ) * BLEND;

			} );

		}

		return { image, histories };

	}

	const ghost = accumulate( false ), clean = accumulate( true ), now = render( STEPS );
	const tail = START + STEPS * SPEED, row = 2, pixel = [ tail - 2, row ], index = pixel[ 0 ] + row * W; // two pixels behind the block
	const history = ghost.histories[ index ], [ low, high ] = range( now, ...pixel );
	const most = Math.max( ...ground );

	// the trail: every pixel the block left is brighter than the ground, without the clamp
	for ( let i = START; i < tail; i ++ ) if ( ghost.image[ i + row * W ] < most + 0.1 ) throw new Error( 'history-clamping: there is no ghost trail.' );
	if ( history < high + 0.5 ) throw new Error( 'history-clamping: the history of the pixel is not outside the range of its neighbours.' );

	// with the clamp only the pixels next to the block, whose neighbours include it, keep some of it
	for ( let i = START; i < tail - 1; i ++ ) if ( clean.image[ i + row * W ] > most ) throw new Error( 'history-clamping: the clamp leaves a trail.' );

	const cells = ( id, image ) => group( id, image.map( ( v, k ) => rect( X0 + ( k % W ) * CELL + 1.5, Y0 + Math.floor( k / W ) * CELL + 1.5, CELL - 3, CELL - 3, { fill: css( v ), rx: 4 } ) ) );
	const corner = ( [ i, j ] ) => [ X0 + i * CELL, Y0 + j * CELL ];

	d.add(
		rect( X0 - 6, Y0 - 6, W * CELL + 12, H * CELL + 12, { fill: C.ground, stroke: C.edge, sw: 4, rx: 10 } ),
		cells( 'ghost', ghost.image ), cells( 'clean', clean.image ),
		arrow( X0 + ( START + 1.5 ) * CELL, Y0 - 34, X0 + ( tail + 1.5 ) * CELL, Y0 - 34, { id: 'move', stroke: C.sun, sw: 8, head: 26 } ),
		group( 'trail', [
			path( `M ${ X0 + START * CELL } ${ Y0 + H * CELL + 20 } v 14 H ${ X0 + tail * CELL } v -14`, { stroke: C.warn, sw: 6 } ),
			text( X0 + ( START + tail ) / 2 * CELL, Y0 + H * CELL + 84, 'ghost', { size: 48, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		rect( ...corner( [ pixel[ 0 ] - 1, row - 1 ] ), 3 * CELL, 3 * CELL, { id: 'window', stroke: C.good, sw: 7, rx: 6 } ),
		rect( ...corner( pixel ), CELL, CELL, { id: 'pixel', stroke: C.ink, sw: 7, rx: 6 } ),
	);

	// the pixel's neighbours in the new frame, and the brightness axis
	const at = ( v ) => AXIS.x + v * AXIS.w, P = 50;

	d.add(
		group( 'patch', [
			text( 100, 1038, 'new frame', { size: 32, weight: 700, fill: C.good } ),
			...Array.from( { length: 9 }, ( _, k ) => rect( 100 + ( k % 3 ) * P + 2, 1048 + Math.floor( k / 3 ) * P + 2, P - 4, P - 4, { fill: css( now[ index + ( k % 3 - 1 ) + ( Math.floor( k / 3 ) - 1 ) * W ] ), rx: 4 } ) ),
			rect( 100, 1048, 3 * P, 3 * P, { stroke: C.good, sw: 6, rx: 6 } ),
		] ),
		group( 'axis', [
			line( at( 0 ), AXIS.y, at( 1 ), AXIS.y, { stroke: C.dim, sw: 5 } ),
			text( at( 0 ), AXIS.y + 66, 'dark', { size: 36, fill: C.dim } ), text( at( 1 ), AXIS.y + 66, 'bright', { size: 36, fill: C.dim, anchor: 'end' } ),
		] ),
		group( 'band', [
			rect( at( low ), AXIS.y - 26, at( high ) - at( low ), 52, { fill: C.good, rx: 6 } ),
			text( at( 0 ), AXIS.y - 46, 'neighbours', { size: 36, weight: 700, fill: C.good } ),
		] ),
		text( at( 1 ), AXIS.y - 46, 'history', { id: 'stale', size: 36, weight: 700, fill: C.warn, anchor: 'end' } ),
		circle( at( history ), AXIS.y, 20, { id: 'dot', fill: C.warn, stroke: C.ink, sw: 5 } ),
	);

	const on = ( selector, time ) => tl.to( selector, { opacity: 1, duration: 0.3 }, time ), off = ( selector, time ) => tl.to( selector, { opacity: 0, duration: 0.3 }, time );
	const fix = d.cue( 'The fix is' ), pull = d.cue( 'pull it back inside' );

	tl.set( '#clean, #move, #trail, #window, #pixel, #patch, #axis, #band, #stale, #dot', { opacity: 0 }, 0 );

	// the ghost
	on( '#move', d.cue( 'an object moved away' ) );
	on( '#pixel', d.cue( 'what was behind it' ) );
	on( '#trail', d.cue( 'it lingers as a ghost' ) );

	// the history against the neighbours
	off( '#trail, #move', fix - 0.3 );
	on( '#axis, #dot, #stale', d.cue( 'check the history' ) );
	on( '#window, #patch', d.cue( 'Look at the pixel' ) );
	on( '#band', d.cue( 'they span' ) );
	tl.pulse( '#dot', d.cue( 'falls outside' ), { amount: 1.5 } );
	tl.to( '#dot', { attr: { cx: at( high ), fill: C.good }, duration: 0.7, ease: 'power2.inOut' }, pull );
	off( '#stale', pull );

	// the same frames with the clamp
	tl.to( '#clean', { opacity: 1, duration: 0.6 }, d.cue( 'back inside', 0.3 ) );

	// back to the first picture
	off( '#clean, #window, #pixel, #patch, #axis, #band, #dot', d.end );
	tl.set( '#dot', { attr: { cx: at( history ), fill: C.warn } }, d.duration - 0.3 );

}
