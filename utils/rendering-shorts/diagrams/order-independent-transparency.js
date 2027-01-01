// The A-buffer of one pixel. The pixel's ray goes through three transparent surfaces, drawn in an order that is not
// their order in depth. Each leaves a fragment (colour, opacity, depth) in the list of the pixel; the list is sorted by
// depth and blended back to front, and the colour that gives is shown next to the colour of blending in the order of
// drawing. Before that, two surfaces that cross, from the side: one pixel sees one in front, another pixel the other.
// The blends are done in linear light, the two results are checked to differ, and the crossing is computed.

import { C, AREA, circle, group, line, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;

// The fragments of the pixel in the order they are drawn, and what is behind them.
const FRAGMENTS = [
	{ rgb: [ 0.1, 0.35, 0.95 ], alpha: 0.6, z: 0.35 },
	{ rgb: [ 1, 0.78, 0.1 ], alpha: 0.7, z: 0.8 },
	{ rgb: [ 0.92, 0.15, 0.1 ], alpha: 0.5, z: 0.58 },
];
const BEHIND = [ 0.96, 0.94, 0.9 ];

const over = ( dst, { rgb, alpha } ) => rgb.map( ( s, i ) => encode( decode( s ) * alpha + decode( dst[ i ] ) * ( 1 - alpha ) ) );
const blend = ( list ) => list.reduce( over, BEHIND ); // the first of the list is blended first
const backToFront = ( list ) => [ ...list ].sort( ( a, b ) => b.z - a.z );
const distance = ( a, b ) => Math.hypot( ...a.map( ( v, i ) => v - b[ i ] ) );

const RAY = 650, EYE = 130, pane = ( z ) => 280 + z * 640;
const LIST = { x: AREA.x, w: 480, y: 790, pitch: 84, h: 74 }, RESULT = { x: 610, w: 380, h: 158 };

// Where the segment from a to b meets the segment from p to q, as a share of the way from a to b.
function meet( a, b, p, q ) {

	const rx = b[ 0 ] - a[ 0 ], ry = b[ 1 ] - a[ 1 ], sx = q[ 0 ] - p[ 0 ], sy = q[ 1 ] - p[ 1 ], det = rx * sy - ry * sx;
	const t = ( ( p[ 0 ] - a[ 0 ] ) * sy - ( p[ 1 ] - a[ 1 ] ) * sx ) / det, u = ( ( p[ 0 ] - a[ 0 ] ) * ry - ( p[ 1 ] - a[ 1 ] ) * rx ) / det;

	if ( t < 0 || t > 1 || u < 0 || u > 1 ) throw new Error( 'order-independent-transparency: a ray misses a surface.' );

	return t;

}

export default function ( d ) {

	const { tl } = d;

	const sorted = backToFront( FRAGMENTS ), right = blend( sorted ), wrong = blend( FRAGMENTS );

	if ( distance( right, wrong ) < 0.3 ) throw new Error( 'order-independent-transparency: the order of drawing does not show.' );

	// whatever order the fragments arrive in, the sorted list blends to the same colour
	for ( const order of [[ 0, 1, 2 ], [ 0, 2, 1 ], [ 1, 0, 2 ], [ 1, 2, 0 ], [ 2, 0, 1 ], [ 2, 1, 0 ]] ) {

		if ( distance( blend( backToFront( order.map( ( i ) => FRAGMENTS[ i ] ) ) ), right ) > 1e-9 ) throw new Error( 'order-independent-transparency: the result depends on the order.' );

	}

	// the pixel and its ray, from the side
	d.add( group( 'pixel', [
		line( EYE, RAY, 960, RAY, { stroke: C.sun, sw: 6 } ),
		rect( EYE - 26, RAY - 26, 52, 52, { fill: C.sun, rx: 6 } ),
		text( AREA.x, RAY - 60, 'one pixel', { size: 40, weight: 700, fill: C.sun } ),
		FRAGMENTS.map( ( { rgb, alpha, z }, i ) => [
			rect( pane( z ) - 14, RAY - 80, 28, 160, { fill: css( rgb ), 'fill-opacity': alpha, stroke: css( rgb ), sw: 5, rx: 6 } ),
			text( pane( z ), RAY - 100, `${ i + 1 }`, { size: 44, weight: 700, anchor: 'middle', fill: C.dim } ),
		] ),
		text( AREA.right, RAY - 100, 'drawn', { size: 38, anchor: 'end', fill: C.dim } ),
	] ) );

	d.add( FRAGMENTS.map( ( { z }, i ) => circle( pane( z ), RAY, 13, { id: `hit${ i }`, fill: C.ink, stroke: C.ground, sw: 4 } ) ) );

	// the list of the pixel: a card per fragment, drawn where it is once the list is sorted
	const slot = ( i ) => LIST.y + i * LIST.pitch;

	d.add(
		text( LIST.x, LIST.y - 18, 'A-buffer', { id: 'name', size: 44, weight: 700 } ),
		FRAGMENTS.map( ( fragment, i ) => group( `card${ i }`, [
			rect( LIST.x, slot( sorted.indexOf( fragment ) ), LIST.w, LIST.h, { fill: C.panel, stroke: C.ink, sw: 4, rx: 10 } ),
			rect( LIST.x + 12, slot( sorted.indexOf( fragment ) ) + 10, 54, 54, { fill: css( fragment.rgb ), rx: 6 } ),
			text( LIST.x + 88, slot( sorted.indexOf( fragment ) ) + 51, `α ${ fragment.alpha }`, { size: 38, mono: true } ),
			text( LIST.x + 240, slot( sorted.indexOf( fragment ) ) + 51, `z ${ fragment.z.toFixed( 2 ) }`, { size: 38, mono: true } ),
			text( LIST.x + LIST.w - 22, slot( sorted.indexOf( fragment ) ) + 52, `${ i + 1 }`, { size: 40, weight: 700, anchor: 'end', fill: C.dim } ),
		], { cls: 'card' } ) ),
		[ 3, 4 ].map( ( i ) => group( null, [
			rect( LIST.x, slot( i ), LIST.w, LIST.h, { stroke: C.warn, sw: 5, rx: 10, dash: '16 12' } ),
			text( LIST.x + LIST.w / 2, slot( i ) + 52, '+ 1 layer', { size: 40, weight: 700, anchor: 'middle', fill: C.warn } ),
		], { cls: 'more' } ) ),
	);

	// what the pixel ends up as, in the two orders
	const result = ( id, y, name, rgb, fill ) => group( id, [
		text( RESULT.x, y - 18, name, { size: 40, weight: 700, fill } ),
		rect( RESULT.x, y, RESULT.w, RESULT.h, { fill: css( rgb ), stroke: fill, sw: 7, rx: 10 } ),
	] );

	d.add( result( 'sorted', LIST.y, 'back to front', right, C.good ), result( 'unsorted', LIST.y + 228, 'as drawn', wrong, C.warn ) );

	// two surfaces that cross, from the side, and the rays of two pixels
	const O = [ 130, 800 ], RED = [[ 400, 570 ], [ 640, 1030 ]], BLUE = [[ 400, 1030 ], [ 640, 570 ]], ENDS = [[ 690, 690 ], [ 690, 910 ]];
	const names = [[ 'red', '#c8281a' ], [ 'blue', '#1f5fd0' ]];

	const fronts = ENDS.map( ( end ) => {

		const t = [ RED, BLUE ].map( ( surface ) => meet( O, end, ...surface ) ), first = t[ 0 ] < t[ 1 ] ? 0 : 1;
		return { end, first, hits: t.map( ( k ) => [ O[ 0 ] + ( end[ 0 ] - O[ 0 ] ) * k, O[ 1 ] + ( end[ 1 ] - O[ 1 ] ) * k ] ) };

	} );

	if ( fronts[ 0 ].first === fronts[ 1 ].first ) throw new Error( 'order-independent-transparency: one order is right for both pixels.' );

	d.add( group( 'cross', [
		line( ...RED[ 0 ], ...RED[ 1 ], { stroke: names[ 0 ][ 1 ], sw: 24, opacity: 0.75 } ),
		line( ...BLUE[ 0 ], ...BLUE[ 1 ], { stroke: names[ 1 ][ 1 ], sw: 24, opacity: 0.75 } ),
		text( AREA.x, 500, 'two objects', { size: 44, weight: 700 } ),
		group( 'rays', [
			fronts.map( ( { end, first, hits } ) => [
				line( ...O, ...end, { stroke: C.ink, sw: 5 } ),
				circle( ...hits[ first ], 15, { fill: names[ first ][ 1 ], stroke: C.ground, sw: 4 } ),
				text( AREA.right, end[ 1 ] + 14, `${ names[ first ][ 0 ] } in front`, { size: 40, weight: 700, anchor: 'end', fill: names[ first ][ 1 ] } ),
			] ),
			rect( O[ 0 ] - 26, O[ 1 ] - 26, 52, 52, { fill: C.ink, rx: 6 } ),
		] ),
		text( AREA.cx, 1150, 'no single order', { id: 'none', size: 56, weight: 700, anchor: 'middle', fill: C.warn } ),
	] ) );

	const fails = d.cue( 'And sorting objects fails' ), per = d.cue( 'Order-independent transparency' ), keeps = d.cue( 'every pixel keeps a list' ), sorts = d.cue( 'sorts its own short list' ), blends = d.cue( 'blends it back to front' );
	const scene = '#pixel, #hit0, #hit1, #hit2, #name, .card, #sorted, #unsorted';

	tl.set( '#cross, #rays, #none, .more', { opacity: 0 }, 0 );
	tl.pulse( '.card', 0.5, { amount: 1.04 } );

	// sorting objects: the two that cross
	tl.to( scene, { opacity: 0, duration: 0.3 }, fails - 0.3 );
	tl.to( '#cross', { opacity: 1, duration: 0.3 }, fails );
	tl.to( '#rays', { opacity: 1, duration: 0.4 }, d.cue( 'two objects pass through' ) + 0.6 );
	tl.to( '#none', { opacity: 1, duration: 0.3 }, d.cue( 'no order is right' ) );

	// the pixel, and the fragments that arrive in the order of drawing
	tl.to( '#cross', { opacity: 0, duration: 0.3 }, per - 0.3 );
	tl.to( '#pixel', { opacity: 1, duration: 0.3 }, per );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'The classic method' ) );

	FRAGMENTS.forEach( ( fragment, i ) => {

		tl.set( `#card${ i }`, { y: ( i - sorted.indexOf( fragment ) ) * LIST.pitch }, per );
		tl.to( `#hit${ i }, #card${ i }`, { opacity: 1, duration: 0.25 }, keeps + i * 0.6 );
		tl.to( `#card${ i }`, { y: 0, duration: 0.7, ease: 'power2.inOut' }, sorts );

	} );

	tl.pulse( '.card', d.cue( 'each with its colour' ), { amount: 1.04 } );

	// blended in the order of the list, and in the order of drawing
	tl.to( '#sorted', { opacity: 1, duration: 0.3 }, blends );
	tl.to( '#unsorted', { opacity: 1, duration: 0.3 }, blends + 1 );
	tl.pulse( '#sorted', d.cue( 'Always correct' ), { amount: 1.06 } );

	// a card more for every layer
	tl.to( '#unsorted', { opacity: 0.25, duration: 0.3 }, d.cue( 'memory that grows' ) );
	tl.to( '.more', { opacity: 1, duration: 0.3, stagger: 0.5 }, d.cue( 'memory that grows' ) );

	// back to the first picture
	tl.to( '.more', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#unsorted', { opacity: 1, duration: 0.3 }, d.end );

}
