// Two translucent squares, red and blue, blended with the "over" operator in both orders: the colour of the overlap is
// computed for each order and shown as two large swatches. Then one pixel's ray through two panes of glass to a wall,
// against the single slot of the depth buffer. Then the frame as three steps. The blends are done in linear light.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;

// The glass and what is behind it, as stored colours, and how opaque the glass is.
const RED = [ 1, 0.16, 0.12 ], BLUE = [ 0.1, 0.35, 1 ], WHITE = [ 0.93, 0.95, 0.97 ], ALPHA = 0.6;

const over = ( src, dst ) => src.map( ( s, i ) => encode( decode( s ) * ALPHA + decode( dst[ i ] ) * ( 1 - ALPHA ) ) );
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;

const W = 400, LEFT = [ AREA.x, AREA.right - W ], TOP = 600, H = 330, SQ = 220;

export default function ( d ) {

	const { tl } = d;

	// one order: `back` is blended first, then `front` over it
	const order = ( k, front, back, name ) => {

		const x = LEFT[ k ], overlap = over( front, over( back, WHITE ) );
		const bx = x + 30, by = TOP + 25, fx = x + W - 30 - SQ, fy = TOP + H - 25 - SQ; // the square at the back, and the one in front

		return { overlap, svg: [
			text( x + W / 2, TOP - 24, name, { size: 36, weight: 700, anchor: 'middle' } ),
			rect( x, TOP, W, H, { fill: css( WHITE ), rx: 10 } ),
			rect( bx, by, SQ, SQ, { fill: css( over( back, WHITE ) ) } ),
			rect( fx, fy, SQ, SQ, { fill: css( over( front, WHITE ) ) } ),
			rect( fx, fy, bx + SQ - fx, by + SQ - fy, { fill: css( overlap ), stroke: '#10151c', sw: 5 } ),
			rect( x, TOP + H + 40, W, 170, { fill: css( overlap ), stroke: C.ink, sw: 5, rx: 10, cls: 'swatch' } ),
		] };

	};

	const a = order( 0, RED, BLUE, 'RED OVER BLUE' ), b = order( 1, BLUE, RED, 'BLUE OVER RED' );

	if ( Math.hypot( ...a.overlap.map( ( v, i ) => v - b.overlap[ i ] ) ) < 0.3 ) throw new Error( 'transparency: the two orders do not differ visibly.' );

	d.add( group( 'orders', [ a.svg, b.svg, text( AREA.cx, TOP + H + 140, '≠', { id: 'differ', size: 96, weight: 700, anchor: 'middle', fill: C.warn } ) ] ) );

	// one pixel, from the side: its ray goes through two panes of glass and stops at a wall
	const RAY = 720, EYE = 150, PANES = [[ 430, RED ], [ 600, BLUE ]], WALL = 800, SLOT = 1000;
	const hits = [ ...PANES.map( ( [ x ] ) => x ), WALL ];

	d.add( group( 'pixel', [
		text( AREA.x, RAY - 70, 'one pixel', { size: 40, weight: 700 } ),
		line( EYE, RAY, WALL, RAY, { stroke: C.sun, sw: 6 } ),
		PANES.map( ( [ x, colour ] ) => rect( x - 12, RAY - 190, 24, 380, { fill: css( colour ), 'fill-opacity': ALPHA, stroke: css( colour ), sw: 4, rx: 6 } ) ),
		rect( WALL, RAY - 190, 60, 380, { fill: C.ink, rx: 6 } ),
		circle( EYE, RAY, 26, { fill: C.sun } ),
		hits.map( ( x, i ) => group( undefined, [ circle( x, RAY, 20, { fill: C.sun, stroke: C.ground, sw: 5 } ), text( x - 30, RAY - 36, i + 1, { size: 44, weight: 700, anchor: 'end', fill: C.sun } ) ], { cls: 'hit' } ) ),
		group( 'slot', [
			rect( AREA.x, SLOT, 150, 150, { fill: C.ground, stroke: C.warn, sw: 8, rx: 10 } ),
			circle( AREA.x + 75, SLOT + 75, 20, { fill: C.sun } ),
			text( AREA.x + 190, SLOT + 62, 'depth buffer:', { size: 44, weight: 700 } ),
			text( AREA.x + 190, SLOT + 124, [[ '1 slot', C.warn ], ` for ${ hits.length } surfaces` ], { size: 44, weight: 700 } ),
		] ),
	] ) );

	// the frame, in three steps
	const step = ( i, title, note, fill, icon ) => {

		const y = 470 + i * 245;

		return group( `step${ i }`, [
			rect( AREA.x, y, AREA.w, 215, { fill: C.ground, stroke: fill, sw: 6, rx: 14 } ),
			text( AREA.x + 40, y + 92, `${ i + 1 }  ${ title }`, { size: 52, weight: 700, fill } ),
			text( AREA.x + 40, y + 160, note, { size: 40 } ),
			icon( AREA.right - 130, y + 108 ),
		] );

	};

	const panes = ( x, y ) => [ 0, 1, 2 ].map( ( k ) => path( `M ${ x - 60 + k * 50 } ${ y - 40 + k * 10 } v 70 l 30 -14 v -70 z`, { fill: css( [ RED, BLUE, RED ][ k ] ), 'fill-opacity': ALPHA, stroke: C.ink, sw: 4 } ) );

	d.add(
		step( 0, 'OPAQUE', 'any order, depth on', C.good, ( x, y ) => rect( x - 55, y - 55, 110, 110, { fill: C.ink, rx: 6 } ) ),
		step( 1, 'TRANSPARENT', 'back to front', C.sun, panes ),
		step( 2, 'BLEND', 'no depth write', C.bounce, ( x, y ) => [ rect( x - 65, y - 55, 90, 90, { fill: css( over( BLUE, WHITE ) ) } ), rect( x - 25, y - 30, 90, 90, { fill: css( over( RED, WHITE ) ) } ), rect( x - 25, y - 30, 50, 65, { fill: css( a.overlap ) } ) ] ),
	);

	const depth = d.cue( 'And the depth buffer' ), split = d.cue( 'So renderers split' );

	tl.set( '#pixel, .hit, #slot, #step0, #step1, #step2', { opacity: 0 }, 0 );
	tl.pulse( '.swatch', d.cue( 'Red glass over blue' ), { amount: 1.06 } );
	tl.pulse( '#differ', d.cue( 'not the same' ), { amount: 1.5 } );

	// one pixel, several surfaces, one slot
	tl.to( '#orders', { opacity: 0, duration: 0.3 }, depth - 0.3 );
	tl.to( '#pixel', { opacity: 1, duration: 0.3 }, depth );
	tl.to( '#slot', { opacity: 1, duration: 0.3 }, d.cue( 'it keeps one surface' ) );
	tl.to( '.hit', { opacity: 1, duration: 0.2, stagger: 0.3 }, d.cue( 'but through glass' ) );

	// the three steps
	tl.to( '#pixel', { opacity: 0, duration: 0.3 }, split - 0.3 );
	tl.to( '#step0', { opacity: 1, duration: 0.3 }, d.cue( 'Opaque things first' ) );
	tl.to( '#step1', { opacity: 1, duration: 0.3 }, d.cue( 'Then transparent things' ) );
	tl.to( '#step2', { opacity: 1, duration: 0.3 }, d.cue( 'blended on top' ) );

	// back to the first picture
	tl.to( '#step0, #step1, #step2', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#orders', { opacity: 1, duration: 0.4 }, d.end + 0.2 );

}
