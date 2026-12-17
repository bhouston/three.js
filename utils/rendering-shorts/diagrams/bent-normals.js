// A crack in the ground from the side, and a point on its wall just below the rim. Its normal points at the opposite
// wall. A fan of cosine-weighted visibility rays is cast from it against the walls: the average direction of the open
// ones is the bent normal. The ambient light (a sky that is brightest overhead and dull at the horizon) is looked up
// along the normal and along the bent normal, for the point (the two discs) and for every cell of the surface.
// The rays, the bent normal and the colors are computed.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const LEFT = 90, RIGHT = 990, RIM = 660, FLOOR = 1140, X0 = 420, X1 = 660, CELL = 30, THICK = 60;
const SEGMENTS = [[[ LEFT, RIM ], [ X0, RIM ]], [[ X0, RIM ], [ X0, FLOOR ]], [[ X0, FLOOR ], [ X1, FLOOR ]], [[ X1, FLOOR ], [ X1, RIM ]], [[ X1, RIM ], [ RIGHT, RIM ]]];
const P = [ X0, RIM + 3.5 * CELL ], INTO = [ 1, 0 ], UP = [ 0, - 1 ];
const FAN = 13, DENSE = 400, REACH = 280, CEILING = 450;
const ZENITH = [ 170, 212, 255 ], HORIZON = [ 122, 104, 92 ], BELOW = [ 40, 34, 30 ]; // the ambient light, by how far up a direction points

// How far along the ray from o in direction d the segment a b is hit, or Infinity.
function hit( o, d, [ a, b ] ) {

	const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * d[ 1 ] - ey * d[ 0 ];
	if ( Math.abs( det ) < 1e-9 ) return Infinity;

	const t = ( ex * ( a[ 1 ] - o[ 1 ] ) - ey * ( a[ 0 ] - o[ 0 ] ) ) / det, u = ( d[ 0 ] * ( a[ 1 ] - o[ 1 ] ) - d[ 1 ] * ( a[ 0 ] - o[ 0 ] ) ) / det;

	return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;

}

const cast = ( p, dir ) => Math.min( ...SEGMENTS.map( ( segment ) => hit( p, dir, segment ) ) );

// `count` cosine-weighted rays over the hemisphere around normal n at p: the share that is open, and their average direction.
function probe( p, n, count ) {

	const sum = [ 0, 0 ];

	const rays = Array.from( { length: count }, ( _, i ) => {

		const sin = ( i + 0.5 ) / count * 2 - 1, cos = Math.sqrt( 1 - sin * sin ), dir = [ n[ 0 ] * cos - n[ 1 ] * sin, n[ 1 ] * cos + n[ 0 ] * sin ];
		const t = cast( p, dir ), blocked = t < Infinity;

		if ( ! blocked ) sum[ 0 ] += dir[ 0 ], sum[ 1 ] += dir[ 1 ];

		return { dir, blocked, t };

	} );

	const length = Math.hypot( ...sum );

	return { rays, open: rays.filter( ( ray ) => ! ray.blocked ).length / count, bent: length > 0 ? [ sum[ 0 ] / length, sum[ 1 ] / length ] : n };

}

// The ambient light from a direction, and it as a color after `open` of it gets in (encoded for display).
const sky = ( dir ) => dir[ 1 ] > 0 ? BELOW : HORIZON.map( ( v, k ) => v + ( ZENITH[ k ] - v ) * - dir[ 1 ] );
const rgb = ( color, open = 1 ) => `rgb(${ color.map( ( v ) => Math.round( v * open ** ( 1 / 2.2 ) ) ).join( ',' ) })`;
const luma = ( color ) => color[ 0 ] * 0.2126 + color[ 1 ] * 0.7152 + color[ 2 ] * 0.0722;

