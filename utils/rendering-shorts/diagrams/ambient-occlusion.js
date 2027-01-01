// A room corner from the side: a floor that meets a wall. From a point on the open floor and from one near the corner,
// a fan of rays over the hemisphere above it: those that hit geometry within reach are blocked. The share that is open
// is the ambient occlusion, and it shades the floor and the wall, cell by cell, darker into the corner.
// The rays are cast against the two segments. They are cosine-weighted (even steps of the sine of their angle), so
// the share of open rays is the share of the light.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const FLOOR = 1100, WALL = 840, LEFT = 90, TOP = 440, THICK = 80, CELL = 30;
const REACH = 355, FAN = 13, DENSE = 400;
const SEGMENTS = [[[ LEFT, FLOOR ], [ WALL, FLOOR ]], [[ WALL, TOP ], [ WALL, FLOOR ]]];
const OPEN = [ 465, FLOOR ], CORNER = [ 705, FLOOR ]; // the two points, at the middle of a cell

const f = ( v ) => v.toFixed( 1 );

// How far along the ray from o in direction d the segment a b is hit, or Infinity.
function hit( o, d, [ a, b ] ) {

	const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * d[ 1 ] - ey * d[ 0 ];
	if ( Math.abs( det ) < 1e-9 ) return Infinity;

	const t = ( ex * ( a[ 1 ] - o[ 1 ] ) - ey * ( a[ 0 ] - o[ 0 ] ) ) / det, u = ( d[ 0 ] * ( a[ 1 ] - o[ 1 ] ) - d[ 1 ] * ( a[ 0 ] - o[ 0 ] ) ) / det;

	return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;

}

// `count` cosine-weighted rays over the hemisphere around normal n at p, and the share of them that is open.
function probe( p, n, count ) {

	const rays = Array.from( { length: count }, ( _, i ) => {

		const sin = ( i + 0.5 ) / count * 2 - 1, cos = Math.sqrt( 1 - sin * sin ), dir = [ n[ 0 ] * cos - n[ 1 ] * sin, n[ 1 ] * cos + n[ 0 ] * sin ];
		const t = Math.min( ...SEGMENTS.map( ( segment ) => hit( p, dir, segment ) ) ), blocked = t <= REACH, length = blocked ? t : REACH;

		return { blocked, end: [ p[ 0 ] + dir[ 0 ] * length, p[ 1 ] + dir[ 1 ] * length ] };

	} );

	return { rays, open: rays.filter( ( ray ) => ! ray.blocked ).length / count };

}

const UP = [ 0, - 1 ], INTO = [ - 1, 0 ];
const grey = ( open ) => `rgb(${ Array( 3 ).fill( Math.round( 255 * open ) ).join( ',' ) })`; // the open share is the brightness
const percent = ( v ) => Math.round( v * 100 ) + '%';

