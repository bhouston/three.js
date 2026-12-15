// What it costs: a waterfall of the GPU time of TAAU, to scale, one change per row.

import { C, SAFE, group, line, rect, text } from '../shared/draw.js';

// Milliseconds per frame, 1920 by 1080 output, half resolution render, Apple M3.
const BASE = 1.64, TOTAL = '≈ 1.8 ms';
const STEPS = [
	{ pr: '#35986', name: 'coverage weight', ms: 0.01, cue: 'Coverage weighting' },
	{ pr: '#35987', name: 'mip bias', ms: 0.04, cue: 'The mip bias' },
	{ pr: '#35989', name: 'accumulation', ms: 0.28, cue: 'Per-pixel accumulation' },
	{ pr: '', name: 'history swap', ms: - 0.17, cue: 'A cleanup' },
];

const X0 = 760, SCALE = ( SAFE.right - 24 - X0 ) / 2, ROW = 100, TOP = 250, BAR = 60;
const X = ( ms ) => X0 + ms * SCALE, rowY = ( i ) => TOP + i * ROW;
const signed = ( ms ) => ( ms < 0 ? '−' : '+' ) + Math.abs( ms ).toFixed( 2 );

export default function ( d ) {

	const { tl } = d, bottom = rowY( STEPS.length + 1 ) + BAR;

	d.add( text( SAFE.x, bottom + 62, '1920 × 1080 output, half resolution render, Apple M3', { id: 'note', size: 26, fill: C.dim } ) );
	tl.show( '#note', d.cue( 'at 1080p' ) );

	// the axis, in milliseconds
	d.add( [ 0, 0.5, 1, 1.5, 2 ].map( ( ms ) => [
		line( X( ms ), TOP - 16, X( ms ), bottom + 10, { stroke: C.edge, sw: 2 } ),
		text( X( ms ), TOP - 30, ms === 0 ? '0' : `${ ms } ms`, { size: 24, fill: C.dim, anchor: 'middle', mono: true } ),
	] ) );

	const label = ( y, pr, name, value, fill ) => [
		text( SAFE.x, y + 41, pr, { size: 28, mono: true, fill: C.dim } ),
		text( SAFE.x + ( pr === '' ? 0 : 124 ), y + 41, name, { size: 30, weight: 700 } ),
		text( X0 - 36, y + 41, value, { size: 32, weight: 900, mono: true, anchor: 'end', fill } ),
	];

	d.add( group( 'base', [
		label( rowY( 0 ), '', 'three.js dev', BASE.toFixed( 2 ) + ' ms', C.ink ),
		rect( X( 0 ), rowY( 0 ), X( BASE ) - X( 0 ), BAR, { fill: C.dim, rx: 6 } ),
	] ) );

	tl.pulse( '#base', d.cue( 'one point six four' ), { amount: 1.03 } );

	let sum = BASE;

	STEPS.forEach( ( { pr, name, ms, cue }, i ) => {

		const y = rowY( i + 1 ), from = sum, fill = ms < 0 ? C.good : C.sun;

		sum += ms;

		const left = X( Math.min( from, sum ) ), w = Math.abs( X( sum ) - X( from ) );

		d.add( group( `step${ i }`, [
			label( y, pr, name, signed( ms ), fill ),
			// what came before it, faint, so the row reads as a running total
			rect( X( 0 ), y, left - X( 0 ), BAR, { fill: C.dim, 'fill-opacity': 0.16, rx: 6 } ),
			rect( left, y, w, BAR, { fill, rx: Math.min( 6, w / 2 ) } ),
			line( X( from ), y - ROW + BAR, X( from ), y, { stroke: C.dim, sw: 2, dash: '4 6' } ),
		] ) );

		tl.show( `#step${ i }`, d.cue( cue ), { y: 14 } );

	} );

	const y = rowY( STEPS.length + 1 );

	d.add( group( 'sum', [
		text( SAFE.x, y + 41, 'TAAU, after', { size: 30, weight: 700 } ),
		rect( X( 0 ), y, X( sum ) - X( 0 ), BAR, { fill: C.ink, rx: 6 } ),
		line( X( sum ), y - ROW + BAR, X( sum ), y, { stroke: C.dim, sw: 2, dash: '4 6' } ),
		text( X0 - 36, y + 46, TOTAL, { id: 'total', size: 44, weight: 900, mono: true, anchor: 'end', fill: C.ink } ),
	] ) );

	tl.show( '#sum', d.cue( 'about one point eight' ), { y: 14 } );

}
