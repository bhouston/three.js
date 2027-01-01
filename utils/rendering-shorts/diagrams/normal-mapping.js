// A flat surface from the side, and above it the strip of pixels it is shaded to, which looks bumpy. Each texel has a
// normal, the slope of a bump profile that is not there (dotted), stored as a colour in the normal map; the strip is
// Lambert's n · l of those normals with one light. Then the silhouette: the surface itself is a straight line.
// Three renders (scenes/normal-mapping*.js) take the place of the strip: at the start and the end, and when the shader reads the map.

import { C, AREA, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055; // light to the stored number

const TEXELS = 24, W = AREA.w / TEXELS; // texels along the surface, and the pixels of one
const WAVE = 300, HEIGHT = 50; // the length and the height of a bump, in pixels
const LIGHT = [ - 0.8, 0.6 ]; // the direction to the light: left and up
const ALBEDO = [ 0.8, 0.82, 0.9 ];
const STRIP = { y: 600, h: 230 }, SURFACE = 1030, MAP = { y: 1080, h: 64 }, ARROW = 74;

// The bump that is pretended, over the surface, and the normal of its slope (x to the right, y up).
const bump = ( x ) => HEIGHT * ( 1 - Math.cos( 2 * Math.PI * ( x - AREA.x ) / WAVE ) ) / 2;

function normal( x ) {

	const slope = HEIGHT * Math.PI / WAVE * Math.sin( 2 * Math.PI * ( x - AREA.x ) / WAVE ), length = Math.hypot( slope, 1 );
	return [ - slope / length, 1 / length ];

}

const lambert = ( [ nx, ny ] ) => Math.max( 0, nx * LIGHT[ 0 ] + ny * LIGHT[ 1 ] );
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( v * 255 ) ).join( ',' ) })`;
const shade = ( light ) => css( ALBEDO.map( ( a ) => encode( a * light ) ) );

export default function ( d ) {

	const { tl } = d;
	const texels = Array.from( { length: TEXELS }, ( _, i ) => {

		const x = AREA.x + ( i + 0.5 ) * W, n = normal( x );
		return { x, n, light: lambert( n ), angle: Math.atan2( n[ 0 ], n[ 1 ] ) * 180 / Math.PI };

	} );

	const lights = texels.map( ( texel ) => texel.light ), flat = lambert( [ 0, 1 ] );

	// the strip must look bumpy, and a flat normal must not
	if ( Math.max( ...lights ) - Math.min( ...lights ) < 0.4 || Math.max( ...lights ) <= flat || Math.min( ...lights ) >= flat ) throw new Error( 'normal-mapping: the normals do not change the lighting enough.' );

	const strip = ( id, light ) => group( id, texels.map( ( texel, i ) => rect( AREA.x + i * W, STRIP.y, W + 0.5, STRIP.h, { fill: shade( light( texel ) ) } ) ) );
	const profile = 'M ' + Array.from( { length: 91 }, ( _, i ) => `${ AREA.x + i * 10 } ${ ( SURFACE - 10 - bump( AREA.x + i * 10 ) ).toFixed( 1 ) }` ).join( ' L ' );

	d.add(
		text( AREA.x, STRIP.y - 24, 'what you see', { id: 'name', size: 40, weight: 700 } ),
		strip( 'lit-flat', () => flat ), strip( 'lit', ( texel ) => texel.light ),
		rect( AREA.x, STRIP.y, AREA.w, STRIP.h, { stroke: C.ink, sw: 4 } ),

		// the light, and its direction
		group( 'light', [
			circle( AREA.x + 50, 880, 30, { fill: C.bounce } ),
			arrow( AREA.x + 50 - LIGHT[ 0 ] * 50, 880 + LIGHT[ 1 ] * 50, AREA.x + 50 - LIGHT[ 0 ] * 170, 880 + LIGHT[ 1 ] * 170, { stroke: C.bounce, sw: 7, head: 22 } ),
			text( AREA.x + 100, 876, 'light', { size: 40, weight: 700, fill: C.bounce } ),
		] ),

		path( profile, { id: 'bump', stroke: C.warn, sw: 6, dash: '4 14' } ),
		text( AREA.right, SURFACE - 130, 'pretend bumps', { id: 'bump-name', size: 40, weight: 700, anchor: 'end', fill: C.warn } ),

		// a normal per texel, straight up until it is tilted
		texels.map( ( texel, i ) => group( `n${ i }`, arrow( texel.x, SURFACE - 8, texel.x, SURFACE - 8 - ARROW, { stroke: C.sun, sw: 5, head: 16 } ), { cls: 'normal' } ) ),

		line( AREA.x, SURFACE, AREA.right, SURFACE, { id: 'surface', stroke: C.ink, sw: 12 } ),
		text( AREA.x, SURFACE + 60, 'the surface, from the side', { id: 'side', size: 40, weight: 700 } ),

		// the normal map: a direction as a colour
		group( 'map', [
			texels.map( ( texel, i ) => rect( AREA.x + i * W, MAP.y, W + 0.5, MAP.h, { fill: css( [ texel.n[ 0 ] * 0.5 + 0.5, 0.5, texel.n[ 1 ] * 0.5 + 0.5 ] ) } ) ),
			rect( AREA.x, MAP.y, AREA.w, MAP.h, { stroke: C.ink, sw: 4 } ),
			text( AREA.x, MAP.y + MAP.h + 46, 'normal map', { size: 40, weight: 700 } ),
		] ),

		// the silhouette
		group( 'edge', [
			rect( AREA.x - 10, SURFACE - 26, AREA.w + 20, 52, { stroke: C.good, sw: 6, rx: 26 } ),
			text( AREA.cx, SURFACE + 100, 'the real edge', { size: 48, weight: 700, anchor: 'middle', fill: C.good } ),
		] ),
	);

	// the renders, on a plate of the ground that covers the strip
	const STAGE = [ 90, 430, 900, 510 ];

	d.add(
		rect( STAGE[ 0 ] - 20, STAGE[ 1 ], STAGE[ 2 ] + 40, STAGE[ 3 ], { id: 'stage', fill: C.ground } ), // wider than the strip when it pulses
		text( AREA.x, 478, 'normal map off', { id: 'map-off', size: 40, weight: 700, fill: C.warn } ),
		text( AREA.x, 478, 'normal map on', { id: 'map-on', size: 40, weight: 700, fill: C.good } ),
	);

	const render = ( name, at, duration ) => {

		d.video( name, { at, duration, rect: STAGE } );
		if ( at > 0 ) tl.to( '#stage', { opacity: 1, duration: 0.25 }, at );
		if ( at + duration < d.duration ) tl.to( '#stage', { opacity: 0, duration: 0.25 }, at + duration - 0.25 );

	};

	const lighting = d.cue( 'Lighting depends' ), change = d.cue( 'so if you change' ), map = d.cue( 'A normal map' ), shader = d.cue( 'The shader reads' ), edge = d.cue( 'The silhouette' );

	tl.set( '#name, #lit-flat, #light, #bump, #bump-name, .normal, #map, #edge', { opacity: 0 }, 0 );
	tl.pulse( '#lit', 0.5, { amount: 1.03 } );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, 1.7 ); // the cover is over it until then
	tl.pulse( '#surface', d.cue( 'perfectly flat' ), { amount: 1.04 } );

	// the normals of a flat surface: one direction, one shade
	tl.to( '#lit-flat', { opacity: 1, duration: 0.01 }, lighting - 0.3 );
	tl.to( '#lit', { opacity: 0, duration: 0.3 }, lighting - 0.3 );
	tl.to( '#light', { opacity: 1, duration: 0.3 }, lighting );
	tl.to( '.normal', { opacity: 1, duration: 0.2, stagger: 0.03 }, d.cue( 'the normal, the direction' ) );

	// tilted, they change the shade and not the surface
	texels.forEach( ( texel, i ) => tl.to( `#n${ i }`, { rotation: + texel.angle.toFixed( 2 ), svgOrigin: `${ texel.x.toFixed( 1 ) } ${ SURFACE - 8 }`, duration: 0.8, ease: 'power2.inOut' }, change + 0.4 ) );
	tl.to( '#lit', { opacity: 1, duration: 0.8 }, change + 0.4 );
	tl.pulse( '#surface', d.cue( 'without touching' ), { amount: 1.04 } );

	// the map stores them, and the shader lights with them
	tl.to( '#side', { opacity: 0, duration: 0.3 }, map - 0.3 );
	tl.to( '#map', { opacity: 1, duration: 0.3 }, map );
	tl.pulse( '#map', shader, { amount: 1.03 } );
	tl.pulse( '#lit', d.cue( 'lights the pixel' ), { amount: 1.03 } );
	tl.to( '#bump, #bump-name', { opacity: 1, duration: 0.4 }, d.cue( 'as if the bump' ) );

	// the edge of the surface is a straight line
	tl.to( '.normal, #map, #light, #bump-name', { opacity: 0, duration: 0.3 }, edge - 0.3 );
	tl.to( '#bump', { opacity: 0.5, duration: 0.3 }, edge - 0.3 );
	tl.to( '#edge', { opacity: 1, duration: 0.3 }, d.cue( 'the edge is still' ) );

	// the renders: the slab that looks bumpy and is flat, the map turned on, and the first picture again
	let tail = d.duration - d.end;
	while ( d.end + tail < d.duration ) tail += 1e-12; // the last clip does not fade out

	render( 'normal-mapping-hook', 0, lighting - 0.1 );
	render( 'normal-mapping', shader, d.cue( 'Detail for' ) - shader );
	render( 'normal-mapping-loop', d.end, tail );

	tl.set( '#map-off, #map-on', { opacity: 0 }, 0 );
	tl.to( '#light', { opacity: 0, duration: 0.25 }, shader ); // its arrow reaches under the plate
	tl.to( '#map-off', { opacity: 1, duration: 0.25 }, shader + 0.1 );
	tl.to( '#map-off', { opacity: 0, duration: 0.25 }, shader + 1.3 ); // the scene turns the map on from 1 s to 2 s
	tl.to( '#map-on', { opacity: 1, duration: 0.25 }, shader + 1.5 );
	tl.to( '#map-on', { opacity: 0, duration: 0.25 }, d.cue( 'Detail for' ) - 0.25 );

	// back to the first picture
	tl.to( '#edge, #bump, #name', { opacity: 0, duration: 0.3 }, d.end );
	tl.to( '#side', { opacity: 1, duration: 0.3 }, d.end + 0.2 );

}
