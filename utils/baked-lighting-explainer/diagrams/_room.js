// Shared geometry and drawing of the probe diagrams: colours, rays against boxes, walls, probe rims, drawn rays.
// A point and a direction are [ x, y ] in the frame (y down), a box is [ x0, y0, x1, y1 ].

import { group, path, polygon, rect } from '../shared/draw.js';

const channel = ( hex, i ) => parseInt( hex.slice( 1 + i * 2, 3 + i * 2 ), 16 );

// The weighted mean of hex colours (equal weights by default).
export function blend( colours, weights = colours.map( () => 1 ) ) {

	const total = weights.reduce( ( sum, weight ) => sum + weight, 0 );

	return '#' + [ 0, 1, 2 ].map( ( i ) => Math.round( colours.reduce( ( sum, colour, j ) => sum + channel( colour, i ) * weights[ j ], 0 ) / total ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

export const mix = ( a, b, t ) => blend( [ a, b ], [ 1 - t, t ] );

export const along = ( o, d, t ) => [ o[ 0 ] + d[ 0 ] * t, o[ 1 ] + d[ 1 ] * t ];

export const normalize = ( v ) => [ v[ 0 ] / Math.hypot( ...v ), v[ 1 ] / Math.hypot( ...v ) ];

// R = D - 2 ( D . N ) N
export function reflect( d, n ) {

	const k = 2 * ( d[ 0 ] * n[ 0 ] + d[ 1 ] * n[ 1 ] );

	return [ d[ 0 ] - k * n[ 0 ], d[ 1 ] - k * n[ 1 ] ];

}

// The distance along a ray to a box: where it leaves a box it starts in, where it enters one it starts outside of, Infinity on a miss.
export function hitBox( o, d, box ) {

	let near = - Infinity, far = Infinity;

	for ( let i = 0; i < 2; i ++ ) {

		if ( d[ i ] === 0 ) {

			if ( o[ i ] < box[ i ] || o[ i ] > box[ i + 2 ] ) return Infinity;
			continue;

		}

		const t1 = ( box[ i ] - o[ i ] ) / d[ i ], t2 = ( box[ i + 2 ] - o[ i ] ) / d[ i ];

		near = Math.max( near, Math.min( t1, t2 ) );
		far = Math.min( far, Math.max( t1, t2 ) );

	}

	if ( near > far || far < 0 ) return Infinity;

	return near > 1e-6 ? near : far;

}

// The walls of a room around the inside `box`, as bands `th` thick in pieces coloured by `colourAt( point on the inside face )`.
export function walls( box, th, colourAt, step = 24 ) {

	const [ x0, y0, x1, y1 ] = box, parts = [];
	const clamp = ( value, low, high ) => Math.min( high, Math.max( low, value ) );

	for ( let x = x0 - th; x < x1 + th - 0.01; x += ( x1 - x0 + 2 * th ) / Math.round( ( x1 - x0 + 2 * th ) / step ) ) {

		const w = ( x1 - x0 + 2 * th ) / Math.round( ( x1 - x0 + 2 * th ) / step ), mid = clamp( x + w / 2, x0 + 1, x1 - 1 );

		parts.push( rect( x, y0 - th, w + 1, th, { fill: colourAt( [ mid, y0 ] ) } ), rect( x, y1, w + 1, th, { fill: colourAt( [ mid, y1 ] ) } ) );

	}

	for ( let y = y0; y < y1 - 0.01; y += ( y1 - y0 ) / Math.round( ( y1 - y0 ) / step ) ) {

		const h = ( y1 - y0 ) / Math.round( ( y1 - y0 ) / step ), mid = y + h / 2;

		parts.push( rect( x0 - th, y, th, h + 1, { fill: colourAt( [ x0, mid ] ) } ), rect( x1, y, th, h + 1, { fill: colourAt( [ x1, mid ] ) } ) );

	}

	return parts;

}

// The rim of a probe: one arc per colour, arc k centred on the direction of angle k / n of a turn. Each arc has class `cls`.
export function ring( cx, cy, r, colours, { sw = 14, cls } = {} ) {

	const n = colours.length, gap = 0.02;

	return colours.map( ( colour, k ) => {

		const a0 = ( k - 0.5 ) / n * Math.PI * 2 + gap, a1 = ( k + 0.5 ) / n * Math.PI * 2 - gap;

		return path( `M ${ ( cx + r * Math.cos( a0 ) ).toFixed( 2 ) } ${ ( cy + r * Math.sin( a0 ) ).toFixed( 2 ) } A ${ r } ${ r } 0 0 1 ${ ( cx + r * Math.cos( a1 ) ).toFixed( 2 ) } ${ ( cy + r * Math.sin( a1 ) ).toFixed( 2 ) }`, { stroke: colour, sw, cls, 'stroke-linecap': 'butt' } );

	} );

}

// A ray from a to b that `fire` draws: its line, then its head `#<id>-tip`.
export function ray( a, b, { id, stroke, sw = 4, head = 16 } = {} ) {

	const [ dx, dy ] = normalize( [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ] ), bx = b[ 0 ] - dx * head, by = b[ 1 ] - dy * head;

	return group( id, [
		path( `M ${ a[ 0 ].toFixed( 2 ) } ${ a[ 1 ].toFixed( 2 ) } L ${ bx.toFixed( 2 ) } ${ by.toFixed( 2 ) }`, { stroke, sw, draw: true, 'stroke-linecap': 'butt' } ),
		polygon( [ b, [ bx - dy * head * 0.5, by + dx * head * 0.5 ], [ bx + dy * head * 0.5, by - dx * head * 0.5 ]], { id: `${ id }-tip`, fill: stroke } ),
	] );

}

export function fire( tl, id, at, duration = 0.6 ) {

	tl.draw( `#${ id } path`, at, { duration } );
	tl.show( `#${ id }-tip`, at + duration - 0.1, { duration: 0.15 } );

}
