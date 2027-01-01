// A straight shadow edge tested at the centre of each texel of a shadow map: hard steps. Beside it the same edge with
// the test done in a window of 3 by 3 texels and the answers averaged: a ramp. Between the two, why averaging depths
// fails (a side view: the average of a blocker's depth and the ground's is in empty space) and one window in which
// 3 of the 9 texels are in shadow. Every texel, count and grey is computed.

import { C, circle, group, line, rect, text } from '../shared/draw.js';

const N = 8, CELL = 54, SIZE = N * CELL, TOP = 680, LEFT = [ 90, 558 ];
const EDGE = { a: 0.55, c: 5.9 }; // in shadow where a x + y > c, in texels
const LIT = [ 236, 242, 250 ], DARK = [ 6, 16, 32 ];

const shadowed = ( i, j ) => EDGE.a * ( i + 0.5 ) + ( j + 0.5 ) > EDGE.c;

// How many of the nine tests around a texel say shadow.
function count( i, j ) {

	let n = 0;
	for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) if ( shadowed( i + u, j + v ) ) n ++;
	return n;

}

const shade = ( dark ) => `rgb(${ LIT.map( ( v, k ) => Math.round( v + ( DARK[ k ] - v ) * dark ) ).join( ',' ) })`;

// The side view: a light above, a blocker and the ground, and two neighbouring texels of the map.
const SIDE = { y: 640, unit: 62, blocker: 2, ground: 8, rays: [ 390, 690 ] };

