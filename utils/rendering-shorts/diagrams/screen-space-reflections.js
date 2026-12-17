// Screen-space reflections from the side: a camera, a shiny floor and a box. The view ray of a pixel of the floor is
// reflected about the normal and marched in even steps; at each step the depth of the ray is compared with the depth
// the camera stored along that line of sight, until the ray is behind it, and the colour stored there is the reflection.
// A second ray leaves the screen before it reaches a ball the camera does not see. The depth buffer, both marches and
// the two depths of every step are computed.

import { C, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const CAMERA = [ 150, 740 ], FLOOR = 1090, BOX = { x0: 760, x1: 900, y0: 780 };
const TOP = [ 840, - 130 ], BOTTOM = [ 150, 350 ]; // the directions of the edges of the screen
const PIXELS = [ 520, 380 ]; // the two pixels of the floor, by x
const STEP = 60, MOST = 14, UNIT = 100;
const BALL = { along: 640, radius: 38 }; // how far along the second ray the ball is
const BOX_COLOR = '#ff8a3d', BALL_COLOR = '#9d7bff';

const cross = ( a, b ) => a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ];
const f = ( v ) => v.toFixed( 1 );

// How far along a line of sight the camera sees a surface, as a multiple of ( dx, dy ): the depth buffer.
function stored( dx, dy ) {

	let t = Infinity;
	const floor = ( FLOOR - CAMERA[ 1 ] ) / dy, side = ( BOX.x0 - CAMERA[ 0 ] ) / dx, top = ( BOX.y0 - CAMERA[ 1 ] ) / dy;

	if ( floor > 0 && CAMERA[ 0 ] + floor * dx <= 990 ) t = Math.min( t, floor );
	if ( side > 0 && CAMERA[ 1 ] + side * dy >= BOX.y0 && CAMERA[ 1 ] + side * dy <= FLOOR ) t = Math.min( t, side );
	if ( top > 0 && CAMERA[ 0 ] + top * dx >= BOX.x0 && CAMERA[ 0 ] + top * dx <= BOX.x1 ) t = Math.min( t, top );

	return t;

}

// Marches the reflection of the view ray of the pixel of the floor at `x`.
function march( x ) {

	const view = [ x - CAMERA[ 0 ], FLOOR - CAMERA[ 1 ] ], length = Math.hypot( ...view );
	const dir = [ view[ 0 ] / length, - view[ 1 ] / length ]; // reflected about the normal of the floor, which is up
	const steps = [];

	for ( let k = 1; k <= MOST; k ++ ) {

		const point = [ x + dir[ 0 ] * STEP * k, FLOOR + dir[ 1 ] * STEP * k ], sight = [ point[ 0 ] - CAMERA[ 0 ], point[ 1 ] - CAMERA[ 1 ] ];

		// past an edge of the screen there is no depth to compare with
		if ( cross( TOP, sight ) < 0 || cross( BOTTOM, sight ) > 0 || point[ 0 ] > 990 ) return { origin: [ x, FLOOR ], dir, steps, left: point };

		const t = stored( ...sight ), depth = Math.hypot( ...sight );
		const step = { point, depth, stored: t * depth, surface: [ CAMERA[ 0 ] + t * sight[ 0 ], CAMERA[ 1 ] + t * sight[ 1 ] ], behind: t < 1 - 1e-6 };

		steps.push( step );
		if ( step.behind ) return { origin: [ x, FLOOR ], dir, steps, hit: step };

	}

	throw new Error( 'screen-space-reflections: a ray neither hits nor leaves the screen.' );

}

