// TAAU in fifteen seconds: a jittered sample per input pixel, landing in a different output pixel each frame,
// until the history at full resolution is filled.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';

// Where in its input pixel the sample of each frame is, 0 to 1. The first four land in the four output pixels.
const JITTER = [ [ 0.28, 0.22 ], [ 0.78, 0.72 ], [ 0.72, 0.3 ], [ 0.24, 0.76 ], [ 0.38, 0.36 ], [ 0.64, 0.62 ] ];

const SIZE = 600, N = 4, CELL = SIZE / N, HALF = CELL / 2, TOP = 260, IN = 120, OUT = 1200;

const lines = ( x, n, opts ) => Array.from( { length: n + 1 }, ( _, i ) => [
	line( x + i * SIZE / n, TOP, x + i * SIZE / n, TOP + SIZE, opts ),
	line( x, TOP + i * SIZE / n, x + SIZE, TOP + i * SIZE / n, opts ),
] );

const each = ( draw ) => Array.from( { length: N * N }, ( _, k ) => draw( k % N, Math.floor( k / N ) ) );

export default function ( d ) {

	const { tl } = d, [ jx, jy ] = JITTER[ 0 ];

	// the input: 4 by 4 pixels, one sample in each
	d.add( group( 'input', [
		rect( IN, TOP, SIZE, SIZE, { fill: C.panel } ),
		group( 'fine', lines( IN, N * 2, { stroke: C.edge, sw: 2, dash: '6 8' } ) ),
		lines( IN, N, { stroke: C.dim, sw: 3 } ),
		group( 'dots', each( ( i, j ) => circle( IN + ( i + 0.5 ) * CELL, TOP + ( j + 0.5 ) * CELL, 14, { fill: C.sun } ) ) ),
	] ) );

	d.add( text( IN, TOP - 28, [ 'Input: ', [ 'half resolution', C.sun ] ], { id: 'inputLabel', size: 34, weight: 700 } ) );

	tl.show( '#dots', d.cue( 'renders the scene' ), { scale: 0.4 } );
	tl.show( '#inputLabel', d.cue( 'half resolution' ) );
	tl.to( '#dots', { x: ( jx - 0.5 ) * CELL, y: ( jy - 0.5 ) * CELL, duration: 0.5, ease: 'power2.inOut' }, d.cue( 'shifted' ) );

	// one sample, four pixels of the output
	d.add( group( 'ratio', [
		text( 960, 480, '1 sample', { size: 40, weight: 900, anchor: 'middle', fill: C.sun } ),
		text( 960, 528, 'per 4 pixels', { size: 40, weight: 900, anchor: 'middle' } ),
	] ) );

	d.add( rect( IN, TOP, CELL, CELL, { id: 'one', stroke: C.sun, sw: 5 } ) );

	const four = d.cue( 'one new sample' );

	tl.show( '#fine', four );
	tl.show( '#one', four );
	tl.show( '#ratio', four + 0.3 );

	// the history: 8 by 8 pixels, lit as samples land in them
	const blend = d.cue( 'It blends' );

	d.add( group( 'history', [
		rect( OUT, TOP, SIZE, SIZE, { fill: C.panel } ),
		[ 0, 1, 2, 3 ].map( ( q ) => group( `q${ q }`, each( ( i, j ) => rect( OUT + i * CELL + ( q % 2 ) * HALF + 4, TOP + j * CELL + ( q >> 1 ) * HALF + 4, HALF - 8, HALF - 8, { fill: C.bounce, 'fill-opacity': 0.5, rx: 6 } ) ) ) ),
		lines( OUT, N * 2, { stroke: C.edge, sw: 2 } ),
		JITTER.map( ( [ x, y ], f ) => group( `land${ f }`, each( ( i, j ) => circle( OUT + ( i + x ) * CELL, TOP + ( j + y ) * CELL, 9, { fill: C.sun } ) ) ) ),
	] ) );

	d.add( arrow( 760, 590, 1160, 590, { id: 'into', stroke: C.dim, sw: 4, head: 20 } ) );
	d.add( text( 960, 650, [ 'Frame ', [ '1', C.sun ] ], { id: 'frame0', cls: 'frame', size: 34, weight: 700, anchor: 'middle', mono: true } ) );
	d.add( text( OUT, TOP - 28, [ 'History: ', [ 'full resolution', C.bounce ] ], { id: 'historyLabel', size: 34, weight: 700 } ) );

	tl.show( '#history', blend );
	tl.show( '#into', blend );
	tl.show( '#historyLabel', d.cue( 'a history' ) );

	// frame after frame: the first as it is said, the rest from "over many frames"
	const many = d.cue( 'over many frames' ), step = Math.min( 0.55, ( d.duration - many - 0.8 ) / ( JITTER.length - 1 ) );

	JITTER.forEach( ( [ x, y ], f ) => {

		const at = f === 0 ? blend + 0.4 : many + ( f - 1 ) * step, q = ( x >= 0.5 ? 1 : 0 ) + ( y >= 0.5 ? 2 : 0 );

		if ( f > 0 ) {

			d.add( text( 960, 650, [ 'Frame ', [ String( f + 1 ), C.sun ] ], { id: `frame${ f }`, cls: 'frame', size: 34, weight: 700, anchor: 'middle', mono: true } ) );
			tl.to( '#dots', { x: ( x - 0.5 ) * CELL, y: ( y - 0.5 ) * CELL, duration: 0.25, ease: 'power2.inOut' }, at - 0.25 );
			tl.hide( `#frame${ f - 1 }`, at - 0.1, { duration: 0.1 } );

		}

		tl.show( `#frame${ f }`, at, { duration: 0.1 } );
		tl.show( `#land${ f }`, at, { duration: 0.25, scale: 2 } );
		if ( f < 4 ) tl.show( `#q${ q }`, at + 0.1, { duration: 0.3 } );

	} );

	tl.pulse( '#historyLabel', d.cue( 'fill in every pixel' ), { amount: 1.06 } );

}
