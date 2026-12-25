// A frame of chunky pixels: a striped object moving to the right over a still background of pillars and stars. Without
// blur it jumps from frame to frame. Its velocity buffer is drawn as an arrow in every pixel that moved and a dot in
// every pixel that did not. Then each pixel is averaged with samples along its velocity, centred on it: the background
// does not change and the stripes of the object smear into streaks, longer the longer the shutter is open.
// The frames, the velocities and every average are computed.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

const W = 25, H = 14, CELL = 36, LEFT = 90, TOP = 600;
const OBJ = { w: 9, h: 5, row: 4 }, START = 1, STEP = 6, NOW = 1; // the object, where it starts, the pixels it moves in a frame, and the frame that is blurred
const SHUTTERS = [ 2, 4, 6 ]; // the pixels the object moves while the shutter is open
const BAR = { x: 300, y: 462, w: 690, h: 46 };

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const css = ( c ) => `rgb(${ c.map( Math.round ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d, random = mulberry32( 5 );

	// the still background
	const stars = new Set( Array.from( { length: 14 }, () => Math.floor( random() * W ) + Math.floor( random() * 12 ) * W ) );
	const still = ( i, j ) => j >= 12 ? ( ( i + j ) % 2 ? [ 78, 90, 128 ] : [ 50, 58, 90 ] ) : i % 5 === 2 && j >= 2 ? [ 104, 118, 165 ] : stars.has( i + j * W ) ? [ 235, 235, 245 ] : [ 22, 30, 56 ];

	// the object, in its own pixels: stripes across its motion and a band along it
	const body = ( u, v ) => u >= 0 && u < OBJ.w && v >= 0 && v < OBJ.h && ( ( u - 4 ) / 4.6 ) ** 2 + ( ( v - 2 ) / 2.6 ) ** 2 <= 1;
	const paint = ( u, v ) => v === 2 ? [ 250, 244, 228 ] : u % 2 === 0 ? [ 255, 176, 46 ] : [ 150, 52, 30 ];
	const corner = ( frame ) => START + frame * STEP;
	const inside = ( frame, i, j ) => body( i - corner( frame ), j - OBJ.row );
	const colour = ( frame, i, j ) => inside( frame, i, j ) ? paint( i - corner( frame ), j - OBJ.row ) : still( i, j );

	// the velocity buffer of this frame: how far the surface in a pixel moved since the last frame
	const velocity = ( i, j ) => inside( NOW, i, j ) ? STEP : 0;

	// a pixel, averaged with samples along the part of its velocity that the shutter is open for, centred on it
	const samples = ( i, j, shutter ) => {

		const reach = velocity( i, j ) * shutter / STEP / 2, list = [];

		for ( let o = - reach; o <= reach; o ++ ) list.push( colour( NOW, Math.min( W - 1, Math.max( 0, i + o ) ), j ) );

		return list;

	};

	const mean = ( list ) => [ 0, 1, 2 ].map( ( n ) => list.reduce( ( a, c ) => a + c[ n ], 0 ) / list.length );
	const contrast = ( at ) => { // how much the pixels of the striped row of the object differ from their neighbours

		let sum = 0;
		for ( let u = 1; u < OBJ.w - 1; u ++ ) sum += Math.abs( at( corner( NOW ) + u, OBJ.row + 1 )[ 0 ] - at( corner( NOW ) + u + 1, OBJ.row + 1 )[ 0 ] );
		return sum;

	};

	const streaks = [ ( i, j ) => colour( NOW, i, j ), ...SHUTTERS.map( ( shutter ) => ( i, j ) => mean( samples( i, j, shutter ) ) ) ].map( contrast );

	if ( streaks.some( ( v, k ) => k > 0 && v >= streaks[ k - 1 ] ) ) throw new Error( 'motion-blur: a longer shutter does not smear the object more.' );

	const cell = ( i, j, fill ) => rect( LEFT + i * CELL, TOP + j * CELL, CELL + 0.5, CELL + 0.5, { fill: css( fill ) } );
	const each = ( draw ) => Array.from( { length: W * H }, ( _, k ) => draw( k % W, Math.floor( k / W ) ) );
	const centre = ( i, j ) => [ LEFT + ( i + 0.5 ) * CELL, TOP + ( j + 0.5 ) * CELL ];

	// the frames: the background once, the object where it is in each frame, and what the blur changes
	const blurred = SHUTTERS.map( ( shutter ) => group( 'blur' + shutter, each( ( i, j ) => {

		const sharp = colour( NOW, i, j ), soft = mean( samples( i, j, shutter ) ), changed = soft.some( ( v, n ) => Math.abs( v - sharp[ n ] ) > 1e-9 );

		if ( changed && velocity( i, j ) === 0 ) throw new Error( 'motion-blur: a still pixel does not stay sharp.' );

		return changed ? cell( i, j, soft ) : '';

	} ) ) );

	d.add(
		group( 'still', each( ( i, j ) => cell( i, j, still( i, j ) ) ) ),
		[ 0, 1, 2, 3 ].map( ( frame ) => group( 'frame' + frame, each( ( i, j ) => inside( frame, i, j ) ? cell( i, j, colour( frame, i, j ) ) : '' ) ) ),
		blurred,
		rect( LEFT, TOP, W * CELL, H * CELL, { stroke: C.edge, sw: 4 } ),
	);

	// the velocity buffer, over a dimmed frame
	const was = centre( corner( NOW - 1 ) + 4, OBJ.row + 2 ), is = centre( corner( NOW ) + 4, OBJ.row + 2 ), above = TOP + ( OBJ.row - 1 ) * CELL;

	d.add(
		rect( LEFT, TOP, W * CELL, H * CELL, { id: 'dim', fill: C.ground } ),
		group( 'field', each( ( i, j ) => {

			const [ x, y ] = centre( i, j );
			return velocity( i, j ) > 0 ? arrow( x - 14, y, x + 15, y, { stroke: C.sun, sw: 5, head: 13 } ) : circle( x, y, 7, { fill: C.faint } );

		} ) ),
		group( 'moved', [
			`<ellipse cx="${ was[ 0 ] }" cy="${ was[ 1 ] }" rx="${ 4.6 * CELL }" ry="${ 2.6 * CELL }" fill="none" stroke="${ C.ink }" stroke-width="5" stroke-dasharray="14 12" />`,
			arrow( was[ 0 ], above, is[ 0 ], above, { stroke: C.ink, sw: 9, head: 28 } ),
		] ),
	);

	// one pixel of the object, its samples, and their average
	const pixel = [ corner( NOW ) + 4, OBJ.row + 1 ], taken = samples( ...pixel, STEP ), average = mean( taken ), SW = 64, row = TOP + H * CELL + 20;

	if ( taken.length !== STEP + 1 ) throw new Error( 'motion-blur: the samples of the pixel are not along its velocity.' );

	d.add( group( 'taken', [
		line( ...centre( pixel[ 0 ] - STEP / 2, pixel[ 1 ] ), ...centre( pixel[ 0 ] + STEP / 2, pixel[ 1 ] ), { stroke: C.ink, sw: 5 } ),
		rect( LEFT + pixel[ 0 ] * CELL - 3, TOP + pixel[ 1 ] * CELL - 3, CELL + 6, CELL + 6, { stroke: C.ink, sw: 6, rx: 4 } ),
		taken.map( ( _, k ) => circle( ...centre( pixel[ 0 ] - STEP / 2 + k, pixel[ 1 ] ), 10, { fill: C.ink, stroke: C.ground, sw: 4, cls: 'dot' } ) ),
		taken.map( ( c, k ) => rect( LEFT + k * ( SW + 12 ), row, SW, SW, { fill: css( c ), stroke: C.ink, sw: 4, rx: 6, cls: 'swatch' } ) ),
		group( 'mean', [
			text( LEFT + taken.length * ( SW + 12 ) + 22, row + 50, '=', { size: 56, weight: 700, anchor: 'middle' } ),
			rect( LEFT + taken.length * ( SW + 12 ) + 56, row, SW, SW, { fill: css( average ), stroke: C.good, sw: 6, rx: 6 } ),
			text( LEFT + taken.length * ( SW + 12 ) + 140, row + 46, 'average', { size: 40, weight: 700, fill: C.good } ),
		] ),
	] ) );

	// what stays and what streaks
	const box = ( id, i, j, w, h, stroke ) => rect( LEFT + i * CELL - 5, TOP + j * CELL - 5, w * CELL + 10, h * CELL + 10, { id, stroke, sw: 7, rx: 8 } );

	d.add( box( 'stays', 16, 1.5, 3, 11, C.good ), box( 'streaks', corner( NOW ), OBJ.row, OBJ.w, OBJ.h, C.sun ) );

	// how long the shutter is open, and the names of the stages
	const label = ( id, content, fill ) => text( LEFT, 566, content, { id, size: 46, weight: 700, fill } );

	d.add(
		group( 'shutter', [
			text( LEFT, BAR.y + 38, 'shutter', { size: 44, weight: 700 } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { fill: C.panel, stroke: C.edge, sw: 4, rx: 8 } ),
			rect( BAR.x, BAR.y, BAR.w, BAR.h, { id: 'open', fill: C.sun, rx: 8 } ),
		] ),
		label( 't-strobe', 'no blur: it strobes', C.warn ), label( 't-field', 'velocity buffer', C.sun ), label( 't-taken', 'samples along velocity', C.ink ),
	);

	const on = ( selector, t, opacity = 1 ) => tl.to( selector, { opacity, duration: 0.3 }, t ), off = ( selector, t ) => tl.to( selector, { opacity: 0, duration: 0.3 }, t );

	tl.set( '#frame0, #frame2, #frame3, #blur2, #blur4, #dim, #field, #moved, #taken, .dot, .swatch, #mean, #stays, #streaks, #t-strobe, #t-field, #t-taken', { opacity: 0 }, 0 );

	// no blur: the object jumps from one sharp image to the next
	const strobe = d.cue( 'Without that smear' ), add = d.cue( 'To add it' ), field = d.cue( 'the renderer writes' );
	const show = ( frame, t ) => [ 0, 1, 2, 3 ].forEach( ( k ) => tl.set( '#frame' + k, { opacity: k === frame ? 1 : 0 }, t ) );

	off( '#blur6, #shutter', strobe - 0.2 );
	on( '#t-strobe', strobe );

	for ( let t = strobe + 0.5, frame = 2; t < add - 0.3; t += 0.3, frame = ( frame + 1 ) % 4 ) show( frame, t );

	show( NOW, add - 0.05 );

	// the velocity buffer
	off( '#t-strobe', add );
	on( '#dim', field, 0.6 );
	on( '#field, #t-field', field );
	on( '#moved', d.cue( 'how far that surface moved' ) );

	// the average along the velocity
	const then = d.cue( 'Then each pixel' ), span = Math.min( 1.4, d.cue( 'along its velocity' ) - then );

	off( '#dim, #field, #moved, #t-field', then - 0.3 );
	on( '#taken, #t-taken', then );
	tl.to( '.dot', { opacity: 1, duration: 0.15, stagger: span / taken.length }, then + 0.2 );
	tl.to( '.swatch', { opacity: 1, duration: 0.15, stagger: span / taken.length }, then + 0.2 );
	on( '#mean', then + 0.3 + span );

	// the blurred frame
	const stays = d.cue( 'Still things stay sharp' ), fast = d.cue( 'Fast things streak' ), film = d.cue( 'As with film' );

	off( '#taken, #t-taken', stays - 0.3 );
	on( '#blur6, #stays', stays );
	off( '#stays', fast );
	on( '#streaks', fast );
	off( '#streaks', film - 0.2 );

	// the shutter opens for longer
	const width = ( shutter ) => + ( BAR.w * shutter / STEP ).toFixed( 1 ), steps = [ film, d.cue( 'the length of the streak', 0.5 ), d.cue( 'how long the shutter' ) ];

	tl.set( '#open', { attr: { width: width( SHUTTERS[ 0 ] ) } }, film - 0.1 );
	off( '#blur6', film - 0.1 );
	on( '#blur2, #shutter', film );
	tl.to( '#open', { attr: { width: width( SHUTTERS[ 1 ] ) }, duration: 0.4 }, steps[ 1 ] );
	on( '#blur4', steps[ 1 ] );
	tl.to( '#open', { attr: { width: width( SHUTTERS[ 2 ] ) }, duration: 0.4 }, steps[ 2 ] );
	on( '#blur6', steps[ 2 ] );

	// the first picture is back: the longest streak, and under it the shorter ones
	tl.set( '#blur2, #blur4', { opacity: 0 }, d.end );

}
