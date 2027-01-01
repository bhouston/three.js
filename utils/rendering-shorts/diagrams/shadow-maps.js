// A shadow map from the side: a light, a box and the ground. The light's rays stop at the first thing they hit, and
// how far each went is one texel of the map. A point is in shadow when it is farther from the light than its texel says.
// The rays, the depths and the two distances that are compared are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const LIGHT = [ 170, 640 ], CAMERA = [ 930, 660 ], GROUND = 1060, BOX = { x0: 420, x1: 540, y0: 900 };
const TEXELS = 12, EDGES = [ 230, 960 ]; // the ground the map covers
const MAP = { x: 180, y: 450, cell: 60 };
const UNIT = 100; // pixels in one unit of distance

const f = ( v ) => v.toFixed( 1 );

// Where a ray from the light in direction ( dx, dy ) first hits, and where it would hit the ground without the box.
function cast( dx, dy ) {

	const ground = ( GROUND - LIGHT[ 1 ] ) / dy;
	let t = ground;

	const side = ( BOX.x0 - LIGHT[ 0 ] ) / dx, top = ( BOX.y0 - LIGHT[ 1 ] ) / dy; // the left side and the top of the box
	if ( LIGHT[ 1 ] + side * dy >= BOX.y0 && LIGHT[ 1 ] + side * dy <= GROUND ) t = Math.min( t, side );
	if ( LIGHT[ 0 ] + top * dx >= BOX.x0 && LIGHT[ 0 ] + top * dx <= BOX.x1 ) t = Math.min( t, top );

	const length = Math.hypot( dx, dy );

	return { hit: [ LIGHT[ 0 ] + t * dx, LIGHT[ 1 ] + t * dy ], depth: t * length, floor: [ LIGHT[ 0 ] + ground * dx, GROUND ], far: ground * length, blocked: t < ground };

}

