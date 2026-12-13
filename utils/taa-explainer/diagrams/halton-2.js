// How a Halton sequence is made: one axis is cut in halves, the other in thirds, and a point takes one value of each.

import { C, circle, group, line, rect, text } from '../shared/draw.js';
import { haltonPoints } from '../shared/taa2d.js';
import { head } from './_alias.js';

const COUNT = 8;

export default function ( d ) {

	const { tl } = d, points = haltonPoints( COUNT );

	d.add( head( 'head', 'The Halton sequence' ) );

	// a numbered point, as in halton-3
	const point = ( x, y, k, id ) => group( id, [
		circle( x, y, 19, { fill: C.sun } ),
		text( x, y + 8, k + 1, { size: 22, weight: 700, mono: true, anchor: 'middle', fill: C.ground } ),
	], { cls: 'point' } );

	// an axis from 0 to 1 with the points of one dimension on it, in the order they arrive
	const left = 96, width = 860;

	const axis = ( id, y, label, dimension, parts ) => group( id, [
		text( left, y - 70, label, { size: 30, fill: C.dim, cls: 'label' } ),
		line( left, y, left + width, y, { stroke: C.dim, sw: 3 } ),
		[ 0, 1 ].map( ( end ) => line( left + end * width, y - 16, left + end * width, y + 16, { stroke: C.dim, sw: 3 } ) ),
		Array.from( { length: parts - 1 }, ( _, i ) => line( left + ( i + 1 ) / parts * width, y - 9, left + ( i + 1 ) / parts * width, y + 9, { stroke: C.faint, sw: 2 } ) ),
		points.map( ( p, k ) => point( left + p[ dimension ] * width, y, k, `${ id }-p${ k }` ) ),
	] );

	d.add( axis( 'halves', 430, 'one axis, cut in halves', 0, 8 ), axis( 'thirds', 700, 'the other axis, cut in thirds', 1, 9 ) );

	// the pixel: point k is at its value on each axis
	const size = 520, px = 1200, py = 290;

	d.add( group( 'pixel', [
		rect( px, py, size, size, { fill: C.panel, stroke: C.dim, sw: 3 } ),
		points.map( ( [ x, y ], k ) => point( px + x * size, py + y * size, k, `px-p${ k }` ) ),
		text( px + size / 2, py + size + 56, 'a pixel', { size: 30, fill: C.dim, anchor: 'middle' } ),
	] ) );

	// the timeline: the points of the first axis arrive as they are counted, a level at a time

	tl.show( '#head', d.cue( 'Halton sequence' ), { x: - 24 } );
	tl.show( '#halves', d.cue( 'Take one axis' ) );

	const levels = [[ 0, 1, 'The first point' ], [ 1, 3, 'The next two' ], [ 3, 7, 'the next four' ], [ 7, COUNT, 'and so on' ]];

	for ( const [ from, to, phrase ] of levels ) for ( let k = from; k < to; k ++ ) tl.show( `#halves-p${ k }`, d.cue( phrase ) + ( k - from ) * 0.25, { duration: 0.25, scale: 0.2 } );

	tl.pulse( '#halves .point', d.cue( 'biggest gap' ), { amount: 1.25 } );

	const other = d.cue( 'The other axis' ), together = d.cue( 'so the two' );

	tl.show( '#thirds', other );
	for ( let k = 0; k < COUNT; k ++ ) tl.show( `#thirds-p${ k }`, other + 0.4 + k * ( together - other - 0.8 ) / COUNT, { duration: 0.25, scale: 0.2 } );

	tl.show( '#pixel', together );
	for ( let k = 0; k < COUNT; k ++ ) tl.show( `#px-p${ k }`, together + 0.3 + k * 0.2, { duration: 0.25, scale: 0.2 } );

}
