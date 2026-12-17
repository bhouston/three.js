// The range 0 to 1 bent into a circle, and a fixed step around it each frame: a fraction repeats,
// an irrational step never does, and one close to a fraction nearly does.

import { C, circle, group, line, text } from '../shared/draw.js';
import { additive } from '../shared/noise.js';
import { hop, on, range, ring } from './_gold.js';

const BIG = { cx: 620, cy: 540, r: 270 }, COL = 1060;

// The three steps, in turns of the circle: a quarter, the square root of two, and pi, which is close to 22 / 7.
const DIALS = [
	{ id: 'a', cx: 384, step: 1 / 4, n: 4, symbol: '1/4', head: 'a fraction', verdict: 'repeats', fill: C.warn },
	{ id: 'b', cx: 960, step: Math.SQRT2, n: 30, symbol: '√2', head: 'irrational', verdict: 'never repeats', fill: C.good },
	{ id: 'c', cx: 1536, step: Math.PI, n: 30, symbol: 'π', note: '≈ 22/7', head: 'near a fraction', verdict: 'nearly repeats', fill: C.warn },
];

const CY = 520, R = 205;

export default function ( d ) {

	const { tl } = d, bend = d.cue( 'Bend the range' ), irrational = d.cue( 'An irrational step' );

	// the range, as a line
	d.add( group( 'range', [
		line( 420, 540, 1500, 540, { stroke: C.ink, sw: 6 } ),
		line( 420, 515, 420, 565, { stroke: C.ink, sw: 6 } ),
		line( 1500, 515, 1500, 565, { stroke: C.ink, sw: 6 } ),
		text( 420, 630, '0', { size: 52, weight: 900, mono: true, anchor: 'middle' } ),
		text( 1500, 630, '1', { size: 52, weight: 900, mono: true, anchor: 'middle' } ),
		text( 960, 470, 'never repeats, covers evenly?', { size: 40, anchor: 'middle', fill: C.dim } ),
	] ) );

	tl.show( '#range', 0.3 );
	tl.hide( '#range', bend );

	// the range, as a circle, and a quarter step around it
	const { cx, cy, r } = BIG;

	d.add( group( 'big', [
		group( 'bent', [
			ring( cx, cy, r, { stroke: C.ink, sw: 6 } ),
			line( cx, cy - r - 22, cx, cy - r + 22, { stroke: C.ink, sw: 6 } ),
		] ),
		range( 4, ( k ) => hop( cx, cy, r - 46, k / 4 + 0.025, ( k + 1 ) / 4 - 0.025, { id: `hop${ k }` } ) ),
		range( 4, ( k ) => group( `p${ k }`, [
			circle( ...on( cx, cy, r, k / 4 ), 20, { fill: C.sun, stroke: C.ground, sw: 5 } ),
			k > 0 ? text( ...on( cx, cy + 14, r + 58, k / 4 ), String( k ), { size: 40, weight: 700, mono: true, anchor: 'middle', fill: C.sun } ) : '',
		] ) ),
		text( cx - 34, cy - r - 44, '0', { id: 'zero', size: 40, weight: 700, mono: true, anchor: 'end', fill: C.sun } ),
		text( cx + 34, cy - r - 44, '4', { id: 'four', size: 40, weight: 700, mono: true, fill: C.warn } ),
		circle( cx, cy - r, 34, { id: 'back', fill: 'none', stroke: C.warn, sw: 6 } ),
		text( COL, 400, 'one step per frame', { id: 'fixed', size: 52, weight: 900 } ),
		text( COL, 490, [ 'step = ', [ 'a quarter', C.sun ]], { id: 'quarter', size: 44, weight: 700 } ),
		text( COL, 580, 'back after 4 frames', { id: 'after', size: 44, weight: 700, fill: C.warn } ),
		text( COL, 670, 'the table', { id: 'table', size: 44, weight: 700, fill: C.dim } ),
	] ) );

	const fixed = d.cue( 'take a fixed step' ), quarter = d.cue( 'like a quarter' ), returns = d.cue( 'back where it started' );
	const pace = ( returns - quarter ) / 3;

	tl.show( '#bent', bend, { scale: 0.6, duration: 0.7 } );
	tl.show( '#p0, #zero', bend + 0.6 );
	tl.show( '#fixed', fixed, { y: 16 } );
	tl.show( '#hop0', fixed + 0.2 );
	tl.show( '#p1', fixed + 0.5, { scale: 2 } );
	tl.show( '#quarter', quarter, { y: 16 } );

	for ( let k = 1; k < 3; k ++ ) {

		tl.show( `#hop${ k }`, quarter + k * pace - 0.3 );
		tl.show( `#p${ k + 1 }`, quarter + k * pace, { scale: 2 } );

	}

	tl.show( '#hop3', returns - 0.3 );
	tl.show( '#back, #four', returns, { scale: 2 } );
	tl.show( '#after', returns, { y: 16 } );
	tl.show( '#table', d.cue( 'That was the table' ), { y: 16 } );
	tl.hide( '#big', irrational - 0.3 );

	// the three steps, side by side
	for ( const { id, cx, step, n, symbol, note, head, verdict, fill } of DIALS ) {

		d.add( group( `dial-${ id }`, [
			text( cx, 245, head, { size: 40, weight: 700, anchor: 'middle' } ),
			ring( cx, CY, R ),
			text( cx, CY + ( note ? 4 : 26 ), symbol, { size: 76, weight: 900, mono: true, anchor: 'middle', fill: C.dim } ),
			note ? text( cx, CY + 60, note, { size: 34, mono: true, anchor: 'middle', fill: C.dim } ) : '',
			range( n, ( k ) => circle( ...on( cx, CY, R, additive( k, [ step ] )[ 0 ] ), 11, { fill, stroke: C.ground, sw: 3, cls: `pt-${ id }` } ) ),
		] ) );

		d.add( text( cx, 835, verdict, { id: `verdict-${ id }`, size: 48, weight: 900, anchor: 'middle', fill } ) );

	}

	const close = d.cue( 'sit very close' );

	tl.show( '#dial-a, #verdict-a', irrational );
	tl.show( '#dial-b', irrational + 0.2 );
	tl.show( '.pt-b', irrational + 0.5, { stagger: ( close - irrational - 1.2 ) / 30, duration: 0.2, scale: 2 } );
	tl.show( '#verdict-b', d.cue( 'never comes back' ), { y: 16 } );
	tl.show( '#dial-c', close );
	tl.show( '.pt-c', close + 0.4, { stagger: ( d.duration - close - 1.8 ) / 30, duration: 0.2, scale: 2 } );
	tl.show( '#verdict-c', d.cue( 'those nearly repeat' ), { y: 16 } );

}