export default function ( d ) {

	const { tl } = d;

	const fan = probe( P, INTO, FAN ), { bent, open } = probe( P, INTO, DENSE ), turn = Math.atan2( - bent[ 1 ], bent[ 0 ] ) * 180 / Math.PI;

	if ( cast( P, INTO ) === Infinity ) throw new Error( 'bent-normals: the normal should point at the opposite wall.' );
	if ( cast( P, bent ) !== Infinity || turn < 25 || open > 0.8 ) throw new Error( 'bent-normals: the bent normal should be open, and bent toward the sky.' );
	if ( luma( sky( bent ) ) < luma( sky( INTO ) ) * 1.3 ) throw new Error( 'bent-normals: the bent normal should find more light than the normal.' );

	// every cell of the surface, lit along its normal and along its bent normal
	const cells = [];

	const cell = ( x, y, w, h, p, n ) => {

		const { open, bent } = probe( p, n, DENSE );
		cells.push( rect( x, y, w + 0.5, h + 0.5, { fill: rgb( sky( bent ), open ), cls: 'cellB' } ), rect( x, y, w + 0.5, h + 0.5, { fill: rgb( sky( n ), open ), cls: 'cellN' } ) );

	};

	for ( let y = RIM; y < FLOOR; y += CELL ) cell( X0 - THICK, y, THICK, CELL, [ X0, y + CELL / 2 ], INTO ), cell( X1, y, THICK, CELL, [ X1, y + CELL / 2 ], [ - 1, 0 ] );
	for ( let x = LEFT; x < RIGHT; x += CELL ) cell( x, x >= X0 && x < X1 ? FLOOR : RIM, CELL, THICK, [ x + CELL / 2, x >= X0 && x < X1 ? FLOOR : RIM ], UP );

	const outline = [[ LEFT, RIM ], [ X0, RIM ], [ X0, FLOOR ], [ X1, FLOOR ], [ X1, RIM ], [ RIGHT, RIM ]];

	d.add(
		polygon( [ ...outline, [ RIGHT, 1200 ], [ LEFT, 1200 ]], { fill: C.panel } ),
		cells,
		path( 'M ' + outline.map( ( p ) => p.join( ' ' ) ).join( ' L ' ), { stroke: C.ink, sw: 5 } ),
	);

	// the light from the opening, and the fan of rays
	const at = ( dir, r ) => [ P[ 0 ] + dir[ 0 ] * r, P[ 1 ] + dir[ 1 ] * r ];

	d.add(
		[ 480, 540, 600 ].map( ( x ) => group( null, arrow( x, CEILING, x, RIM - 20, { stroke: C.sun, sw: 8, head: 30 } ), { cls: 'light' } ) ),
		fan.rays.map( ( ray ) => {

			const end = at( ray.dir, ray.blocked ? ray.t : Math.min( REACH, ( P[ 1 ] - CEILING ) / - ray.dir[ 1 ] ) ), stroke = ray.blocked ? C.warn : C.good;
			return group( null, [ line( ...P, ...end, { stroke, sw: 5 } ), circle( ...end, ray.blocked ? 10 : 7, { fill: stroke } ) ], { cls: ray.blocked ? 'shut' : 'free' } );

		} ),
	);

	// the normal and the bent normal, and the light each finds
	const tipN = [ X1 + THICK + 52, P[ 1 ] ], tipB = at( bent, 352 );

	d.add(
		circle( X1, P[ 1 ], 20, { id: 'wall', fill: 'none', stroke: C.warn, sw: 7 } ),
		group( 'normal', arrow( ...P, X1 - 8, P[ 1 ], { stroke: C.bounce, sw: 9, head: 30 } ) ),
		text( tipN[ 0 ] + 50, tipN[ 1 ] + 14, 'normal', { size: 40, weight: 700, fill: C.bounce } ),
		circle( ...tipN, 32, { id: 'chipN', fill: rgb( sky( INTO ) ), stroke: C.ink, sw: 5 } ),
		group( 'bent', arrow( ...P, ...at( bent, 300 ), { stroke: C.sun, sw: 9, head: 30 } ) ),
		group( 'foundB', [ circle( ...tipB, 32, { fill: rgb( sky( bent ) ), stroke: C.ink, sw: 5 } ) ] ),
		text( tipB[ 0 ] + 50, tipB[ 1 ] + 14, 'bent normal', { id: 'nameB', size: 40, weight: 700, fill: C.sun } ),
		circle( ...P, 16, { id: 'point', fill: C.ink, stroke: C.ground, sw: 5 } ),
	);

	const start = 1.9, average = d.cue( 'The bent normal is' ), bend = d.cue( 'the normal, bent' ), use = d.cue( 'Use it instead' );
	const on = ( selector, at, vars = {} ) => tl.to( selector, { opacity: 1, duration: 0.3, ...vars }, at ), off = ( selector, at ) => tl.to( selector, { opacity: 0, duration: 0.3 }, at );

	tl.set( '.cellN, .light, .shut, .free, #wall', { opacity: 0 }, 0 );

	// the normal alone, and what it points at
	off( '#bent, #foundB, #nameB, #chipN, .cellB', start );
	tl.pulse( '#point', d.cue( 'Picture a point' ), { amount: 1.5 } );
	on( '#wall', d.cue( 'Its normal points' ) );
	on( '.light', d.cue( 'the only light' ), { stagger: 0.15 } );
	off( '.light, #wall', average - 0.3 );

	// the rays, and the average of the open ones
	on( '.shut, .free', average, { duration: 0.2, stagger: 0.06 } );
	tl.to( '.shut', { opacity: 0.25, duration: 0.3 }, d.cue( 'still open' ) );
	tl.set( '#bent', { rotation: turn, svgOrigin: P.join( ' ' ) }, bend - 0.1 );
	on( '#bent', bend, { duration: 0.2 } );
	tl.to( '#bent', { rotation: 0, duration: 0.9, ease: 'power2.inOut' }, bend + 0.2 );
	on( '#nameB', bend + 1 );
	tl.to( '.free', { keyframes: [ { opacity: 0.3 }, { opacity: 1 } ], duration: 0.8 }, d.cue( 'Ambient occlusion already' ) );

	// the light that each direction finds
	off( '.shut, .free', use - 0.3 );
	on( '#chipN, .cellN', use );
	on( '#foundB', d.cue( 'look up the ambient light' ) );
	off( '.cellN', d.cue( 'creases pick up' ) );
	on( '.cellB', d.cue( 'creases pick up' ) );

}
