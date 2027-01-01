// Five mountain ridges, one behind the other, each a single colour: the colour of the rock mixed toward the colour of
// the fog by one minus the fraction of light that survives its distance (Beer-Lambert). Under them, in turn: the light
// of a mountain on its way to the eye, the curve of what survives with a marker for each ridge, the blend from rock to
// fog with the same markers, and the density of a fog that thins with height, which shades each ridge from its valley
// to its peaks. The ridges, every colour, the curves and the markers are computed, and the blend is checked against a
// march of the ray in small steps.

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const ROCK = [ 46, 74, 58 ], FOG = [ 176, 203, 236 ];
const DISTANCE = [ 1.5, 4, 8, 14, 22 ], DENSITY = 0.09; // of the ridges, in kilometres, and of the fog, per kilometre
const GROUND = 0.5, SCALE = 0.5, EYE = 0.6, PEAK = 1.6; // height fog: its density at the ground, the height over which it thins, and the heights of the eye and the peaks
const SCENE = { x: 90, y: 440, w: 900, h: 420 }, BASE = [ 900, 850, 800, 750, 705 ], AMP = [ 170, 150, 130, 110, 95 ];

const rng = ( seed ) => () => {

	seed = seed + 0x6D2B79F5 | 0;
	let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
	t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
	return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

};

