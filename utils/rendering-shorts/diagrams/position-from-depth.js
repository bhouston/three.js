// A camera and its frustum from the side, with a floor, a box, a ball and a wall. A column of pixels of the screen and
// the depth the camera stored for each are drawn at the near plane. One pixel's place on the screen and its depth are
// run backwards through the perspective projection to the point in view space it came from, then every pixel is, and
// a normal is made from two neighbouring points. The hits, the projection, its inverse and the normal are computed.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const EYE = [ 110, 810 ], UNIT = 143; // the camera, and the pixels of one unit of view space
const NEAR = 2.5, FAR = 6, TAN = 0.45; // the near plane, the far plane, and the tangent of half the field of view
const N = 10, CELL = 36; // the pixels of the column, and the width of one

// The scene, in view space: d is the distance in front of the camera and y is up.
const FLOOR = - 1.4, WALL = 5, BOX = { d: 3.7, top: - 0.42 }, BALL = { d: 4, y: 0.9, r: 0.5 };
const COLORS = { floor: '#8fa3c2', box: '#58c7a6', ball: '#ff8f5a', wall: '#d7deea' };

const sx = ( dist ) => EYE[ 0 ] + dist * UNIT, sy = ( y ) => EYE[ 1 ] - y * UNIT;

// The perspective projection of a point ( d, y ): its place on the screen from -1 to 1, and its depth from 0 to 1.
function project( [ dist, y ] ) {

	const clip = [ y / TAN, ( ( FAR + NEAR ) * dist - 2 * FAR * NEAR ) / ( FAR - NEAR ) ], w = dist;
	return { v: clip[ 0 ] / w, depth: clip[ 1 ] / w * 0.5 + 0.5 };

}

// And backwards: the point, from its place on the screen and its depth.
function unproject( v, depth ) {

	const dist = 2 * FAR * NEAR / ( FAR + NEAR - ( depth * 2 - 1 ) * ( FAR - NEAR ) );
	return [ dist, v * TAN * dist ];

}

// What the line of sight of slope `slope` hits first.
function cast( slope ) {

	const hits = [ { dist: WALL, surface: 'wall' } ];

	if ( slope < 0 ) hits.push( { dist: FLOOR / slope, surface: 'floor' } );

	const front = BOX.d * slope;
	if ( front >= FLOOR && front <= BOX.top ) hits.push( { dist: BOX.d, surface: 'box' } );

	// the ball: | ( t, t slope ) - centre | = r
	const a = 1 + slope * slope, b = - 2 * ( BALL.d + slope * BALL.y ), c = BALL.d ** 2 + BALL.y ** 2 - BALL.r ** 2, disc = b * b - 4 * a * c;
	if ( disc > 0 ) hits.push( { dist: ( - b - Math.sqrt( disc ) ) / ( 2 * a ), surface: 'ball' } );

	const hit = hits.sort( ( p, q ) => p.dist - q.dist )[ 0 ];

	return { ...hit, point: [ hit.dist, hit.dist * slope ] };

}

const grey = ( depth ) => `rgb(${ Array( 3 ).fill( Math.round( 250 - Math.min( 1, Math.max( 0, ( depth - 0.4 ) / 0.5 ) ) * 210 ) ).join( ',' ) })`;