export default function ( d ) {

	const { tl } = d, hits = march( PIXELS[ 0 ] ), misses = march( PIXELS[ 1 ] );

	if ( hits.hit === undefined || Math.abs( hits.hit.surface[ 0 ] - BOX.x0 ) > 1e-6 ) throw new Error( 'screen-space-reflections: the first ray does not pass behind the box.' );
	if ( hits.steps.length < 4 || hits.steps.slice( 0, - 1 ).some( ( step ) => step.behind ) ) throw new Error( 'screen-space-reflections: the first ray is not in front of the depth buffer until its hit.' );
	if ( misses.left === undefined ) throw new Error( 'screen-space-reflections: the second ray does not leave the screen.' );

	// the ball is on the second ray, and off screen
	const ball = [ misses.origin[ 0 ] + misses.dir[ 0 ] * BALL.along, FLOOR + misses.dir[ 1 ] * BALL.along ];

	if ( cross( TOP, [ ball[ 0 ] - CAMERA[ 0 ], ball[ 1 ] + BALL.radius - CAMERA[ 1 ] ] ) > - 20 * Math.hypot( ...TOP ) ) throw new Error( 'screen-space-reflections: the ball is on screen.' );

	// what the camera sees, a line of sight per pixel: the depth buffer
	const profile = [];
	let last = null;

	for ( let i = 0; i <= 120; i ++ ) {

		const sight = [ BOTTOM[ 0 ] / Math.hypot( ...BOTTOM ) * ( 1 - i / 120 ) + TOP[ 0 ] / Math.hypot( ...TOP ) * i / 120, BOTTOM[ 1 ] / Math.hypot( ...BOTTOM ) * ( 1 - i / 120 ) + TOP[ 1 ] / Math.hypot( ...TOP ) * i / 120 ];
		const t = stored( ...sight ), point = [ CAMERA[ 0 ] + t * sight[ 0 ], CAMERA[ 1 ] + t * sight[ 1 ] ];

		if ( t === Infinity ) {

			last = null; continue;

		}

		profile.push( `${ last !== null && Math.hypot( point[ 0 ] - last[ 0 ], point[ 1 ] - last[ 1 ] ) < 60 ? 'L' : 'M' } ${ f( point[ 0 ] ) } ${ f( point[ 1 ] ) }` );
		last = point;

	}

	const edge = ( dir, to ) => line( ...CAMERA, CAMERA[ 0 ] + dir[ 0 ] * to, CAMERA[ 1 ] + dir[ 1 ] * to, { stroke: C.dim, sw: 4, dash: '6 16' } );
	const Q = hits.hit.surface, P = hits.origin, exit = misses.left;

	// the scene
	d.add(
		group( 'screen', [ edge( TOP, 1 ), edge( BOTTOM, 1 ) ] ),
		line( 90, FLOOR, 990, FLOOR, { stroke: C.ink, sw: 8 } ),
		rect( BOX.x0, BOX.y0, BOX.x1 - BOX.x0, FLOOR - BOX.y0, { fill: BOX_COLOR } ),
		path( profile.join( ' ' ), { id: 'profile', stroke: C.bounce, sw: 10 } ),
		group( 'camera', [
			rect( CAMERA[ 0 ] - 60, CAMERA[ 1 ] - 30, 64, 60, { fill: C.ink, rx: 8 } ),
			polygon( [[ CAMERA[ 0 ] + 4, CAMERA[ 1 ] - 12 ], [ CAMERA[ 0 ] + 34, CAMERA[ 1 ] - 26 ], [ CAMERA[ 0 ] + 34, CAMERA[ 1 ] + 38 ], [ CAMERA[ 0 ] + 4, CAMERA[ 1 ] + 16 ]], { fill: C.ink } ),
		] ),
		group( 'ball', [ circle( ...ball, BALL.radius, { fill: BALL_COLOR } ) ] ),
	);

	// a ray: its view ray, and a segment and a dot per step
	const ray = ( name, { origin, steps }, extra = [] ) => {

		const points = [ origin, ...steps.map( ( step ) => step.point ), ...extra ];

		return [
			line( ...CAMERA, ...origin, { stroke: C.ink, sw: 5, cls: name + '-view' } ),
			points.slice( 1 ).map( ( point, k ) => line( ...points[ k ], ...point, { id: `${ name }-seg${ k }`, stroke: C.sun, sw: 8, cls: name + '-step' } ) ),
			steps.map( ( step, k ) => circle( ...step.point, 12, { id: `${ name }-dot${ k }`, fill: C.sun, stroke: C.ground, sw: 4, cls: name + '-step' } ) ),
			circle( ...origin, 14, { fill: C.ink, stroke: C.ground, sw: 4, cls: name + '-view' } ),
		];

	};

	const says = hits.steps.map( ( step, k ) => text( 540, 480, [[ 'ray ' + f( step.depth / UNIT ), C.sun ], step.behind ? '  >  ' : '  <  ', [ 'stored ' + f( step.stored / UNIT ), C.bounce ]], { id: 'say' + k, size: 46, weight: 700, anchor: 'middle', cls: 'say' } ) );

	d.add(
		ray( 'a', hits ),
		ray( 'b', misses, [ exit ] ),

		// the reflection: the colour stored at the hit, on the pixel of the floor
		line( P[ 0 ] - 46, FLOOR, P[ 0 ] + 46, FLOOR, { id: 'glint', stroke: BOX_COLOR, sw: 22 } ),
		circle( ...Q, 26, { id: 'hit', fill: 'none', stroke: C.good, sw: 8 } ),
		`<circle id="carry" cx="${ f( Q[ 0 ] ) }" cy="${ f( Q[ 1 ] ) }" r="18" fill="${ BOX_COLOR }" stroke="${ C.ink }" stroke-width="5" />`,

		// the normal, and the line of sight of a step down to what the camera stored along it
		group( 'normal', [ line( P[ 0 ], FLOOR, P[ 0 ], FLOOR - 150, { stroke: C.ink, sw: 6, dash: '14 12' } ), text( P[ 0 ] - 16, FLOOR - 160, 'normal', { size: 36, anchor: 'end' } ) ] ),
		`<line id="probe" x1="${ CAMERA[ 0 ] }" y1="${ CAMERA[ 1 ] }" x2="${ f( hits.steps[ 0 ].surface[ 0 ] ) }" y2="${ f( hits.steps[ 0 ].surface[ 1 ] ) }" stroke="${ C.bounce }" stroke-width="5" stroke-dasharray="14 12" />`,
		`<circle id="store" cx="${ f( hits.steps[ 0 ].surface[ 0 ] ) }" cy="${ f( hits.steps[ 0 ].surface[ 1 ] ) }" r="14" fill="${ C.bounce }" stroke="${ C.ground }" stroke-width="4" />`,
		says,
		text( 990, 560, 'HIT', { id: 'hit-word', size: 52, weight: 700, anchor: 'end', fill: C.good } ),

		text( P[ 0 ], FLOOR + 62, 'shiny pixel', { id: 'n-pixel', size: 38, weight: 700, anchor: 'middle' } ),
		text( 540, FLOOR + 62, 'the depth buffer', { id: 'n-depth', size: 38, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( P[ 0 ], FLOOR + 62, 'the reflection', { id: 'n-glint', size: 38, weight: 700, anchor: 'middle', fill: BOX_COLOR } ),

		// what a ray cannot find
		group( 'gone', [
			line( ...exit, ...ball, { stroke: C.warn, sw: 6, dash: '6 16' } ),
			path( `M ${ f( exit[ 0 ] - 20 ) } ${ f( exit[ 1 ] - 20 ) } l 40 40 m 0 -40 l -40 40`, { stroke: C.warn, sw: 10 } ),
			text( ball[ 0 ] + BALL.radius + 20, ball[ 1 ] + 12, 'off screen', { size: 40, weight: 700, fill: C.warn } ),
		] ),
		group( 'hidden', [
			line( BOX.x1, BOX.y0, BOX.x1, FLOOR, { stroke: C.warn, sw: 12 } ),
			text( 990, BOX.y0 - 24, 'hidden', { size: 40, weight: 700, anchor: 'end', fill: C.warn } ),
		] ),
	);

	const reuses = d.cue( 'It reuses the picture' ), each = d.cue( 'For each shiny pixel' ), reflect = d.cue( 'reflect the view direction' ), stepping = d.cue( 'then step along' );
	const compare = d.cue( 'At each step' ), behind = d.cue( 'When the ray passes behind' ), colour = d.cue( 'and the colour of that pixel' ), cheap = d.cue( 'It is cheap' );
	const theCatch = d.cue( 'The catch' ), off = d.cue( 'Anything off screen' ), hidden = d.cue( 'or hidden behind' ), home = d.end + 0.2;
	const fade = ( selector, opacity, at, duration = 0.35 ) => tl.to( selector, { opacity, duration }, at );

	tl.set( '#profile, .b-view, .b-step, #carry, #normal, #probe, #store, .say, #hit-word, #n-pixel, #n-depth, #n-glint, #gone, #hidden', { opacity: 0 }, 0 );

	// the picture the camera already has
	fade( '.a-view, .a-step, #glint, #hit', 0, reuses - 0.2 );
	fade( '#profile', 1, reuses ); tl.pulse( '#camera', reuses, { amount: 1.25 } );

	// a pixel of the floor, its view ray and its normal
	fade( '#profile', 0.3, each ); fade( '.a-view, #n-pixel', 1, each ); fade( '#normal', 1, reflect );

	// the march: a step, and from the camera through it to the depth that is stored there
	fade( '#normal, #n-pixel', 0, stepping - 0.2 ); fade( '#profile, #n-depth', 1, stepping );

	const count = hits.steps.length, begin = stepping + 0.3;
	let probed = - 1;

	hits.steps.forEach( ( step, k ) => {

		const time = begin + k * ( behind - begin ) / ( count - 1 ), place = { x2: + f( step.surface[ 0 ] ), y2: + f( step.surface[ 1 ] ) };

		fade( `#a-seg${ k }, #a-dot${ k }`, 1, time, 0.25 );

		if ( time < compare - 0.3 && k < count - 2 ) return;

		// the comparison, from when it is spoken of
		if ( probed === - 1 ) {

			tl.set( '#probe', { attr: place }, time ); tl.set( '#store', { attr: { cx: place.x2, cy: place.y2 } }, time );
			fade( '#probe, #store', 1, time + 0.1 );

		} else {

			tl.to( '#probe', { attr: place, duration: 0.3 }, time ); tl.to( '#store', { attr: { cx: place.x2, cy: place.y2 }, duration: 0.3 }, time );
			fade( '#say' + probed, 0, time - 0.05, 0.15 );

		}

		fade( '#say' + k, 1, time + 0.15, 0.2 );
		probed = k;

	} );

	fade( '#hit, #hit-word', 1, d.cue( 'that is the hit' ) );

	// the colour that is stored at the hit goes to the pixel of the floor
	fade( '#carry', 1, colour ); fade( '#n-depth', 0, colour );
	tl.to( '#carry', { attr: { cx: P[ 0 ], cy: FLOOR }, duration: 0.9, ease: 'power2.inOut' }, colour + 0.4 );
	fade( '#glint, #n-glint', 1, colour + 1.2 ); fade( '#carry', 0, colour + 1.3 );
	fade( `#probe, #store, #say${ count - 1 }, #hit-word`, 0, cheap ); fade( '#profile', 0, cheap );

	// a ray that leaves the screen, and the side of the box the camera does not see
	fade( '.a-view, .a-step, #hit, #glint, #n-glint', 0.25, theCatch - 0.2 ); fade( '.b-view', 1, theCatch );
	tl.to( '.b-step', { opacity: 1, duration: 0.2, stagger: ( off - theCatch - 0.6 ) / ( misses.steps.length * 2 + 1 ) }, theCatch + 0.3 );
	fade( '#gone', 1, off ); tl.pulse( '#ball', off + 0.2, { amount: 1.25 } );
	fade( '#hidden', 1, hidden );

	// back to the first picture
	fade( '.b-view, .b-step, #gone, #hidden, #n-glint', 0, home ); fade( '.a-view, .a-step, #hit, #glint', 1, home );
	tl.set( '#carry', { attr: { cx: + f( Q[ 0 ] ), cy: + f( Q[ 1 ] ) } }, home );

	// the real thing, over the diagram: clips of scenes/, on a plate that comes and goes with them
	const CLIP = [ 96, 480, 888, 632 ];
	const clip = ( name, at, to ) => {

		d.video( name, { at, duration: to - at, rect: CLIP } );
		if ( at > 0 ) fade( '#stage', 1, at, 0.25 );
		if ( to < d.duration ) fade( '#stage', 0, to - 0.25, 0.25 );

	};

	const label = ( id, x, anchor, word, fill ) => text( x, 1172, word, { id, size: 40, weight: 700, anchor, fill } );

	d.add( group( 'stage', [
		rect( 82, 474, 916, 726, { fill: C.panel, stroke: C.edge, sw: 4 } ),
		label( 'real', 540, 'middle', 'REAL-TIME RENDER', C.dim ), label( 'on', 114, 'start', 'REFLECTIONS ON', C.good ), label( 'off', 966, 'end', 'OFF', C.warn ),
	] ) );

	tl.set( '#on, #off', { opacity: 0 }, 0 );

	// the wet floor of the question, then the reflections wiped on, then the first picture again
	clip( 'screen-space-reflections', 0, reuses - 0.15 );
	fade( '#real', 0, reuses ); fade( '#off', 1, cheap - 0.2, 0.2 );
	clip( 'screen-space-reflections-wipe', cheap, theCatch - 0.15 );
	fade( '#on', 1, cheap + 0.7 ); fade( '#off', 0, theCatch - 1.1 );
	fade( '#on', 0, theCatch - 0.45, 0.2 ); fade( '#real', 1, home - 0.2, 0.2 );
	clip( 'screen-space-reflections-end', home, d.duration );

}
