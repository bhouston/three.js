// One independent source per dimension: four numbers, four sources. And why the rule is easy to break: each number
// of the incorrect setup covers its whole range on its own, and only the pair shows the lines.

import { C, arrow, circle, group, line, rect, text } from '../shared/draw.js';
import { hash, oneSource } from '../shared/noise.js';
import { chip, gray, image } from './_intro.js';

const TILE = 32;

// One number of the incorrect setup on its own: a tick at its value for every pixel of the tile.
function alone( id, x, y, w, h, channel, label ) {

	const ticks = [];

	for ( let j = 0; j < TILE; j ++ ) for ( let i = 0; i < TILE; i ++ ) { const u = x + oneSource( i, j )[ channel ] * w; ticks.push( line( u, y + 6, u, y + h - 6, { stroke: C.sun, sw: 1.5, opacity: 0.45, 'stroke-linecap': 'butt' } ) ); }

	return group( id, [
		text( x, y - 22, label, { size: 36, weight: 700 } ),
		rect( x, y, w, h, { fill: C.panel, stroke: C.dim, sw: 3 } ),
		ticks,
		text( x, y + h + 36, '0', { size: 28, fill: C.dim, mono: true } ),
		text( x + w, y + h + 36, '1', { size: 28, fill: C.dim, mono: true, anchor: 'end' } ),
	] );

}

export default function ( d ) {

	const { tl } = d;

	d.add( text( 96, 232, [ 'One ', [ 'independent source', C.sun ], ' per dimension' ], { id: 'rule', size: 52, weight: 900 } ) );
	tl.show( '#rule', 0.2, { y: 16 } );

	// four numbers, each from white noise of its own
	const CELL = 38, COLS = 10, ROWS = 5, W = COLS * CELL, col = ( k ) => 96 + k * ( W + 69 );

	[ 0, 1, 2, 3 ].forEach( ( k ) => d.add( group( `source${ k }`, [
		image( col( k ), 300, CELL, COLS, ROWS, ( i, j ) => gray( hash( i, j, 11 )[ k ] ) ),
		rect( col( k ), 300, W, ROWS * CELL, { stroke: C.sun, sw: 3 } ),
		group( null, [
			arrow( col( k ) + W / 2, 300 + ROWS * CELL + 18, col( k ) + W / 2, 590, { stroke: C.dim, sw: 5, head: 20 } ),
			chip( col( k ), 606, W, 100, `number ${ k + 1 }`, C.sun, { size: 40 } ),
		], { cls: 'number' } ),
	], { cls: 'source' } ) ) );

	d.add( text( 960, 820, 'four numbers, four sources', { id: 'four', size: 44, weight: 900, anchor: 'middle' } ) );

	tl.show( '.source', 0.5, { y: 20, stagger: 0.2 } );
	tl.show( '.number', d.cue( 'needs four numbers' ), { stagger: 0.25 } );
	tl.show( '#four', d.cue( 'nothing to do with' ) );

	// the incorrect setup: each number alone, and the two together
	const easy = d.cue( 'an easy rule to break' ), SIZE = 480, PX = 1344, PY = 290, dots = [];

	tl.hide( '#rule, .source, #four', easy - 0.35 );

	for ( let j = 0; j < TILE; j ++ ) for ( let i = 0; i < TILE; i ++ ) { const [ u, v ] = oneSource( i, j ); dots.push( circle( PX + u * SIZE, PY + ( 1 - v ) * SIZE, 4, { fill: C.sun } ) ); }

	d.add(
		text( 96, 232, [ 'One source, ', [ 'two numbers', C.warn ] ], { id: 'broken', size: 52, weight: 900 } ),
		alone( 'h0', 96, 340, 1100, 110, 0, 'first number, alone' ),
		alone( 'h1', 96, 580, 1100, 110, 1, 'second number, alone' ),
		text( 96, 810, 'each covers the whole range', { id: 'fine', size: 40, weight: 900, fill: C.good } ),
		group( 'pair', [
			rect( PX, PY, SIZE, SIZE, { fill: C.panel, stroke: C.dim, sw: 3 } ),
			dots,
			text( PX + SIZE / 2, PY + SIZE + 44, 'the pair', { size: 34, weight: 700, anchor: 'middle' } ),
			text( PX + SIZE / 2, PY + SIZE + 90, 'two lines', { size: 32, weight: 700, fill: C.warn, anchor: 'middle' } ),
		] ),
	);

	tl.show( '#broken, #pair', easy, { y: 16 } );
	tl.show( '#h0, #h1', d.cue( 'each number on its own' ), { y: 16, stagger: 0.3 } );
	tl.show( '#fine', d.cue( 'covers the whole range' ) );

}
