// What the diagrams of the golden ratio, the fixed point trick, the proper setup and the ending share:
// the range 0 to 1 as a circle, as a line and as a unit square, with points computed by shared/noise.js.

import { C, circle, group, line, path, polygon, rect } from '../shared/draw.js';
import { kronecker, rSteps } from '../shared/noise.js';

const TAU = Math.PI * 2, f = ( v ) => + v.toFixed( 2 );

export const fract = ( v ) => v - Math.floor( v );
export const range = ( n, fn ) => Array.from( { length: n }, ( _, i ) => fn( i ) );

// The Kronecker sequence of the golden ratio, in fixed point.
export const GOLD = rSteps( 1 )[ 0 ];
export const golden = ( i ) => kronecker( i, GOLD );

// Where `t` of the range 0 to 1 is on a circle: 0 at the top, clockwise.
export const on = ( cx, cy, r, t ) => [ cx + r * Math.sin( t * TAU ), cy - r * Math.cos( t * TAU ) ];

export const ring = ( cx, cy, r, opts = {} ) => circle( cx, cy, r, { fill: 'none', stroke: C.faint, sw: 4, ...opts } );

// The arc from t0 clockwise to t1.
export function arc( cx, cy, r, t0, t1, opts = {} ) {

	const [ x0, y0 ] = on( cx, cy, r, t0 ), [ x1, y1 ] = on( cx, cy, r, t1 );

	return path( `M ${ f( x0 ) } ${ f( y0 ) } A ${ r } ${ r } 0 ${ fract( t1 - t0 ) > 0.5 ? 1 : 0 } 1 ${ f( x1 ) } ${ f( y1 ) }`, { 'stroke-linecap': 'butt', ...opts } );

}

// A step around the circle: an arc with an arrow head.
export function hop( cx, cy, r, t0, t1, { id, cls, stroke = C.sun, sw = 5, head = 18 } = {} ) {

	const [ x, y ] = on( cx, cy, r, t1 ), a = t1 * TAU - 0.06, tx = Math.cos( a ), ty = Math.sin( a );
	const bx = x - tx * head, by = y - ty * head;

	return group( id, [
		arc( cx, cy, r, t0, t1 - head / ( TAU * r ) * 0.8, { stroke, sw } ),
		polygon( [[ x, y ], [ bx - ty * head * 0.5, by + tx * head * 0.5 ], [ bx + ty * head * 0.5, by - tx * head * 0.5 ]], { fill: stroke } ),
	], { cls } );

}

// The unit square, and points in it: v goes up.
export const square = ( x, y, size, opts = {} ) => rect( x, y, size, size, { fill: C.panel, stroke: C.faint, sw: 2, ...opts } );
export const at = ( x, y, size, [ u, v ] ) => [ x + u * size, y + ( 1 - v ) * size ];
export const dots = ( x, y, size, points, { r = 6, ...opts } = {} ) => points.map( ( p ) => circle( ...at( x, y, size, p ), r, { fill: C.sun, ...opts } ) );

// The range 0 to 1 as a line with a dot on it per value. Equal values stack. `parts` divides it evenly.
export function numberLine( x, y, w, values, { r = 8, parts = 1, ...opts } = {} ) {

	const stack = new Map(), marks = [];

	for ( let i = 0; i <= parts; i ++ ) marks.push( line( x + w * i / parts, y - ( i % parts === 0 ? 16 : 10 ), x + w * i / parts, y + ( i % parts === 0 ? 16 : 10 ), { stroke: C.faint, sw: 3 } ) );

	return [
		line( x, y, x + w, y, { stroke: C.faint, sw: 3 } ),
		marks,
		values.map( ( v ) => {

			const key = v.toFixed( 6 ), level = stack.get( key ) ?? 0;
			stack.set( key, level + 1 );
			return circle( x + v * w, y - r - 6 - level * ( 2 * r + 2 ), r, { fill: C.sun, ...opts } );

		} ),
	];

}

// A grid of pixels as grey values, value( i, j ) in 0 to 1.
export function image( x, y, size, n, value ) {

	const cell = size / n, cells = [];

	for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) {

		const g = Math.round( 24 + value( i, j ) * 220 );
		cells.push( rect( x + i * cell, y + j * cell, cell + 0.5, cell + 0.5, { fill: `rgb(${ g },${ g },${ g })` } ) );

	}

	return cells;

}
