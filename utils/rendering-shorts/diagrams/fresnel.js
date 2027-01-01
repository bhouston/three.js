// A lake from the side, and an eye on the shore. A steep view ray mostly goes through to the bottom, a grazing one mostly
// reflects to the sky: each splits into a reflected and a refracted arrow as thick as its share of the light. Then the
// reflectance against the view angle, for water and for a metal, and a sphere whose rim is bright. The shares are
// Schlick's approximation, the refracted directions are Snell's law, and the claims of the narration are checked.
// Two renders: a pool whose camera tilts from straight down to grazing, after the lake (scenes/fresnel.js), and a smooth
// dark sphere under a sky, which takes the place of the drawn sphere (scenes/fresnel-rim.js).

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const WATER_F0 = 0.02, METAL_F0 = 0.9, IOR = 1.333;
const EYE = [ 140, 790 ], WATER = 860, BOTTOM = 1080, SHORE = 175, STEEP = 185, GRAZE = 720;
const PLOT = { x0: 210, x1: 940, y0: 1090, y1: 570 };
const BALL = { x: 500, y: 850, r: 320, rings: 64 };

const schlick = ( f0, cos ) => f0 + ( 1 - f0 ) * ( 1 - cos ) ** 5;
const f = ( v ) => v.toFixed( 1 );

// The view ray from the eye to the water at x: its angle from the normal, the share reflected, and where the two parts go.
function split( x ) {

	const dx = x - EYE[ 0 ], dy = WATER - EYE[ 1 ], angle = Math.atan2( dx, dy ), reflectance = schlick( WATER_F0, Math.cos( angle ) );
	const refracted = Math.asin( Math.sin( angle ) / IOR );
	const up = Math.min( 260, ( 985 - x ) / Math.tan( angle ) ); // the reflected arrow stays in the frame

	return { x, angle, reflectance, sky: [ x + up * Math.tan( angle ), WATER - up ], bed: [ x + ( BOTTOM - WATER ) * Math.tan( refracted ), BOTTOM ] };

}

const percent = ( v ) => Math.round( v * 100 ) + '%';