// near is bright in the map
const grey = ( depth, range ) => `rgb(${ Array( 3 ).fill( Math.round( 235 - ( depth - range[ 0 ] ) / ( range[ 1 ] - range[ 0 ] ) * 190 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	// the texels are even steps across the image plane of the light, as in a perspective projection
	const angles = EDGES.map( ( x ) => Math.atan2( GROUND - LIGHT[ 1 ], x - LIGHT[ 0 ] ) ), axis = ( angles[ 0 ] + angles[ 1 ] ) / 2, half = Math.tan( ( angles[ 0 ] - angles[ 1 ] ) / 2 );
	const rays = Array.from( { length: TEXELS }, ( _, i ) => {

		const s = ( ( i + 0.5 ) / TEXELS * 2 - 1 ) * half, angle = axis - Math.atan( s );
		return cast( Math.cos( angle ), Math.sin( angle ) );

	} );

	const range = [ Math.min( ...rays.map( ( ray ) => ray.depth ) ), Math.max( ...rays.map( ( ray ) => ray.depth ) ) ];

	// the two points that are tested: where a ray reaches the ground, and where a ray that the box stops would have
	const lit = rays.findLastIndex( ( ray ) => ! ray.blocked && ray.floor[ 0 ] < 900 ), shadowed = rays.findLastIndex( ( ray ) => ray.blocked );
	const edge = LIGHT[ 0 ] + ( BOX.x1 - LIGHT[ 0 ] ) * ( GROUND - LIGHT[ 1 ] ) / ( BOX.y0 - LIGHT[ 1 ] ); // where the shadow ends on the ground

	if ( lit <= shadowed || rays[ shadowed ].floor[ 0 ] <= BOX.x1 ) throw new Error( 'shadow-maps: the two example points are not where the shadow is.' );

	const A = rays[ lit ].floor, B = rays[ shadowed ].floor, num = ( v ) => ( v / UNIT ).toFixed( 1 );

	// the scene: the first and the last picture
	d.add(
		polygon( [[ BOX.x1, BOX.y0 ], [ edge, GROUND ], [ BOX.x1, GROUND ]], { id: 'shade', fill: '#000', opacity: 0.45 } ),
		line( 90, GROUND, 990, GROUND, { stroke: C.ink, sw: 8 } ),
		line( BOX.x1, GROUND, edge, GROUND, { id: 'dark', stroke: C.faint, sw: 14 } ),
		rect( BOX.x0, BOX.y0, BOX.x1 - BOX.x0, GROUND - BOX.y0, { fill: C.panel, stroke: C.ink, sw: 6 } ),
		group( 'light', [
			...Array.from( { length: 8 }, ( _, i ) => line( LIGHT[ 0 ] + Math.cos( i * Math.PI / 4 ) * 44, LIGHT[ 1 ] + Math.sin( i * Math.PI / 4 ) * 44, LIGHT[ 0 ] + Math.cos( i * Math.PI / 4 ) * 64, LIGHT[ 1 ] + Math.sin( i * Math.PI / 4 ) * 64, { stroke: C.sun, sw: 7 } ) ),
			circle( ...LIGHT, 32, { fill: C.sun } ),
			text( LIGHT[ 0 ], LIGHT[ 1 ] - 84, 'light', { size: 36, weight: 700, anchor: 'middle', fill: C.sun } ),
		] ),
		group( 'camera', [
			rect( CAMERA[ 0 ] - 34, CAMERA[ 1 ] - 26, 68, 52, { fill: C.bounce, rx: 8 } ),
			polygon( [[ CAMERA[ 0 ] - 34, CAMERA[ 1 ] + 4 ], [ CAMERA[ 0 ] - 62, CAMERA[ 1 ] + 30 ], [ CAMERA[ 0 ] - 44, CAMERA[ 1 ] + 44 ], [ CAMERA[ 0 ] - 20, CAMERA[ 1 ] + 26 ]], { fill: C.bounce } ),
			text( CAMERA[ 0 ], CAMERA[ 1 ] - 46, 'camera', { size: 36, weight: 700, anchor: 'middle', fill: C.bounce } ),
		] ),
		group( 'ask', [ circle( ...B, 20, { fill: C.warn, stroke: C.ground, sw: 5 } ), text( B[ 0 ], B[ 1 ] + 78, 'in shadow?', { size: 40, weight: 700, anchor: 'middle', fill: C.warn } ) ] ),
	);

	// the map, enlarged, a texel per ray
	d.add(
		rays.map( ( ray ) => line( ...LIGHT, ...ray.hit, { stroke: C.sun, sw: 4, opacity: 0.75, cls: 'ray' } ) ),
		rays.map( ( ray ) => circle( ...ray.hit, 9, { fill: C.sun, cls: 'stop' } ) ),
		group( 'map', [
			rect( MAP.x - 6, MAP.y - 6, TEXELS * MAP.cell + 12, MAP.cell + 12, { stroke: C.ink, sw: 4, rx: 6 } ),
			text( MAP.x, MAP.y - 20, 'near', { size: 32, fill: C.dim } ), text( MAP.x + TEXELS * MAP.cell, MAP.y - 20, 'far', { size: 32, fill: C.dim, anchor: 'end' } ),
		] ),
		rays.map( ( ray, i ) => rect( MAP.x + i * MAP.cell + 2, MAP.y + 2, MAP.cell - 4, MAP.cell - 4, { fill: grey( ray.depth, range ), cls: 'texel' } ) ),
		text( 540, MAP.y + MAP.cell + 50, 'the shadow map', { id: 'name', size: 40, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	// the test of the two points
	const test = ( id, point, index, fill, y, sign, word ) => [
		group( id, [
			path( `M ${ f( CAMERA[ 0 ] - 40 ) } ${ f( CAMERA[ 1 ] + 30 ) } L ${ f( point[ 0 ] ) } ${ f( point[ 1 ] ) }`, { stroke: C.bounce, sw: 4, dash: '10 10' } ),
			line( ...point, ...LIGHT, { stroke: fill, sw: 6 } ),
			circle( ...point, 18, { fill, stroke: C.ground, sw: 5 } ),
			rect( MAP.x + index * MAP.cell - 4, MAP.y - 4, MAP.cell + 8, MAP.cell + 8, { stroke: fill, sw: 8, rx: 4 } ),
		] ),
		group( id + '-says', [
			text( 90, y, [ 'point ', [ num( rays[ index ].far ), fill ], ` ${ sign } map `, [ num( rays[ index ].depth ), fill ]], { size: 44, weight: 700 } ),
			text( 990, y, word, { size: 44, weight: 700, anchor: 'end', fill } ),
		] ),
	];

	d.add(
		test( 'a', A, lit, C.good, 1140, '=', 'lit' ),
		test( 'b', B, shadowed, C.warn, 1200, '>', 'shadow' ),
		circle( ...rays[ shadowed ].hit, 16, { id: 'blocker', fill: 'none', stroke: C.warn, sw: 6 } ),
	);

	const first = d.cue( 'First, render' ), then = d.cue( 'Then, for every pixel' ), same = d.cue( 'Same as the map' ), farther = d.cue( 'Farther than the map' );

	tl.set( '.ray, .stop, .texel, #map, #name, #a, #a-says, #b, #b-says, #blocker', { opacity: 0 }, 0 );
	tl.pulse( '#ask', 0.4, { amount: 1.2 } );
	tl.pulse( '#light', d.cue( 'It asks the light' ), { amount: 1.3 } );
	tl.to( '#ask', { opacity: 0, duration: 0.3 }, first );

	// the light's view: a ray per texel, and how far it went
	const span = d.cue( 'That picture is' ) - first - 1.2;

	tl.to( '#map', { opacity: 1, duration: 0.3 }, first );
	tl.to( '.ray', { opacity: 0.75, duration: 0.25, stagger: span / TEXELS }, first + 0.3 );
	tl.to( '.stop', { opacity: 1, duration: 0.2, stagger: span / TEXELS }, first + 0.5 );
	tl.to( '.texel', { opacity: 1, duration: 0.2, stagger: span / TEXELS }, first + 0.6 );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'the shadow map' ) );

	tl.to( '.ray, .stop', { opacity: 0.2, duration: 0.3 }, then );
	tl.pulse( '#camera', then, { amount: 1.2 } );
	tl.to( '#a, #b', { opacity: 1, duration: 0.4 }, d.cue( 'measure its distance' ) );
	tl.to( '#b', { opacity: 0.25, duration: 0.3 }, same - 0.2 );
	tl.to( '#a-says', { opacity: 1, duration: 0.3 }, same );
	tl.to( '#b', { opacity: 1, duration: 0.3 }, farther - 0.2 );
	tl.to( '#a', { opacity: 0.25, duration: 0.3 }, farther - 0.2 );
	tl.to( '#b-says', { opacity: 1, duration: 0.3 }, farther );
	tl.to( '#blocker', { opacity: 1, duration: 0.3 }, d.cue( 'something is in the way' ) );
	tl.to( '#a', { opacity: 1, duration: 0.3 }, d.cue( 'Render depth from the light' ) );

	// back to the first picture
	tl.to( '.ray, .stop, .texel, #map, #name, #a, #a-says, #b, #b-says, #blocker', { opacity: 0, duration: 0.4 }, d.duration - 0.6 );
	tl.to( '#ask', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