const decode = ( v ) => v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4, encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const light = ( rgb ) => rgb.map( ( v ) => decode( v / 255 ) ), css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( v ) * 255 ) ).join( ',' ) })`;

// The blend, in linear light.
const mix = ( a, b, t ) => a.map( ( v, k ) => v + ( b[ k ] - v ) * t );
const survives = ( depth ) => Math.exp( - depth ); // of an optical depth: Beer-Lambert

// The optical depth of a fog that thins with height, from the eye to a point at a distance and a height.
function heightDepth( dist, height ) {

	const rise = height - EYE, length = Math.hypot( dist, rise );
	const mean = Math.abs( rise ) < 1e-6 ? Math.exp( - EYE / SCALE ) : SCALE * ( Math.exp( - EYE / SCALE ) - Math.exp( - height / SCALE ) ) / rise;

	return GROUND * mean * length;

}

// The light that arrives, by marching the ray from the surface to the eye: a little is lost and a little fog is gained in every step.
function march( dist, density, steps = 4000 ) {

	let color = light( ROCK );

	for ( let k = 0; k < steps; k ++ ) {

		const sigma = density( ( k + 0.5 ) / steps ) * dist / steps;
		color = color.map( ( v, c ) => v + sigma * ( light( FOG )[ c ] - v ) );

	}

	return color;

}

export default function ( d ) {

	const { tl } = d, rock = light( ROCK ), fog = light( FOG );

	const left = DISTANCE.map( ( dist ) => survives( DENSITY * dist ) ), colors = left.map( ( t ) => mix( rock, fog, 1 - t ) );

	// the single blend is what the march gives
	DISTANCE.forEach( ( dist, i ) => {

		const marched = march( dist, () => DENSITY );
		if ( marched.some( ( v, c ) => Math.abs( v - colors[ i ][ c ] ) > 2e-3 ) ) throw new Error( 'fog: the blend is not the Beer-Lambert value.' );

		const height = PEAK / 2, deep = march( Math.hypot( dist, height - EYE ), ( s ) => GROUND * Math.exp( - ( height + ( EYE - height ) * s ) / SCALE ) ), blend = mix( rock, fog, 1 - survives( heightDepth( dist, height ) ) );
		if ( deep.some( ( v, c ) => Math.abs( v - blend[ c ] ) > 2e-3 ) ) throw new Error( 'fog: the height fog is not the Beer-Lambert value.' );

	} );

	if ( left.some( ( t, i ) => i > 0 && t >= left[ i - 1 ] ) || left.at( - 1 ) > 0.25 || left[ 0 ] < 0.75 ) throw new Error( 'fog: the ridges do not fade with distance.' );

	// the ridges: a skyline each, lower and larger as they come nearer
	const skyline = DISTANCE.map( ( _, i ) => {

		const random = rng( 40 + i ), waves = [ 1.3, 2.9, 6.1 ].map( ( f, k ) => ( { f: f * ( 1 + i * 0.25 ), phase: random(), a: 0.5 ** k } ) );

		return Array.from( { length: 61 }, ( _, k ) => {

			const u = k / 60, f = waves.reduce( ( sum, wave ) => sum + wave.a * ( 1 - Math.abs( Math.sin( Math.PI * ( u * wave.f + wave.phase ) ) ) ), 0 ) / 1.75;
			return [ SCENE.x + u * SCENE.w, BASE[ i ] - AMP[ i ] * ( 0.35 + 0.65 * f ) ];

		} );

	} );

	const far = [ 4, 3, 2, 1, 0 ]; // drawn from the farthest
	const ridge = ( i, fill ) => polygon( [ ...skyline[ i ], [ SCENE.x + SCENE.w, 880 ], [ SCENE.x, 880 ]], { fill } );

	// height fog: a ridge is shaded from its peaks to its valley
	const STOPS = 9, shades = DISTANCE.map( ( dist, i ) => `<linearGradient id="hf${ i }" gradientUnits="userSpaceOnUse" x1="0" y1="${ BASE[ i ] - AMP[ i ] }" x2="0" y2="${ BASE[ i ] }">${ Array.from( { length: STOPS }, ( _, k ) => `<stop offset="${ k / ( STOPS - 1 ) }" stop-color="${ css( mix( rock, fog, 1 - survives( heightDepth( dist, PEAK * ( 1 - k / ( STOPS - 1 ) ) ) ) ) ) }" />` ).join( '' ) }</linearGradient>` );

	d.add(
		`<defs><clipPath id="window"><rect x="${ SCENE.x }" y="${ SCENE.y }" width="${ SCENE.w }" height="${ SCENE.h }" rx="14" /></clipPath>${ shades.join( '' ) }</defs>`,
		group( null, [
			rect( SCENE.x, SCENE.y, SCENE.w, SCENE.h, { fill: css( fog ) } ),
			far.map( ( i ) => ridge( i, css( colors[ i ] ) ) ),
			group( 'height', far.map( ( i ) => ridge( i, `url(#hf${ i })` ) ) ),
			group( 'clear', far.map( ( i ) => ridge( i, css( rock ) ) ) ),
		], { 'clip-path': 'url(#window)' } ),
	);

	// under the ridges: what survives, against distance
	const PLOT = { x: 170, w: 780, y: 1140, h: 210, far: 24 }, gx = ( dist ) => PLOT.x + dist / PLOT.far * PLOT.w, gy = ( t ) => PLOT.y - t * PLOT.h;
	const dot = ( x, y, i ) => circle( x, y, 16, { fill: css( colors[ i ] ), stroke: C.ink, sw: 5, cls: 'mark' } );

	d.add(
		group( 'plot', [
			path( `M ${ PLOT.x } ${ PLOT.y - PLOT.h - 10 } V ${ PLOT.y } H ${ PLOT.x + PLOT.w }`, { stroke: C.ink, sw: 5 } ),
			path( 'M ' + Array.from( { length: 61 }, ( _, k ) => `${ gx( k / 60 * PLOT.far ).toFixed( 1 ) } ${ gy( survives( DENSITY * k / 60 * PLOT.far ) ).toFixed( 1 ) }` ).join( ' L ' ), { stroke: C.sun, sw: 8 } ),
			text( PLOT.x - 14, PLOT.y - PLOT.h - 24, 'light left', { size: 36, fill: C.dim } ),
			text( PLOT.x + PLOT.w, PLOT.y + 46, 'distance', { size: 36, fill: C.dim, anchor: 'end' } ),
		] ),
		text( PLOT.x + PLOT.w, PLOT.y - PLOT.h + 50, 'Beer–Lambert', { id: 'law', size: 46, weight: 700, fill: C.sun, anchor: 'end' } ),
		DISTANCE.map( ( dist, i ) => dot( gx( dist ), gy( left[ i ] ), i ) ),
	);

	// the light of a mountain on its way to the eye, through the particles
	const WAY = { x0: 215, x1: 875, y: 1040, cells: 12 }, cell = ( WAY.x1 - WAY.x0 ) / WAY.cells, random = rng( 9 ), ex = 140;
	const dust = Array.from( { length: 60 }, () => [ 190 + random() * 720, 900 + random() * 280 ] );
	const lost = [ 3, 6, 9 ].map( ( k ) => [ WAY.x1 - k * cell, WAY.y ] ), gained = [ 4, 7, 10 ].map( ( k ) => WAY.x0 + ( k + 0.5 ) * cell );

	d.add( group( 'way', [
		group( 'dust', dust.map( ( p ) => circle( ...p, 7, { fill: C.faint } ) ) ),
		path( `M ${ ex - 46 } ${ WAY.y } Q ${ ex } ${ WAY.y - 44 } ${ ex + 46 } ${ WAY.y } Q ${ ex } ${ WAY.y + 44 } ${ ex - 46 } ${ WAY.y } Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
		circle( ex, WAY.y, 14, { fill: C.ink } ),
		polygon( [[ 890, WAY.y + 60 ], [ 940, WAY.y - 70 ], [ 990, WAY.y + 60 ]], { fill: css( rock ), stroke: C.ink, sw: 5 } ),
		group( 'beam', Array.from( { length: WAY.cells }, ( _, k ) => rect( WAY.x0 + k * cell, WAY.y - 28, cell + 0.5, 56, { fill: css( mix( rock, fog, 1 - survives( DENSITY * DISTANCE.at( - 1 ) * ( WAY.cells - k - 0.5 ) / WAY.cells ) ) ) } ) ) ),
		group( 'lost', [
			lost.map( ( [ x, y ] ) => path( `M ${ x - 16 } ${ y - 16 } l 32 32 m 0 -32 l -32 32`, { stroke: C.warn, sw: 8 } ) ),
			text( 870, WAY.y + 130, 'blocked', { size: 42, weight: 700, fill: C.warn, anchor: 'end' } ),
		] ),
		group( 'gained', [
			gained.map( ( x ) => arrow( x + 40, WAY.y - 130, x, WAY.y - 38, { stroke: css( fog ), sw: 7, head: 22 } ) ),
			text( 215, WAY.y - 110, 'sky light', { size: 42, weight: 700, fill: css( fog ) } ),
		] ),
	] ) );

	// the blend: from the rock to the fog, and where each ridge is on it
	const BAR = { x: 170, w: 780, y: 1000, h: 76, cells: 26 };

	d.add( group( 'bar', [
		Array.from( { length: BAR.cells }, ( _, k ) => rect( BAR.x + k * BAR.w / BAR.cells, BAR.y, BAR.w / BAR.cells + 0.5, BAR.h, { fill: css( mix( rock, fog, k / ( BAR.cells - 1 ) ) ) } ) ),
		rect( BAR.x - 3, BAR.y - 3, BAR.w + 6, BAR.h + 6, { stroke: C.ink, sw: 5, rx: 6 } ),
		text( BAR.x, BAR.y + BAR.h + 54, 'surface', { id: 'from', size: 42, weight: 700 } ),
		text( BAR.x + BAR.w, BAR.y + BAR.h + 54, 'fog', { id: 'to', size: 42, weight: 700, anchor: 'end' } ),
		text( BAR.x + BAR.w / 2, BAR.y + BAR.h + 54, '1 − light left', { id: 'by', size: 38, fill: C.dim, anchor: 'middle' } ),
		left.map( ( t, i ) => group( null, [ line( BAR.x + ( 1 - t ) * BAR.w, BAR.y - 44, BAR.x + ( 1 - t ) * BAR.w, BAR.y + BAR.h, { stroke: C.ink, sw: 5 } ), circle( BAR.x + ( 1 - t ) * BAR.w, BAR.y - 50, 16, { fill: css( colors[ i ] ), stroke: C.ink, sw: 5 } ) ], { cls: 'pin' } ) ),
	] ) );

	// the density of a fog that thins with height
	const THIN = { x: 190, w: 300, y: 1150, h: 220 };

	d.add( group( 'thins', [
		path( `M ${ THIN.x } ${ THIN.y - THIN.h - 10 } V ${ THIN.y } H ${ THIN.x + THIN.w + 20 }`, { stroke: C.ink, sw: 5 } ),
		path( 'M ' + Array.from( { length: 31 }, ( _, k ) => `${ ( THIN.x + Math.exp( - k / 30 * PEAK / SCALE ) * THIN.w ).toFixed( 1 ) } ${ ( THIN.y - k / 30 * THIN.h ).toFixed( 1 ) }` ).join( ' L ' ), { stroke: C.sun, sw: 8 } ),
		text( THIN.x + 30, THIN.y - THIN.h + 20, 'height', { size: 36, fill: C.dim } ),
		text( THIN.x + THIN.w + 40, THIN.y + 8, 'density', { size: 36, fill: C.dim } ),
		text( 950, THIN.y - THIN.h / 2, 'height fog', { id: 'named', size: 54, weight: 700, fill: C.sun, anchor: 'end' } ),
	] ) );

	const air = d.cue( 'Air is full' ), survive = d.cue( 'The fraction that survives' ), blend = d.cue( 'So fog is a single blend' ), thick = d.cue( 'Make density thicker' ), simple = d.cue( 'Simple maths' ), home = d.cue( 'have depth' );
	const fade = ( selector, opacity, at ) => tl.to( selector, { opacity, duration: 0.3 }, at );

	tl.set( '#height, #clear, #way, #beam, #lost, #gained, #bar, #from, #to, #by, .pin, #thins, #named', { opacity: 0 }, 0 );

	// particles, and what they do to the light of a mountain
	fade( '#plot, #law, .mark', 0, air - 0.3 ); fade( '#way', 1, air );
	fade( '#beam', 1, d.cue( 'Over a long distance' ) ); fade( '#lost', 1, d.cue( 'they block some' ) ); fade( '#gained', 1, d.cue( 'and scatter in light' ) );

	// what survives
	fade( '#way', 0, survive - 0.3 ); fade( '#plot', 1, survive );
	tl.to( '.mark', { opacity: 1, duration: 0.25, stagger: 0.25 }, d.cue( 'falls off exponentially' ) );
	fade( '#law', 1, d.cue( 'That\'s the Beer-Lambert' ) );

	// the blend
	fade( '#plot, #law, .mark', 0, blend - 0.3 ); fade( '#bar', 1, blend );
	fade( '#from', 1, d.cue( 'mix the surface colour' ) ); fade( '#to', 1, d.cue( 'toward the fog colour' ) ); fade( '#by', 1, d.cue( 'by one minus' ) );
	tl.to( '.pin', { opacity: 1, duration: 0.25, stagger: 0.3 }, d.cue( 'by one minus', 0.4 ) );

	// height fog
	fade( '#bar', 0, thick - 0.3 ); fade( '#thins', 1, thick ); tl.to( '#height', { opacity: 1, duration: 0.8 }, thick + 0.3 );
	fade( '#named', 1, d.cue( 'you get height fog' ) );

	// without it, and with it: the first picture
	fade( '#thins', 0, simple - 0.4 ); fade( '#clear', 1, simple - 0.3 );
	tl.set( '#height', { opacity: 0 }, simple + 0.2 );
	tl.to( '#clear', { opacity: 0, duration: 0.6 }, home );
	fade( '#plot, #law', 1, d.end + 0.2 ); tl.to( '.mark', { opacity: 1, duration: 0.25, stagger: 0.1 }, d.end + 0.3 );

}