export default function ( d ) {

	const { tl } = d, steep = split( STEEP ), graze = split( GRAZE );

	if ( Math.round( schlick( WATER_F0, 1 ) * 100 ) !== 2 ) throw new Error( 'fresnel: water does not reflect two percent straight on.' );
	if ( steep.reflectance > 0.05 || graze.reflectance < 0.5 ) throw new Error( 'fresnel: the steep ray should go through and the grazing ray should mostly reflect.' );
	if ( schlick( WATER_F0, 0 ) < 0.99 || METAL_F0 < 0.5 ) throw new Error( 'fresnel: the edge should reflect nearly everything, and the metal most of the light.' );
	if ( graze.bed[ 0 ] > 985 ) throw new Error( 'fresnel: the refracted ray leaves the frame.' );

	// an arrow as thick as its share of the light
	const part = ( from, to, share, stroke ) => arrow( ...from, ...to, { stroke, sw: 4 + 18 * share, head: 22 + 22 * share, opacity: 0.45 + 0.55 * share } );

	const ray = ( id, s, labels ) => group( id, [
		line( ...EYE, s.x, WATER, { stroke: C.ink, sw: 5, dash: '14 12' } ),
		part( [ s.x, WATER ], s.sky, s.reflectance, C.sun ),
		part( [ s.x, WATER ], s.bed, 1 - s.reflectance, C.bounce ),
		circle( s.x, WATER, 10, { fill: C.ink } ),
		text( labels[ 0 ][ 0 ], labels[ 0 ][ 1 ], percent( s.reflectance ), { size: 48, weight: 900, fill: C.sun, anchor: labels[ 0 ][ 2 ] } ),
		text( labels[ 1 ][ 0 ], labels[ 1 ][ 1 ], percent( 1 - s.reflectance ), { size: 48, weight: 900, fill: C.bounce, anchor: labels[ 1 ][ 2 ] } ),
	] );

	// the lake: the first and the last picture
	d.add(
		group( 'scene', [
			rect( SHORE, WATER, 990 - SHORE, BOTTOM - WATER, { fill: C.bounce, opacity: 0.16 } ),
			rect( 90, WATER - 22, SHORE - 90, BOTTOM - WATER + 22, { fill: C.faint } ),
			line( 90, BOTTOM, 990, BOTTOM, { stroke: C.dim, sw: 10 } ),
			line( SHORE, WATER, 990, WATER, { stroke: C.bounce, sw: 6 } ),
			path( `M ${ EYE[ 0 ] - 36 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] - 34 } ${ EYE[ 0 ] + 36 } ${ EYE[ 1 ] } Q ${ EYE[ 0 ] } ${ EYE[ 1 ] + 34 } ${ EYE[ 0 ] - 36 } ${ EYE[ 1 ] } Z`, { fill: C.ground, stroke: C.ink, sw: 5 } ),
			circle( EYE[ 0 ] + 8, EYE[ 1 ] + 2, 11, { fill: C.ink } ),
			text( 680, 660, 'sky', { size: 48, weight: 700, fill: C.dim, anchor: 'middle' } ),
			text( 540, 1150, 'bottom', { size: 44, weight: 700, fill: C.dim, anchor: 'middle' } ),
		] ),
		ray( 'steep', steep, [[ steep.sky[ 0 ] + 16, steep.sky[ 1 ] + 50, 'start' ], [ steep.bed[ 0 ] + 16, BOTTOM - 60, 'start' ]] ),
		ray( 'graze', graze, [[ 880, WATER - 62, 'middle' ], [ graze.bed[ 0 ] - 130, BOTTOM - 60, 'end' ]] ),
	);

	// the reflectance against the view angle
	const px = ( angle ) => PLOT.x0 + angle / 90 * ( PLOT.x1 - PLOT.x0 ), py = ( share ) => PLOT.y0 + share * ( PLOT.y1 - PLOT.y0 );
	const curve = ( f0 ) => Array.from( { length: 91 }, ( _, a ) => `${ a === 0 ? 'M' : 'L' } ${ f( px( a ) ) } ${ f( py( schlick( f0, Math.cos( a * Math.PI / 180 ) ) ) ) }` ).join( ' ' );

	d.add( group( 'plot', [
		path( `M ${ PLOT.x0 } ${ PLOT.y1 - 20 } V ${ PLOT.y0 } H ${ PLOT.x1 + 20 }`, { stroke: C.dim, sw: 5 } ),
		text( PLOT.x0, PLOT.y0 + 56, '0°', { size: 40, fill: C.dim, anchor: 'middle' } ),
		text( PLOT.x1, PLOT.y0 + 56, '90°', { size: 40, fill: C.dim, anchor: 'middle' } ),
		text( ( PLOT.x0 + PLOT.x1 ) / 2, PLOT.y0 + 56, 'view angle', { size: 40, fill: C.dim, anchor: 'middle' } ),
		text( PLOT.x0 - 18, PLOT.y1 + 14, '100%', { size: 40, fill: C.dim, anchor: 'end' } ),
		path( curve( WATER_F0 ), { id: 'water', stroke: C.sun, sw: 9, draw: true } ),
		text( px( 62 ), py( schlick( WATER_F0, Math.cos( 62 * Math.PI / 180 ) ) ) - 24, 'water', { id: 'water-name', size: 44, weight: 700, fill: C.sun, anchor: 'end' } ),
		group( 'edge', [ circle( px( 90 ), py( 1 ), 16, { fill: C.sun, stroke: C.ground, sw: 5 } ) ] ),
		group( 'two', [ circle( px( 0 ), py( WATER_F0 ), 16, { fill: C.sun, stroke: C.ground, sw: 5 } ), text( px( 0 ) + 30, py( WATER_F0 ) - 30, percent( WATER_F0 ), { size: 56, weight: 900, fill: C.sun } ) ] ),
		path( curve( METAL_F0 ), { id: 'metal', stroke: C.bounce, sw: 9, draw: true } ),
		text( px( 45 ), py( METAL_F0 ) + 64, 'metal', { id: 'metal-name', size: 44, weight: 700, fill: C.bounce, anchor: 'middle' } ),
	] ) );

	// a sphere of water: straight on at its middle, grazing at its rim
	const rings = Array.from( { length: BALL.rings }, ( _, k ) => {

		const sin = 1 - ( k + 0.5 ) / BALL.rings, share = schlick( WATER_F0, Math.sqrt( 1 - sin * sin ) );
		const shade = [ 20, 38, 62 ].map( ( v ) => Math.round( v + ( 255 - v ) * share ) );

		return circle( BALL.x, BALL.y, BALL.r * ( 1 - k / BALL.rings ), { fill: `rgb(${ shade.join( ',' ) })` } );

	} );

	d.add( group( 'rim', [
		group( 'rings', [ rings, text( BALL.x, BALL.y + 14, 'straight on', { size: 40, weight: 700, fill: C.ink, anchor: 'middle' } ) ] ),
		text( BALL.x + BALL.r + 16, BALL.y + 14, 'grazing', { size: 40, weight: 700, fill: C.sun } ),
	] ) );

	const far = d.cue( 'Look toward the far shore' ), same = d.cue( 'Same water' ), every = d.cue( 'Every surface reflects more' ), edge = d.cue( 'at the very edge' );
	const metals = d.cue( 'and metals' ), fill = d.cue( 'to fill in' ), why = d.cue( 'It is why' );

	// the rendered pool is opaque: a frame around it, and what the camera does below it
	const POOL = [ 90, 440, 900, 640 ];

	d.add(
		rect( POOL[ 0 ] - 6, POOL[ 1 ] - 6, POOL[ 2 ] + 12, POOL[ 3 ] + 12, { id: 'frame', fill: C.panel, stroke: C.edge, sw: 6, rx: 6 } ),
		text( 540, 1166, 'straight down', { id: 'down', size: 52, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( 540, 1166, 'grazing', { id: 'grazing', size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	tl.set( '#plot, #rim, #edge, #two, #water-name, #metal-name, #frame, #down, #grazing', { opacity: 0 }, 0 );

	// one ray, then the other
	tl.to( '#graze', { opacity: 0.12, duration: 0.3 }, 0.5 );
	tl.to( '#graze', { opacity: 1, duration: 0.3 }, far - 0.2 );
	tl.to( '#steep', { opacity: 0.12, duration: 0.3 }, far - 0.2 );
	tl.to( '#steep', { opacity: 1, duration: 0.3 }, d.cue( 'and you see the sky' ) );

	// a rendered pool. scenes/fresnel.js tilts its camera from about half a second in, for a second and a half
	const real = same - 0.1;

	d.video( 'fresnel', { at: real, duration: every - real, rect: POOL } );
	tl.to( '#scene, #steep, #graze', { opacity: 0, duration: 0.25 }, real );
	tl.to( '#frame, #down', { opacity: 1, duration: 0.25 }, real );
	tl.to( '#down', { opacity: 0, duration: 0.2 }, real + 1 );
	tl.to( '#grazing', { opacity: 1, duration: 0.25 }, real + 1.3 );
	tl.to( '#frame, #grazing', { opacity: 0, duration: 0.25 }, every - 0.25 );

	// the curve
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, every );
	tl.draw( '#water', every + 0.2, { duration: edge - every + 0.4, ease: 'none' } );
	tl.to( '#edge', { opacity: 1, duration: 0.3 }, edge + 0.6 );
	tl.to( '#water-name', { opacity: 1, duration: 0.3 }, edge + 0.6 );
	tl.to( '#two', { opacity: 1, duration: 0.3 }, d.cue( 'Straight on, water' ) );
	tl.draw( '#metal', metals, { duration: 0.8 } );
	tl.to( '#metal-name', { opacity: 1, duration: 0.3 }, metals + 0.3 );

	// the formula draws them again, from straight on to grazing
	tl.fromTo( '#water, #metal', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, ease: 'power1.inOut', immediateRender: false }, fill );

	// the rim
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, why - 0.3 );
	tl.to( '#rim', { opacity: 1, duration: 0.3 }, why );

	// the drawn sphere becomes a rendered one of the same size
	const sphere = d.cue( 'has a bright rim' ) - 0.2, R = BALL.r + 10;

	d.video( 'fresnel-rim', { at: sphere, duration: d.duration - 0.7 - sphere, rect: [ BALL.x - R, BALL.y - R, 2 * R, 2 * R ] } );
	tl.set( '#rings', { opacity: 0 }, sphere + 0.3 );

	// back to the first picture
	tl.to( '#rim', { opacity: 0, duration: 0.3 }, d.duration - 0.7 );
	tl.to( '#scene, #steep, #graze', { opacity: 1, duration: 0.3 }, d.duration - 0.4 );

}
