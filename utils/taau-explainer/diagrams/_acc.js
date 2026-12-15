// One pixel on a thin line with the camera still, frame by frame: the jittered sample hits the line or misses it,
// and the history is the blend of those samples. Shared by acc-1 (the fixed weight) and acc-2 (the accumulated weight),
// so both plots are the same pixel, drawn the same way. The series are computed, not drawn by hand.

import { C, circle, group, line, text } from '../shared/draw.js';

export const N = 120; // frames
export const TRUE = 0.4; // the part of the pixel that the line covers
export const ALPHA = 0.1; // the fixed weight
export const CAP = 128, CAP_MOVING = 10; // of the accumulated weight

// mulberry32: the same samples on every render
function random( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const next = random( 630 );

export const samples = Array.from( { length: N + 1 }, () => next() < TRUE ? 1 : 0 );

// history = mix( history, current, α )
export const fixed = [];
// history = mix( history, current, weight / ( accumulated + weight ) ), with a weight of 1 per frame
export const running = [];

for ( let i = 0, a = samples[ 0 ], b = samples[ 0 ], accumulated = 0; i <= N; i ++ ) {

	a += ( samples[ i ] - a ) * ( i === 0 ? 1 : ALPHA );
	b += ( samples[ i ] - b ) / ( accumulated + 1 );
	accumulated = Math.min( accumulated + 1, CAP );

	fixed.push( a );
	running.push( b );

}

const X0 = 170, X1 = 1600, Y0 = 770, Y1 = 390;

export const fx = ( frame ) => X0 + ( X1 - X0 ) * frame / N;
export const fy = ( value ) => Y0 + ( Y1 - Y0 ) * value;

// A series as one stroke per frame, each a `.<cls>`, so that a timeline draws it frame by frame: see `reveal`.
export const curve = ( values, cls, opts ) => values.slice( 1 ).map( ( value, i ) => line( fx( i ), fy( values[ i ] ), fx( i + 1 ), fy( value ), { sw: 5, cls, ...opts } ) );

// Draws a curve from `at` over `duration` seconds, at a steady number of frames a second.
export const reveal = ( tl, cls, at, duration ) => tl.show( `.${ cls }`, at, { duration: 0.05, stagger: duration / N } );

// A frame count on the plot with what it says: a dashed line at `frame` and a label beside it.
export function marker( id, frame, label, fill, anchor = 'start' ) {

	return group( id, [
		line( fx( frame ), Y1 + 26, fx( frame ), Y0 + 12, { stroke: fill, sw: 2.5, dash: '8 8' } ),
		text( fx( frame ) + ( anchor === 'end' ? - 16 : 16 ), 740, label, { size: 28, weight: 700, fill, anchor } ),
	] );

}

// The axes, the true value and the samples (each a `.s`), with a legend of `curves`: [ label, fill ] pairs.
export function plot( curves ) {

	let x = X1;

	const legend = curves.toReversed().map( ( [ label, fill ] ) => {

		const item = [ line( x - label.length * 13.8 - 62, 852, x - label.length * 13.8 - 14, 852, { stroke: fill, sw: 5 } ), text( x, 861, label, { size: 26, fill: C.dim, anchor: 'end' } ) ];
		x -= label.length * 13.8 + 100;
		return item;

	} );

	return [
		line( X0, Y1 - 30, X0, Y0 + 12, { stroke: C.edge } ),
		line( X0, Y0 + 12, X1, Y0 + 12, { stroke: C.edge } ),
		text( X0 - 18, Y1 + 9, 'hit', { size: 26, fill: C.dim, anchor: 'end' } ),
		text( X0 - 18, Y0 + 9, 'miss', { size: 26, fill: C.dim, anchor: 'end' } ),
		[ 0, 50, 100 ].map( ( frame ) => text( fx( frame ), Y0 + 44, frame, { size: 24, fill: C.dim, anchor: 'middle', mono: true } ) ),
		text( X0, 861, 'frames since the camera stopped', { size: 26, fill: C.dim } ),
		legend,
		line( X0, fy( TRUE ), X1, fy( TRUE ), { stroke: C.ink, sw: 2.5, dash: '4 10', opacity: 0.7 } ),
		text( X1 + 20, fy( TRUE ) + 9, 'true value', { size: 26 } ),
		samples.map( ( value, i ) => circle( fx( i ), fy( value ), 5.5, { fill: C.sun, cls: 's' } ) ),
	];

}
