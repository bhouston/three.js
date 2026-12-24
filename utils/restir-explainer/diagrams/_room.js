// The sunlit room in two dimensions, drawn from the scene that shared/flat.js traces: the window, the beam, the bright patch,
// the points on the floor that the camera sees, and rows of pixels with the light each one computed.

import { C, group, line, polygon, rect, text } from '../shared/draw.js';
import { BLOCK, PATCH, PIXELS, ROOM, WINDOW, covered, isPatch, pixelX } from '../shared/flat.js';

const { left, right, top, floor } = ROOM, T = 14;

export const FAINT_RAY = '#5f7f8c';

/**
 * @param {Object} [options]
 * @param {Array<number>} [options.patch] - The top and bottom of the bright patch.
 * @param {string} [options.id]
 * @return {string} The room. Its parts are #beam, #patch and #block.
 */
export function room( { id = 'room' } = {} ) {

	const wall = '#39424d';

	return group( id, [
		rect( left, top, right - left, floor - top, { fill: '#12161b' } ),
		group( 'beam', polygon( [[ WINDOW.x, WINDOW.y0 ], [ PATCH.x, PATCH.y0 ], [ PATCH.x, PATCH.y1 ], [ WINDOW.x, WINDOW.y1 ]], { fill: C.sun, 'fill-opacity': 0.13 } ) ),
		rect( left - T, top - T, right - left + 2 * T, T, { fill: wall } ),
		rect( left - T, floor, right - left + 2 * T, T, { fill: wall } ),
		rect( right, top, T, floor - top, { fill: wall } ),
		rect( left - T, top, T, WINDOW.y0 - top, { fill: wall } ),
		rect( left - T, WINDOW.y1, T, floor - WINDOW.y1, { fill: wall } ),
		rect( BLOCK.x0, BLOCK.y, BLOCK.x1 - BLOCK.x0, floor - BLOCK.y, { id: 'block', fill: wall } ),
		rect( right - 2, PATCH.y0, T + 4, PATCH.y1 - PATCH.y0, { id: 'patch', fill: C.sun } ),
	] );

}

// The ray from a point of the floor to where it went. One that found the patch is amber.
export function ray( x, point, opts = {} ) {

	const hit = isPatch( point );
	return line( x, floor, point.x, point.y, { stroke: hit ? C.sun : FAINT_RAY, sw: hit ? 4 : 2.5, opacity: hit ? 1 : 0.75, ...opts } );

}

const ramp = [[ 0, [ 20, 24, 30 ]], [ 0.35, [ 104, 62, 30 ]], [ 0.65, [ 214, 130, 52 ]], [ 0.85, [ 255, 196, 104 ]], [ 1, [ 255, 246, 226 ]]];

// The color of an amount of light, compressed so that a very bright pixel stays on the scale.
export function glow( value ) {

	const t = Math.min( 1, 1.25 * value / ( value + 1.6 ) ), i = Math.max( 1, ramp.findIndex( ( [ at ] ) => at >= t ) );
	const [ a, from ] = ramp[ i - 1 ], [ b, to ] = ramp[ i ], f = ( t - a ) / ( b - a );

	return '#' + from.map( ( channel, c ) => Math.round( channel + ( to[ c ] - channel ) * f ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

}

export const PITCH = ( right - left ) / PIXELS;

// A row of pixels, one below each point of the floor.
export function row( y, values, { id, h = 44, label } = {} ) {

	return group( id, [
		values.map( ( value, i ) => rect( pixelX( i ) - PITCH / 2 + 1, y, PITCH - 2, h, { id: id ? `${ id }-${ i }` : undefined, fill: value === null || covered( i ) ? '#0d0f12' : glow( value ), rx: 3 } ) ),
		label ? text( left - 24, y + h / 2 + 8, label, { size: 24, anchor: 'end', fill: C.dim } ) : '',
	] );

}

export const values = ( frame ) => frame.map( ( pixel ) => pixel === null ? null : pixel.value );

// Shows one state after another in place: `states` are drawn on top of each other, and only the one of the time is visible.
export function play( d, states, times, { id } ) {

	states.forEach( ( state, i ) => {

		d.add( group( `${ id }-s${ i }`, state, { opacity: 0 } ) );
		d.tl.set( `#${ id }-s${ i }`, { opacity: 1 }, times[ i ] );
		if ( i + 1 < states.length ) d.tl.set( `#${ id }-s${ i }`, { opacity: 0 }, times[ i + 1 ] );

	} );

}

// `n` times, evenly spread
export const spread = ( from, to, n ) => Array.from( { length: n }, ( _, i ) => from + ( to - from ) * i / Math.max( 1, n - 1 ) );