export default function ( d ) {

	const { tl } = d;
	const cells = ( left, value, id ) => group( id, [
		rect( left - 6, TOP - 6, SIZE + 12, SIZE + 12, { fill: C.panel, stroke: C.ink, sw: 4, rx: 8 } ),
		...Array.from( { length: N * N }, ( _, k ) => rect( left + ( k % N ) * CELL + 2, TOP + Math.floor( k / N ) * CELL + 2, CELL - 4, CELL - 4, { fill: shade( value( k % N, Math.floor( k / N ) ) ) } ) ),
	] );

	// a window where three of the nine are in shadow, as near the middle of the map as there is one
	let window = null;

	for ( let j = 1; j < N - 1; j ++ ) for ( let i = 1; i < N - 1; i ++ ) {

		if ( count( i, j ) === 3 && ( window === null || Math.hypot( i - 3.5, j - 3.5 ) < Math.hypot( window[ 0 ] - 3.5, window[ 1 ] - 3.5 ) ) ) window = [ i, j ];

	}

	if ( window === null ) throw new Error( 'pcf: no window has three of its nine texels in shadow.' );

	const ramp = new Set( Array.from( { length: N * N }, ( _, k ) => count( k % N, Math.floor( k / N ) ) ) );

	if ( ramp.size < 5 ) throw new Error( 'pcf: the filtered edge is not a ramp.' );

	// the two edges: the first and the last picture
	d.add(
		cells( LEFT[ 0 ], ( i, j ) => shadowed( i, j ) ? 1 : 0, 'hard' ), cells( LEFT[ 1 ], ( i, j ) => count( i, j ) / 9, 'soft' ),
		text( LEFT[ 0 ] + SIZE / 2, TOP - 30, 'one test', { id: 'hardName', size: 44, weight: 700, anchor: 'middle', fill: C.warn } ),
		text( LEFT[ 1 ] + SIZE / 2, TOP - 30, 'filtered', { id: 'softName', size: 44, weight: 700, anchor: 'middle', fill: C.good } ),
	);

	// the two answers, and the edge that the texels follow
	d.add(
		group( 'legend', [
			rect( 620, 760, 100, 100, { fill: shade( 0 ), stroke: C.ink, sw: 4 } ), text( 750, 826, 'lit', { size: 48, weight: 700 } ),
			rect( 620, 920, 100, 100, { fill: shade( 1 ), stroke: C.ink, sw: 4 } ), text( 750, 986, 'shadow', { size: 48, weight: 700 } ),
		] ),
		line( LEFT[ 0 ], TOP + EDGE.c * CELL, LEFT[ 0 ] + SIZE, TOP + ( EDGE.c - EDGE.a * N ) * CELL, { id: 'edge', stroke: C.sun, sw: 8, draw: true } ),
	);

	// averaging depths
	const { y, unit, rays } = SIDE, depths = [ SIDE.blocker, SIDE.ground ], hits = depths.map( ( depth ) => y + depth * unit );
	const mean = ( depths[ 0 ] + depths[ 1 ] ) / 2, mid = [ ( rays[ 0 ] + rays[ 1 ] ) / 2, y + mean * unit ];

	if ( depths.some( ( depth ) => Math.abs( depth - mean ) < 1 ) ) throw new Error( 'pcf: the average depth is at a surface.' );

	d.add(
		group( 'side', [
			line( 90, hits[ 1 ], 990, hits[ 1 ], { stroke: C.ink, sw: 8 } ),
			rect( 200, hits[ 0 ], 340, 28, { fill: C.panel, stroke: C.ink, sw: 5 } ),
			text( 540, y - 40, 'light', { size: 40, weight: 700, anchor: 'middle', fill: C.sun } ),
			line( 250, y - 20, 830, y - 20, { stroke: C.sun, sw: 10 } ),
			...rays.map( ( x, k ) => [
				line( x, y - 20, x, hits[ k ], { stroke: C.sun, sw: 5 } ),
				circle( x, hits[ k ], 13, { fill: C.sun } ),
			] ),
			text( 110, hits[ 0 ] - 24, `depth ${ depths[ 0 ] }`, { size: 44, weight: 700, fill: C.sun } ),
			text( rays[ 1 ] + 30, hits[ 1 ] - 28, `depth ${ depths[ 1 ] }`, { size: 44, weight: 700, fill: C.sun } ),
		] ),
		group( 'mean', [
			...rays.map( ( x, k ) => line( x, hits[ k ], ...mid, { stroke: C.warn, sw: 5, dash: '12 10' } ) ),
			circle( ...mid, 16, { fill: C.warn } ),
			text( mid[ 0 ] - 50, mid[ 1 ] + 16, `average ${ mean }`, { size: 44, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
		text( mid[ 0 ] - 50, mid[ 1 ] + 72, 'nothing here', { id: 'none', size: 44, weight: 700, anchor: 'end', fill: C.warn } ),
	);

	// one window: nine answers
	const [ wi, wj ] = window, answers = [];

	for ( let v = - 1; v <= 1; v ++ ) for ( let u = - 1; u <= 1; u ++ ) answers.push( circle( LEFT[ 0 ] + ( wi + u + 0.5 ) * CELL, TOP + ( wj + v + 0.5 ) * CELL, 11, { fill: shadowed( wi + u, wj + v ) ? C.warn : C.good, stroke: C.ground, sw: 4, cls: 'answer' } ) );

	d.add(
		rect( LEFT[ 0 ] + ( wi - 1 ) * CELL, TOP + ( wj - 1 ) * CELL, 3 * CELL, 3 * CELL, { id: 'window', stroke: C.sun, sw: 8 } ),
		answers,
		group( 'result', [
			text( LEFT[ 1 ] + SIZE / 2, 800, [[ '3', C.warn ], ' of 9' ], { size: 84, weight: 700, anchor: 'middle' } ),
			rect( LEFT[ 1 ] + SIZE / 2 - 100, 850, 200, 200, { fill: shade( count( wi, wj ) / 9 ), stroke: C.ink, sw: 5 } ),
		] ),
	);

	const on = ( selector, at ) => tl.to( selector, { opacity: 1, duration: 0.3 }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );
	const two = d.cue( 'Each test has two answers' ), cannot = d.cue( 'You cannot fix it' ), instead = d.cue( 'Instead, do the comparison' ), smooth = d.cue( 'The edge becomes' );

	tl.set( '#legend, #side, #mean, #none, #window, .answer, #result', { opacity: 0 }, 0 );

	// the two answers
	off( '#soft, #softName', two - 0.3 );
	on( '#legend', two );
	tl.draw( '#edge', d.cue( 'So the edge follows' ), { duration: 0.8 } );

	// the depth that belongs to nothing
	off( '#hard, #hardName, #legend, #edge', cannot - 0.3 );
	on( '#side', cannot );
	on( '#mean', d.cue( 'averaging depths' ) );
	on( '#none', d.cue( 'a depth that belongs' ) );

	// nine tests
	off( '#side, #mean, #none', instead - 0.3 );
	on( '#hard, #hardName', instead );
	on( '#window', instead + 0.3 );
	tl.to( '.answer', { opacity: 1, duration: 0.2, stagger: 0.1 }, d.cue( 'at neighbouring texels' ) );
	on( '#result', d.cue( 'Three of nine' ) );

	// the whole edge
	off( '#result', smooth - 0.3 );
	on( '#soft, #softName', smooth );
	off( '#window, .answer', d.end - 0.2 );

}