export default function ( d ) {

	const { tl } = d;

	// a pixel: what its line of sight hits, what the camera stores for it, and the point rebuilt from that alone
	const pixels = Array.from( { length: N }, ( _, j ) => {

		const v = 1 - ( j + 0.5 ) / N * 2, hit = cast( v * TAN ), stored = project( hit.point ), point = unproject( v, stored.depth );

		if ( Math.abs( stored.v - v ) > 1e-9 || Math.hypot( point[ 0 ] - hit.point[ 0 ], point[ 1 ] - hit.point[ 1 ] ) > 1e-9 ) throw new Error( 'position-from-depth: the point does not come back out of the projection.' );
		if ( hit.dist <= NEAR || hit.dist >= FAR ) throw new Error( 'position-from-depth: a surface is outside the near and far planes.' );

		return { v, surface: hit.surface, depth: stored.depth, point, at: [ sx( point[ 0 ] ), sy( point[ 1 ] ) ] };

	} );

	// a normal from two neighbouring points of the ball, against the normal the ball has at each
	const first = pixels.findIndex( ( pixel ) => pixel.surface === 'ball' ) + 1, pa = pixels[ first ].point, pb = pixels[ first + 1 ].point;

	if ( pixels[ first + 1 ].surface !== 'ball' ) throw new Error( 'position-from-depth: the two points are not on one surface.' );

	const length = Math.hypot( pb[ 0 ] - pa[ 0 ], pb[ 1 ] - pa[ 1 ] ), mid = [ ( pa[ 0 ] + pb[ 0 ] ) / 2, ( pa[ 1 ] + pb[ 1 ] ) / 2 ];
	let normal = [ ( pb[ 1 ] - pa[ 1 ] ) / length, - ( pb[ 0 ] - pa[ 0 ] ) / length ];

	if ( normal[ 0 ] * mid[ 0 ] + normal[ 1 ] * mid[ 1 ] > 0 ) normal = [ - normal[ 0 ], - normal[ 1 ] ]; // it faces the camera

	const off = Math.max( ...[ pa, pb ].map( ( p ) => Math.acos( ( normal[ 0 ] * ( p[ 0 ] - BALL.d ) + normal[ 1 ] * ( p[ 1 ] - BALL.y ) ) / BALL.r ) * 180 / Math.PI ) );

	if ( off > 30 ) throw new Error( `position-from-depth: the rebuilt normal is ${ off.toFixed( 0 ) } degrees off.` );

	console.log( `position-from-depth: the rebuilt normal is ${ off.toFixed( 1 ) } degrees from the normal of the ball at the two points.` );

	// the frustum and the scene
	const top = sy( NEAR * TAN ), cell = 2 * NEAR * TAN * UNIT / N, X = sx( NEAR ), enters = FLOOR / - TAN;

	d.add(
		line( ...EYE, sx( FAR ), sy( FAR * TAN ), { stroke: C.faint, sw: 4 } ),
		line( ...EYE, sx( FAR ), sy( - FAR * TAN ), { stroke: C.faint, sw: 4 } ),
		line( sx( FAR ), sy( FAR * TAN ), sx( FAR ), sy( - FAR * TAN ), { stroke: C.faint, sw: 4 } ),
		line( sx( WALL ), sy( WALL * TAN ), sx( WALL ), sy( FLOOR ), { stroke: COLORS.wall, sw: 10 } ),
		line( sx( enters ), sy( FLOOR ), sx( WALL ), sy( FLOOR ), { stroke: COLORS.floor, sw: 10 } ),
		rect( sx( BOX.d ), sy( BOX.top ), 0.6 * UNIT, ( BOX.top - FLOOR ) * UNIT, { fill: COLORS.box } ),
		circle( sx( BALL.d ), sy( BALL.y ), BALL.r * UNIT, { fill: COLORS.ball } ),
		polygon( [[ EYE[ 0 ] - 18, EYE[ 1 ] - 26 ], [ EYE[ 0 ] + 26, EYE[ 1 ] ], [ EYE[ 0 ] - 18, EYE[ 1 ] + 26 ]], { fill: C.ink } ),
	);

	// every point, rebuilt
	d.add(
		pixels.map( ( pixel ) => line( X, top + ( pixels.indexOf( pixel ) + 0.5 ) * cell, ...pixel.at, { stroke: C.faint, sw: 4, cls: 'ray' } ) ),
		pixels.map( ( pixel ) => circle( ...pixel.at, 12, { fill: C.sun, stroke: C.ground, sw: 4, cls: 'pt' } ) ),
	);

	// the two columns: what the camera stored
	d.add(
		rect( X - 2 * CELL - 4, top - 4, 2 * CELL + 8, N * cell + 8, { fill: C.ground, stroke: C.ink, sw: 4 } ),
		pixels.map( ( pixel, j ) => [
			rect( X - 2 * CELL + 1.5, top + j * cell + 1.5, CELL - 3, cell - 3, { fill: grey( pixel.depth ) } ),
			rect( X - CELL + 1.5, top + j * cell + 1.5, CELL - 3, cell - 3, { fill: COLORS[ pixel.surface ] } ),
		] ),
		text( X + 2, top - 18, 'screen', { size: 34, weight: 700, anchor: 'end' } ),
		text( X - 2 * CELL - 14, EYE[ 1 ] + 12, 'depth', { size: 34, weight: 700, anchor: 'end' } ),
	);

	// one pixel: its two numbers, and the point
	const ONE = pixels.findIndex( ( pixel ) => pixel.surface === 'box' ) + 1, one = pixels[ ONE ], oy = top + ONE * cell;

	if ( one.surface !== 'box' ) throw new Error( 'position-from-depth: the pixel that is shown is not on the box.' );

	d.add(
		rect( X - CELL - 3, oy - 3, CELL + 6, cell + 6, { id: 'pick-s', stroke: C.sun, sw: 7 } ),
		rect( X - 2 * CELL - 3, oy - 3, CELL + 6, cell + 6, { id: 'pick-z', stroke: C.sun, sw: 7 } ),
		group( 'read', [
			rect( 90, 446, 330, 134, { fill: C.panel, stroke: C.edge, sw: 4, rx: 12 } ),
			group( 'r0', [ text( 112, 500, 'screen', { size: 36 } ), text( 398, 500, one.v.toFixed( 2 ).replace( '-', '−' ), { size: 36, weight: 700, anchor: 'end', fill: C.sun } ) ] ),
			group( 'r1', [ text( 112, 556, 'depth', { size: 36 } ), text( 398, 556, one.depth.toFixed( 2 ), { size: 36, weight: 700, anchor: 'end', fill: C.sun } ) ] ),
		] ),
		line( X, oy + cell / 2, ...one.at, { id: 'one-ray', stroke: C.sun, sw: 7, draw: true } ),
		group( 'one', [
			circle( ...one.at, 18, { fill: C.sun, stroke: C.ground, sw: 5 } ),
			text( X + 16, one.at[ 1 ] - 72, '3D point', { size: 38, weight: 700, fill: C.sun } ),
		] ),
	);

	// what the inverse needs of the camera
	const angle = Math.atan( TAN ), R = 150;

	d.add(
		group( 'p-near', [ line( X, top, X, top + N * cell, { stroke: C.bounce, sw: 9 } ), text( X, top + N * cell + 46, 'near', { size: 36, weight: 700, anchor: 'middle', fill: C.bounce } ) ] ),
		group( 'p-far', [ line( sx( FAR ), sy( FAR * TAN ), sx( FAR ), sy( - FAR * TAN ), { stroke: C.bounce, sw: 9 } ), text( sx( FAR ) - 14, 502, 'far', { size: 36, weight: 700, anchor: 'end', fill: C.bounce } ) ] ),
		group( 'p-fov', [
			path( `M ${ ( EYE[ 0 ] + R * Math.cos( angle ) ).toFixed( 1 ) } ${ ( EYE[ 1 ] - R * Math.sin( angle ) ).toFixed( 1 ) } A ${ R } ${ R } 0 0 1 ${ ( EYE[ 0 ] + R * Math.cos( angle ) ).toFixed( 1 ) } ${ ( EYE[ 1 ] + R * Math.sin( angle ) ).toFixed( 1 ) }`, { stroke: C.bounce, sw: 9 } ),
			text( 90, top + N * cell + 46, 'field of view', { size: 36, weight: 700, fill: C.bounce } ),
		] ),
	);

	// the normal
	const A = pixels[ first ].at, B = pixels[ first + 1 ].at, M = [ ( A[ 0 ] + B[ 0 ] ) / 2, ( A[ 1 ] + B[ 1 ] ) / 2 ], tip = [ M[ 0 ] + normal[ 0 ] * 120, M[ 1 ] - normal[ 1 ] * 120 ], name = [ sx( BALL.d ), sy( BALL.y + BALL.r ) - 48 ];

	d.add( group( 'normal', [
		line( ...A, ...B, { stroke: C.good, sw: 8 } ),
		arrow( ...M, ...tip, { stroke: C.good, sw: 8, head: 26 } ),
		circle( ...A, 15, { fill: C.good, stroke: C.ground, sw: 4 } ), circle( ...B, 15, { fill: C.good, stroke: C.ground, sw: 4 } ),
		rect( name[ 0 ] - 85, name[ 1 ] - 30, 170, 56, { fill: C.ground, rx: 10 } ),
		text( name[ 0 ], name[ 1 ] + 12, 'normal', { size: 38, weight: 700, anchor: 'middle', fill: C.good } ),
	] ) );

	const store = d.cue( 'But renderers almost never' ), where = d.cue( 'Each pixel already knows' ), back = d.cue( 'Run those two numbers' ), camera = d.cue( 'For a normal perspective' ), rough = d.cue( 'You can even rebuild' );

	tl.set( '#pick-s, #pick-z, #read, #r0, #r1, #one, #p-near, #p-far, #p-fov, #normal', { opacity: 0 }, 0 );

	// not stored
	tl.to( '.pt, .ray', { opacity: 0, duration: 0.4 }, store );

	// one pixel: where it is on the screen, how far, and backwards
	tl.to( '#pick-s, #read, #r0', { opacity: 1, duration: 0.3 }, where );
	tl.to( '#pick-z, #r1', { opacity: 1, duration: 0.3 }, d.cue( 'and the depth buffer says' ) );
	tl.draw( '#one-ray', back + 0.3, { duration: d.cue( 'and the point in 3D' ) - back - 0.2 } );
	tl.to( '#one', { opacity: 1, duration: 0.3 }, d.cue( 'and the point in 3D', 0.3 ) );

	// the camera, and then every pixel
	tl.to( '#read, #one, #one-ray, #pick-s, #pick-z', { opacity: 0, duration: 0.3 }, camera );
	tl.to( '#p-near', { opacity: 1, duration: 0.3 }, d.cue( 'the near plane' ) );
	tl.to( '#p-far', { opacity: 1, duration: 0.3 }, d.cue( 'far plane and' ) );
	tl.to( '#p-fov', { opacity: 1, duration: 0.3 }, d.cue( 'field of view' ) );
	tl.to( '.ray', { opacity: 1, duration: 0.2, stagger: 0.1 }, d.cue( 'are all you need' ) );
	tl.to( '.pt', { opacity: 1, duration: 0.2, stagger: 0.1 }, d.cue( 'are all you need', 0.15 ) );

	// a normal from two of them
	tl.to( '#p-near, #p-far, #p-fov', { opacity: 0, duration: 0.3 }, rough - 0.2 );
	tl.to( '#normal', { opacity: 1, duration: 0.4 }, d.cue( 'a rough normal' ) );

	// back to the first picture
	tl.to( '#normal', { opacity: 0, duration: 0.3 }, d.duration - 0.6 );

}
