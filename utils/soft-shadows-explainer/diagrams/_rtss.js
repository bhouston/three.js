// The scene that the RTSS diagrams share: a light with a size, a box and the floor, its shadow map as a heightfield, and a marched ray.

import { C, circle, group, line, path } from '../shared/draw.js';
import { makeMap, rtss, view } from '../shared/shadow2d.js';

export const scene = { light: { x: 0, y: 5.6, r: 1.8 }, boxes: [ { x0: - 1.3, y0: 2.5, x1: 1.3, y1: 2.9 } ], floor: [ - 8.5, 8.5 ] };
export const map = makeMap( scene, 60, 1.5 );
export const v = view( 960, 830, 100 );

// a point of the floor in the penumbra, and the samples of a ray in the diagrams
export const receiver = { x: 3.2, y: 0 };
export const STEPS = 8;

export const STATE = { clear: C.good, hit: C.warn, behind: C.violet };

// The floor and the box as `#world`, and the light. `dim` leaves the world faint, under the heightfield.
export function stage( d, { dim = false } = {} ) {

	d.add( group( 'world', v.scene( scene, { light: false } ), dim ? { opacity: 0.35 } : {} ), v.light( scene ) );

}

// the texels of the map that see the box, and where a line of sight of the light ends on the floor
const onBox = map.hits.map( ( hit, i ) => i ).filter( ( i ) => map.hits[ i ].y > 0.01 );
const first = onBox[ 0 ], last = onBox[ onBox.length - 1 ];
const toFloor = ( p ) => ( { x: scene.light.x + ( p.x - scene.light.x ) * scene.light.y / ( scene.light.y - p.y ), y: 0 } );

// the ends on the floor of what the map cannot see
export const hiddenFloor = [ map.hits[ first - 1 ], map.hits[ last + 1 ] ];

/**
 * The map as a heightfield. `#surface` is the line through what its texels see, and `#hidden` the region
 * behind the box, with the lines of sight that end on it. `draw` leaves the surface for Timeline.draw.
 */
export function heightfield( { draw = false } = {} ) {

	const surface = path( 'M ' + map.hits.map( ( hit ) => v.pt( hit ).map( ( value ) => value.toFixed( 1 ) ).join( ' ' ) ).join( ' L ' ), { id: 'surface', stroke: C.sun, sw: 6, draw } );
	const top = map.hits.slice( first, last + 1 );

	const hidden = group( 'hidden', [
		v.region( [ ...top, hiddenFloor[ 1 ], hiddenFloor[ 0 ] ], { fill: C.ink, 'fill-opacity': 0.07 } ),
		top.filter( ( hit, i ) => i % 3 === 1 ).map( ( hit ) => v.ray( hit, toFloor( hit ), { stroke: C.dim, sw: 2, dash: '5 9', opacity: 0.5 } ) ),
	] );

	return [ hidden, surface ];

}

// where the texel that the sample `s` of a ray reads has its surface
export const storedPoint = ( s ) => ( { x: scene.light.x + ( s.x - scene.light.x ) * s.stored / s.z, y: scene.light.y - s.stored } );

/**
 * A ray from `p` to `target`, marched through the map. `#<id>-ray` is its line, to draw, `#<id>-s<k>` sample k from
 * the light on, in the color of its state, and `#<id>-l<k>` the lookup of that sample: the line of sight of the light
 * through it, up to the depth that the map stores, and in red how far the sample is behind it.
 */
export function march( id, p, target ) {

	const result = rtss( scene, map, p, target, STEPS );

	const lookups = result.samples.map( ( s, k ) => {

		const q = storedPoint( s );

		return group( `${ id }-l${ k }`, [
			v.ray( scene.light, q, { stroke: C.dim, sw: 2.5, dash: '7 8' } ),
			s.state === 'clear' ? '' : v.ray( q, s, { stroke: STATE[ s.state ], sw: 5 } ),
			v.dot( q, 6, { fill: C.ground, stroke: C.ink, sw: 2.5 } ),
		], { cls: 'look' } );

	} );

	const svg = group( id, [
		lookups,
		v.ray( p, target, { id: `${ id }-ray`, stroke: C.ink, sw: 3, draw: true } ),
		result.samples.map( ( s, k ) => circle( ...v.pt( s ), 10, { id: `${ id }-s${ k }`, cls: 'sample', fill: STATE[ s.state ], stroke: C.ground, sw: 3 } ) ),
	] );

	return { svg, ...result };

}

// a bracket beside the segment between the frame points `a` and `b`, `offset` pixels to its right
export function bracket( a, b, offset, opts = {} ) {

	const length = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), nx = ( b[ 1 ] - a[ 1 ] ) / length, ny = - ( b[ 0 ] - a[ 0 ] ) / length;
	const at = ( p, distance ) => [ p[ 0 ] - nx * distance, p[ 1 ] - ny * distance ];
	const points = [ at( a, offset - 12 ), at( a, offset ), at( b, offset ), at( b, offset - 12 ) ];

	return { svg: line( 0, 0, 0, 0, { draw: true, ...opts } ).replace( /d="[^"]*"/, `d="M ${ points.map( ( point ) => point.map( ( value ) => value.toFixed( 1 ) ).join( ' ' ) ).join( ' L ' ) }"` ), middle: at( [ ( a[ 0 ] + b[ 0 ] ) / 2, ( a[ 1 ] + b[ 1 ] ) / 2 ], offset ) };

}
