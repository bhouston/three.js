// The two numbers of a reflection ray, plotted against each other: two independent numbers fill the square,
// a number and one derived from it fall on lines, and the rest of the square is never visited.

import { C, arrow, circle, group, rect, text } from '../shared/draw.js';
import { hash, oneSource } from '../shared/noise.js';
import { ARC, P, chip, inLobe, lobe, placed, surface } from './_intro.js';

const TILE = 32, SIZE = 560, TOP = 262, BATCHES = 16, GRID = 16;

// The square of a plot with its axes, and the points of a 32 by 32 tile in batches that a timeline shows in turn.
function plot( id, x, title, pair, marked = false ) {

	const batches = Array.from( { length: BATCHES }, () => [] ), visited = new Set();

	for ( let j = 0; j < TILE; j ++ ) for ( let i = 0; i < TILE; i ++ ) {

		const [ u, v ] = pair( i, j );
		batches[ ( i * 7 + j * 3 ) % BATCHES ].push( circle( x + u * SIZE, TOP + ( 1 - v ) * SIZE, 4, { fill: C.sun } ) );
		visited.add( Math.floor( u * GRID ) + GRID * Math.floor( ( 1 - v ) * GRID ) );

	}

	// the cells of a 16 by 16 grid that no point is in
	const holes = [], c = SIZE / GRID;
	for ( let k = 0; k < GRID * GRID; k ++ ) if ( marked && ! visited.has( k ) ) holes.push( rect( x + ( k % GRID ) * c, TOP + Math.floor( k / GRID ) * c, c, c, { fill: C.warn, 'fill-opacity': 0.3 } ) );

	return group( id, [
		text( x, TOP - 24, title, { size: 38, weight: 700 } ),
		rect( x, TOP, SIZE, SIZE, { fill: C.panel, stroke: C.dim, sw: 3 } ),
		group( null, holes, { cls: 'holes' } ),
		batches.map( ( dots ) => group( null, dots, { cls: 'batch' } ) ),
		text( x + SIZE / 2, TOP + SIZE + 44, 'first number', { size: 30, fill: C.dim, anchor: 'middle' } ),
		text( x - 22, TOP + SIZE / 2, 'second number', { size: 30, fill: C.dim, anchor: 'middle', transform: `rotate(-90 ${ x - 22 } ${ TOP + SIZE / 2 })` } ),
		text( x - 12, TOP + SIZE + 34, '0', { size: 28, fill: C.dim, anchor: 'end', mono: true } ),
		text( x + SIZE, TOP + SIZE + 34, '1', { size: 28, fill: C.dim, anchor: 'middle', mono: true } ),
		text( x - 12, TOP + 22, '1', { size: 28, fill: C.dim, anchor: 'end', mono: true } ),
	] );

}

export default function ( d ) {

	const { tl } = d;

	// a ray in the lobe of a reflection, and the two numbers that chose it
	const S = 2.3, a = inLobe( hash( 9, 10 )[ 0 ] ), end = [ P[ 0 ] + ARC * Math.cos( a ), P[ 1 ] - ARC * Math.sin( a ) ], CX = 1180, CW = 520;

	d.add( group( 'ray', [
		placed( null, 60, 250, S, [ lobe(), surface() ].flat().map( ( svg ) => svg.replace( /stroke-width="[\d.]+"/, 'stroke-width="1.8"' ) ) ),
		placed( 'chosen', 60, 250, S, arrow( P[ 0 ], P[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.sun, sw: 2.6, head: 9 } ) ),
		text( 60 + P[ 0 ] * S, 250 + P[ 1 ] * S + 56, 'reflection ray', { size: 32, weight: 700, fill: C.sun, anchor: 'middle' } ),
		chip( CX, 330, CW, 110, 'first number', C.sun, { id: 'first', size: 40 } ),
		chip( CX, 620, CW, 110, 'second number', C.sun, { id: 'second', size: 40 } ),
		group( 'derive', [
			arrow( CX + CW / 2, 456, CX + CW / 2, 604, { stroke: C.warn, sw: 6, head: 22 } ),
			text( CX + CW / 2 + 36, 544, 'derived', { size: 40, weight: 900, fill: C.warn } ),
		] ),
	] ) );

	tl.show( '#ray', 0.2 );
	tl.show( '#chosen, #first, #second', d.cue( 'needs two numbers' ), { y: 16 } );
	tl.show( '#derive', d.cue( 'derive the second' ) );
	tl.pulse( '#first', d.cue( 'compute one' ), { amount: 1.05 } );

	// plot the pairs
	const plots = d.cue( 'Plot the pairs' ), LX = 150, RX = 1190, MX = ( LX + SIZE + RX ) / 2;

	tl.hide( '#ray', plots - 0.35 );

	d.add(
		plot( 'free', LX, 'Two independent numbers', ( i, j ) => hash( i, j ) ),
		plot( 'tied', RX, 'Second derived from the first', ( i, j ) => oneSource( i, j ), true ),
		group( 'fills', [ text( MX, 440, 'fills the square', { size: 38, weight: 900, fill: C.good, anchor: 'middle' } ), arrow( MX + 80, 480, MX - 150, 480, { stroke: C.good, sw: 5, head: 20 } ) ] ),
		group( 'never', [ text( MX, 640, 'never visited', { size: 38, weight: 900, fill: C.warn, anchor: 'middle' } ), arrow( MX - 80, 680, MX + 150, 680, { stroke: C.warn, sw: 5, head: 20 } ) ] ),
	);

	tl.show( '#free, #tied', plots, { y: 16 } );
	tl.show( '#free .batch', d.cue( 'Two independent numbers' ), { stagger: 0.12, duration: 0.25 } );
	tl.show( '#fills', d.cue( 'fill the square' ) );
	tl.show( '#tied .batch', d.cue( 'A number and one derived' ), { stagger: 0.12, duration: 0.25 } );
	tl.show( '.holes', d.cue( 'most of the square' ) );
	tl.show( '#never', d.cue( 'most of the square' ) );

}
