// A surface from the side. A height map (a row of texels under it) is read at every vertex, and the vertex is pushed
// out along its normal by that height: the outline, the shadows of a low light and what a grazing view ray can reach
// all change, and all three are computed from the displaced mesh. A mesh of two vertices has nothing to push, so the
// mesh is tessellated, with more vertices near the camera.
// A render (scenes/displacement-mapping*.js) is above it at the start and at the end: a wall with a normal map, flat and then displaced.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text, textWidth } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;

const TEXELS = 30, W = AREA.w / TEXELS;
const BASE = 1000, H = 180, FLOOR = 1050, MAP = { y: 1075, h: 56 }; // the flat surface, the tallest push, the underside
const ELEVATION = 35 * Math.PI / 180, LIGHT = [ Math.cos( ELEVATION ), Math.sin( ELEVATION ) ]; // to the light: right and up
const CAMERA = [ 170, 660 ];
const ALBEDO = [ 0.9, 0.5, 0.4 ];

const f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

export default function ( d ) {

	const { tl } = d, random = mulberry32( 5 );

	// the height map: bricks of four texels and mortar of one
	const bricks = Array.from( { length: 7 }, () => 0.7 + 0.3 * random() );
	const texels = Array.from( { length: TEXELS }, ( _, i ) => ( i + 2 ) % 5 === 4 ? 0 : bricks[ Math.floor( ( i + 2 ) / 5 ) ] );

	// read with a linear filter
	const height = ( x ) => {

		const u = Math.min( TEXELS - 1, Math.max( 0, ( x - AREA.x ) / W - 0.5 ) ), i = Math.min( TEXELS - 2, Math.floor( u ) );
		return texels[ i ] + ( texels[ i + 1 ] - texels[ i ] ) * ( u - i );

	};

	// the tessellated mesh: vertices closer together near the camera, on the left
	let xs = [ AREA.x ];
	while ( xs.at( - 1 ) < AREA.right - 1 ) xs.push( xs.at( - 1 ) + 18 + 26 * ( xs.at( - 1 ) - AREA.x ) / AREA.w );
	xs = xs.map( ( x ) => AREA.x + ( x - AREA.x ) * AREA.w / ( xs.at( - 1 ) - AREA.x ) );

	const ys = xs.map( ( x ) => BASE - H * height( x ) ), flat = xs.map( () => BASE );

	if ( xs[ 1 ] - xs[ 0 ] > ( xs.at( - 1 ) - xs.at( - 2 ) ) / 2 ) throw new Error( 'displacement-mapping: the mesh is not finer near the camera.' );
	if ( Math.max( ...ys ) - Math.min( ...ys ) < H / 2 ) throw new Error( 'displacement-mapping: the outline does not break.' );

	// the displaced surface, between its vertices
	const surface = ( x ) => {

		const i = Math.min( xs.length - 2, Math.max( 0, xs.findLastIndex( ( v ) => v <= x ) ) );
		return ys[ i ] + ( ys[ i + 1 ] - ys[ i ] ) * ( x - xs[ i ] ) / ( xs[ i + 1 ] - xs[ i ] );

	};

	const body = ( xs, ys ) => 'M ' + xs.map( ( x, i ) => `${ f( x ) } ${ f( ys[ i ] ) }` ).join( ' L ' ) + ` L ${ AREA.right } ${ FLOOR } L ${ AREA.x } ${ FLOOR } Z`;

	// shadows: a point is dark when the surface rises above its ray to the light
	const STEP = 3, samples = Array.from( { length: AREA.w / STEP + 1 }, ( _, i ) => AREA.x + i * STEP ), slope = Math.tan( ELEVATION );
	const dark = samples.map( ( x, i ) => samples.slice( i + 1 ).some( ( x2 ) => surface( x ) - surface( x2 ) > ( x2 - x ) * slope + 0.5 ) );
	const runs = [];

	dark.forEach( ( is, i ) => {

		if ( ! is ) return;
		if ( i > 0 && dark[ i - 1 ] ) runs.at( - 1 ).push( samples[ i ] ); else runs.push( [ samples[ i ] ] );

	} );

	const shadowed = dark.filter( Boolean ).length / dark.length;

	if ( shadowed < 0.05 || shadowed > 0.6 ) throw new Error( `displacement-mapping: ${ shadowed.toFixed( 2 ) } of the surface is in shadow.` );

	// hiding: the view ray to the bottom of a far groove stops at the brick in front of it
	const target = samples.filter( ( x ) => x > 640 && x < 900 ).reduce( ( a, b ) => surface( b ) > surface( a ) ? b : a ), aim = [ target, surface( target ) ];
	let stop = null;

	for ( let t = 0.2; t < 0.99 && stop === null; t += 0.002 ) {

		const x = CAMERA[ 0 ] + ( aim[ 0 ] - CAMERA[ 0 ] ) * t, y = CAMERA[ 1 ] + ( aim[ 1 ] - CAMERA[ 1 ] ) * t;
		if ( y > surface( x ) + 1 ) stop = [ x, y ];

	}

	if ( stop === null || aim[ 0 ] - stop[ 0 ] < 20 ) throw new Error( 'displacement-mapping: the bricks do not hide each other.' );

	// what a normal map would paint on the flat surface: Lambert of the slopes
	const lambert = ( x ) => {

		const s = ( height( x + 1 ) - height( x - 1 ) ) / 2 * H, length = Math.hypot( s, 1 );
		return Math.max( 0, ( - s * LIGHT[ 0 ] + LIGHT[ 1 ] ) / length );

	};

	const shade = ( light ) => `rgb(${ ALBEDO.map( ( a ) => Math.round( encode( a * light ) * 255 ) ).join( ',' ) })`;
	const COLUMN = 15, lights = Array.from( { length: AREA.w / COLUMN }, ( _, i ) => lambert( AREA.x + ( i + 0.5 ) * COLUMN ) );

	if ( Math.max( ...lights ) - Math.min( ...lights ) < 0.4 ) throw new Error( 'displacement-mapping: the normal map does not look bumpy.' );

	const plate = ( id, x, y, label, fill ) => {

		const w = textWidth( label, 44 ) + 60;
		return group( id, [ rect( x - w / 2, y - 48, w, 68, { fill: C.ground, stroke: fill, sw: 4, rx: 12 } ), text( x, y, label, { size: 44, weight: 700, anchor: 'middle', fill } ) ] );

	};

	const ends = [ BASE - H * height( AREA.x ), BASE - H * height( AREA.right ) ], coarse = ( a, b ) => body( [ AREA.x, AREA.right ], [ a, b ] );

	d.add(
		// the height map
		group( 'map', [
			texels.map( ( h, i ) => rect( AREA.x + i * W, MAP.y, W + 0.5, MAP.h, { fill: `rgb(${ Array( 3 ).fill( Math.round( 30 + 225 * h ) ).join( ',' ) })` } ) ),
			rect( AREA.x, MAP.y, AREA.w, MAP.h, { stroke: C.ink, sw: 4 } ),
			text( AREA.x, MAP.y + MAP.h + 52, 'height map', { size: 42, weight: 700 } ),
		] ),

		// the mesh
		path( body( xs, ys ), { id: 'body', fill: C.panel, stroke: C.ink, sw: 8 } ),
		group( 'fake', [
			lights.map( ( light, i ) => rect( AREA.x + i * COLUMN, BASE, COLUMN + 0.5, FLOOR - BASE, { fill: shade( light ) } ) ),
			line( AREA.x, BASE, AREA.right, BASE, { stroke: C.ink, sw: 8 } ),
		] ),
		plate( 'flat', AREA.cx, BASE - 70, 'flat outline', C.warn ),

		// two vertices
		group( 'coarse', [
			path( coarse( BASE, BASE ), { id: 'coarse-body', fill: C.panel, stroke: C.ink, sw: 8 } ),
			circle( AREA.x + 8, BASE, 16, { id: 'end0', fill: C.sun } ), circle( AREA.right - 8, BASE, 16, { id: 'end1', fill: C.sun } ),
		] ),
		plate( 'two', AREA.cx, BASE - 250, '2 triangles', C.warn ),

		// the light, and what it does not reach
		group( 'lit', [
			runs.map( ( run ) => path( 'M ' + run.map( ( x ) => `${ f( x ) } ${ f( surface( x ) ) }` ).join( ' L ' ), { stroke: C.faint, sw: 10 } ) ),
			runs.filter( ( run ) => run.length > 6 ).map( ( run ) => line( run[ 0 ], surface( run[ 0 ] ), run[ 0 ] + LIGHT[ 0 ] * 200, surface( run[ 0 ] ) - LIGHT[ 1 ] * 200, { stroke: C.bounce, sw: 4, dash: '10 12', opacity: 0.8 } ) ),
		] ),
		group( 'sun', [
			[ 0, 1, 2 ].map( ( i ) => arrow( 950 - i * 90, 640, 950 - i * 90 - LIGHT[ 0 ] * 130, 640 + LIGHT[ 1 ] * 130, { stroke: C.bounce, sw: 7, head: 22 } ) ),
			text( 965, 620, 'light', { size: 42, weight: 700, anchor: 'end', fill: C.bounce } ),
		] ),

		// the vertices, and how far each is pushed
		xs.map( ( x, i ) => `<line class="stem" id="s${ i }" x1="${ f( x ) }" y1="${ BASE }" x2="${ f( x ) }" y2="${ f( ys[ i ] ) }" stroke="${ C.sun }" stroke-width="4" />` ),
		xs.map( ( x, i ) => circle( x, ys[ i ], 8, { id: `v${ i }`, cls: 'vert', fill: C.sun } ) ),

		group( 'cam', [
			rect( CAMERA[ 0 ] - 70, CAMERA[ 1 ] - 30, 64, 52, { fill: C.good, rx: 8 } ),
			polygon( [[ CAMERA[ 0 ] - 6, CAMERA[ 1 ] - 4 ], [ CAMERA[ 0 ] + 22, CAMERA[ 1 ] - 24 ], [ CAMERA[ 0 ] + 22, CAMERA[ 1 ] + 16 ]], { fill: C.good } ),
			text( CAMERA[ 0 ] - 70, CAMERA[ 1 ] - 50, 'camera', { size: 40, weight: 700, fill: C.good } ),
		] ),
		group( 'view', [
			line( CAMERA[ 0 ] + 26, CAMERA[ 1 ] + ( aim[ 1 ] - CAMERA[ 1 ] ) * 26 / ( aim[ 0 ] - CAMERA[ 0 ] ), ...stop, { stroke: C.good, sw: 6 } ),
			line( ...stop, ...aim, { stroke: C.warn, sw: 5, dash: '6 12' } ),
			circle( ...stop, 12, { fill: C.good } ),
			circle( aim[ 0 ], aim[ 1 ] - 6, 16, { fill: 'none', stroke: C.warn, sw: 6 } ),
			plate( null, aim[ 0 ], aim[ 1 ] - 215, 'hidden', C.warn ),
		] ),
		group( 'outline', [
			path( 'M ' + xs.map( ( x, i ) => `${ f( x ) } ${ f( ys[ i ] ) }` ).join( ' L ' ), { stroke: C.good, sw: 12 } ),
			plate( null, 380, 720, 'real outline', C.good ),
		] ),
	);

	const real = d.cue( 'Displacement mapping' ), read = d.cue( 'Read a height' ), push = d.cue( 'push each vertex' ), now = d.cue( 'Now the bumps' ), hide = d.cue( 'hide each other' ), outline = d.cue( 'break the outline' );
	const but = d.cue( 'But you can only' ), wall = d.cue( 'A brick wall' ), nothing = d.cue( 'nothing to push' ), tess = d.cue( 'So the mesh' ), cut = d.cue( 'cut into many' ), more = d.cue( 'more of them' ), detail = d.cue( 'Real detail' );

	// moves the mesh between flat and displaced
	const move = ( to, at, duration ) => {

		tl.to( '#body', { attr: { d: body( xs, to ) }, duration, ease: 'power2.inOut' }, at );
		xs.forEach( ( _, i ) => {

			tl.to( `#v${ i }`, { attr: { cy: + f( to[ i ] ) }, duration, ease: 'power2.inOut' }, at );
			tl.to( `#s${ i }`, { attr: { y2: + f( to[ i ] ) }, duration, ease: 'power2.inOut' }, at );

		} );

	};

	tl.set( '#fake, #flat, #coarse, #two, .stem, .vert, #cam, #view, #outline', { opacity: 0 }, 0 );

	// a normal map: shading on a flat surface
	tl.to( '#lit, #sun, #map', { opacity: 0, duration: 0.3 }, 0.5 );
	move( flat, 0.6, 0.7 );
	tl.to( '#fake', { opacity: 1, duration: 0.4 }, 1.2 );
	tl.to( '#flat', { opacity: 1, duration: 0.3 }, d.cue( 'the silhouette stays' ) );
	tl.to( '#fake, #flat', { opacity: 0, duration: 0.3 }, real );

	// a height for every vertex, and the vertex goes out by it
	tl.to( '#map', { opacity: 1, duration: 0.3 }, read );
	tl.pulse( '#map', read + 0.3, { amount: 1.03 } );
	tl.to( '.vert, .stem', { opacity: 1, duration: 0.2 }, push - 0.3 );
	move( ys, push + 0.3, now - push - 0.6 );

	tl.to( '.vert, .stem', { opacity: 0, duration: 0.3 }, now );
	tl.to( '#lit, #sun', { opacity: 1, duration: 0.3 }, now + 0.1 );
	tl.to( '#sun', { opacity: 0, duration: 0.3 }, hide - 0.2 );
	tl.to( '#cam, #view', { opacity: 1, duration: 0.3 }, hide );
	tl.to( '#view, #cam', { opacity: 0, duration: 0.3 }, outline - 0.1 );
	tl.to( '#outline', { opacity: 1, duration: 0.3 }, outline );

	// only vertices move
	tl.to( '#outline, #lit', { opacity: 0, duration: 0.3 }, but - 0.2 );
	tl.to( '.vert', { opacity: 1, duration: 0.3 }, but );
	tl.to( '#body, .vert', { opacity: 0, duration: 0.3 }, wall - 0.3 );
	tl.to( '#coarse, #two', { opacity: 1, duration: 0.3 }, wall );
	tl.to( '#coarse-body', { attr: { d: coarse( ...ends ) }, duration: 0.6, ease: 'power2.inOut' }, nothing - 0.4 );
	tl.to( '#end0', { attr: { cy: + f( ends[ 0 ] ) }, duration: 0.6, ease: 'power2.inOut' }, nothing - 0.4 );
	tl.to( '#end1', { attr: { cy: + f( ends[ 1 ] ) }, duration: 0.6, ease: 'power2.inOut' }, nothing - 0.4 );

	// tessellated, and pushed again
	move( flat, tess - 0.25, 0.01 );
	tl.to( '#coarse, #two', { opacity: 0, duration: 0.3 }, tess - 0.2 );
	tl.to( '#body', { opacity: 1, duration: 0.3 }, tess );
	tl.to( '.vert', { opacity: 1, duration: 0.15, stagger: ( more - cut - 0.3 ) / xs.length }, cut );
	tl.to( '#cam', { opacity: 1, duration: 0.3 }, more );
	tl.to( '.stem', { opacity: 1, duration: 0.2 }, detail - 0.5 );
	move( ys, detail - 0.4, 0.9 );

	// the renders, above the diagram on a plate of the ground: the scene goes flat with the diagram, and is displaced at "moves the surface"
	const STAGE = [ 90, 420, 900, 380 ], moves = d.cue( 'moves the surface' );
	let tail = d.duration - d.end;
	while ( d.end + tail < d.duration ) tail += 1e-12; // the last clip does not fade out

	d.add(
		rect( STAGE[ 0 ] - 8, STAGE[ 1 ], STAGE[ 2 ] + 16, STAGE[ 3 ], { id: 'stage', fill: C.ground } ),
		text( AREA.x, 470, 'normal map: flat', { id: 'render-flat', size: 42, weight: 700, fill: C.warn } ),
		text( AREA.x, 470, 'displaced', { id: 'render-real', size: 42, weight: 700, fill: C.good } ),
	);

	d.video( 'displacement-mapping', { at: 0, duration: read, rect: STAGE } );
	d.video( 'displacement-mapping-loop', { at: d.end, duration: tail, rect: STAGE } );

	tl.set( '#render-flat, #render-real', { opacity: 0 }, 0 );
	tl.to( '#render-flat', { opacity: 1, duration: 0.25 }, 1.9 ); // the cover is over it until then
	tl.to( '#render-flat', { opacity: 0, duration: 0.25 }, moves + 0.2 );
	tl.to( '#render-real', { opacity: 1, duration: 0.25 }, moves + 0.5 );
	tl.to( '#render-real, #stage', { opacity: 0, duration: 0.25 }, read - 0.25 );
	tl.to( '#stage', { opacity: 1, duration: 0.25 }, d.end );

	// back to the first picture
	tl.to( '.vert, .stem, #cam', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#lit, #sun', { opacity: 1, duration: 0.3 }, d.end + 0.2 );

}