export default function ( d ) {

	const { tl } = d;

	// the two points
	const points = [ OPEN, CORNER ].map( ( p ) => ( { p, fan: probe( p, UP, FAN ), open: probe( p, UP, DENSE ).open } ) );

	if ( points[ 0 ].open !== 1 || points[ 0 ].fan.open !== 1 ) throw new Error( 'ambient-occlusion: the open point should see the full hemisphere.' );
	if ( points[ 1 ].open > 0.9 || percent( points[ 1 ].open ) !== percent( points[ 1 ].fan.open ) ) throw new Error( 'ambient-occlusion: the fan at the corner should show the share that is computed.' );

	// the floor and the wall, shaded cell by cell
	const cells = [];
	let last = 1;

	for ( let x = LEFT; x < WALL; x += CELL ) {

		const open = probe( [ x + CELL / 2, FLOOR ], UP, DENSE ).open;

		if ( open > last + 1e-9 ) throw new Error( 'ambient-occlusion: the floor should darken into the corner.' );
		last = open;
		cells.push( rect( x, FLOOR, CELL + 0.5, THICK, { fill: grey( open ), cls: 'cell floor' } ) );

	}

	for ( let y = TOP; y < FLOOR; y += CELL ) cells.push( rect( WALL, y, THICK, CELL + 0.5, { fill: grey( probe( [ WALL, y + CELL / 2 ], INTO, DENSE ).open ), cls: 'cell wall' } ) );

	const corner = probe( [ WALL - 0.01, FLOOR ], UP, DENSE ).open;

	if ( last < corner || corner > 0.55 ) throw new Error( 'ambient-occlusion: the corner should be the darkest.' );

	cells.push( rect( WALL, FLOOR, THICK, THICK, { fill: grey( corner ), cls: 'cell wall' } ) );

	d.add(
		rect( LEFT, FLOOR, WALL + THICK - LEFT, THICK, { fill: grey( 1 ) } ), rect( WALL, TOP, THICK, FLOOR - TOP + THICK, { fill: grey( 1 ) } ),
		cells,
		path( `M ${ LEFT } ${ FLOOR } H ${ WALL } V ${ TOP }`, { stroke: C.ground, sw: 5 } ),
	);

	// light from everywhere
	const light = [ - 66, - 44, - 22, 0, 22, 44, 66 ].map( ( degrees ) => {

		const a = degrees * Math.PI / 180, at = ( r ) => [ OPEN[ 0 ] + Math.sin( a ) * r, FLOOR - Math.cos( a ) * r ];
		return group( null, arrow( ...at( 350 ), ...at( 130 ), { stroke: C.sun, sw: 8, head: 30 } ), { cls: 'light' } );

	} );

	// the fans
	const fan = ( id, { p, fan, open }, x ) => [
		group( id, [
			path( `M ${ f( p[ 0 ] - REACH ) } ${ FLOOR } A ${ REACH } ${ REACH } 0 0 1 ${ f( Math.min( p[ 0 ] + REACH, WALL ) ) } ${ f( FLOOR - Math.sqrt( Math.max( 0, REACH ** 2 - ( WALL - p[ 0 ] ) ** 2 ) ) ) }`, { stroke: C.dim, sw: 4, dash: '6 14' } ), // the reach, up to the wall
			fan.rays.map( ( ray ) => group( null, [ line( ...p, ...ray.end, { stroke: ray.blocked ? C.warn : C.sun, sw: 5 } ), circle( ...ray.end, ray.blocked ? 11 : 7, { fill: ray.blocked ? C.warn : C.sun } ) ], { cls: ray.blocked ? id + '-blocked' : id + '-open' } ) ),
			circle( ...p, 16, { fill: C.ink, stroke: C.ground, sw: 5 } ),
		] ),
		rect( p[ 0 ] - CELL / 2, FLOOR, CELL, THICK, { id: id + '-cell', fill: grey( open ), stroke: open === 1 ? C.sun : C.warn, sw: 8 } ),
		text( x, FLOOR - REACH - 40, percent( open ), { id: id + '-share', size: 84, weight: 900, anchor: 'middle', fill: open === 1 ? C.sun : C.warn } ),
	];

	d.add( light, fan( 'a', points[ 0 ], OPEN[ 0 ] - 60 ), fan( 'b', points[ 1 ], CORNER[ 0 ] + 10 ) );

	const everywhere = d.cue( 'It arrives from everywhere' ), open = d.cue( 'A point out in the open' ), creased = d.cue( 'A point in a corner' ), blocked = d.cue( 'blocked by nearby geometry' );
	const fraction = d.cue( 'Ambient occlusion is that fraction' ), estimate = d.cue( 'Renderers estimate it' );

	tl.set( '.light, #a, #a-cell, #a-share, #b, #b-cell, #b-share, .b-blocked', { opacity: 0 }, 0 );

	// unshaded, and the light that arrives
	tl.to( '.cell', { opacity: 0, duration: 0.4 }, d.cue( 'Light does not only' ) );
	tl.to( '.light', { opacity: 1, duration: 0.3, stagger: 0.12 }, everywhere );
	tl.to( '.light', { opacity: 0, duration: 0.3 }, open - 0.3 );

	// the open point, then the one near the corner
	tl.to( '#a', { opacity: 1, duration: 0.4 }, open );
	tl.to( '#a-share, #a-cell', { opacity: 1, duration: 0.3 }, d.cue( 'the full hemisphere' ) );
	tl.to( '#a', { opacity: 0.12, duration: 0.3 }, creased - 0.2 );
	tl.to( '#b', { opacity: 1, duration: 0.4 }, creased );
	tl.to( '.b-blocked', { opacity: 1, duration: 0.25, stagger: 0.12 }, blocked );
	tl.to( '#b-share, #b-cell', { opacity: 1, duration: 0.3 }, d.cue( 'so less light gets in' ) );

	tl.to( '#a, #b', { opacity: 0.2, duration: 0.3 }, fraction );
	tl.pulse( '#a-share, #b-share', fraction + 0.2, { amount: 1.2 } );

	// every cell is probed
	tl.to( '#a, #b, #a-share, #b-share', { opacity: 0, duration: 0.3 }, estimate - 0.3 );
	tl.to( '.floor', { opacity: 1, duration: 0.2, stagger: 0.07 }, estimate );
	tl.to( '.wall', { opacity: 1, duration: 0.2, stagger: 0.07 }, estimate );

	// back to the first picture
	tl.to( '#a-cell, #b-cell', { opacity: 0, duration: 0.3 }, d.duration - 0.6 );

}
