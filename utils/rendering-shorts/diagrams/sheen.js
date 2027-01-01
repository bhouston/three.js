// A ball of velvet in chunky pixels, lit from where the eye is: its sheen is the Charlie distribution (an inverted
// Gaussian of the angle to the half vector), dark in the middle and bright at the rim. Beside it a glossy ball, whose
// GGX highlight is in the middle. Then cloth from the side: a curved surface with fibres standing on it, and view rays
// coming straight down. Each ray is cast against the fibres: in the middle it passes between them to the surface, at
// the edges it meets a fibre from the side. Last, the two lobes plotted against the view angle. The shading, the rays
// and the curves are computed, and the claims of the narration are checked. A real render of velvet (scenes/sheen.js)
// opens and closes the short, and its sheen fades in when the rim is said to light up.

import { C, AREA, circle, group, line, path, rect, text } from '../shared/draw.js';

const SHEEN_ALPHA = 0.3, GLOSS_ALPHA = 0.25; // the widths of the Charlie and the GGX distribution
const BALL = { x: 540, y: 790, r: 335, n: 21 };
const VELVET = [ 0.3, 0.02, 0.09 ], FUZZ = [ 1, 0.5, 0.66 ], PLASTIC = [ 0.2, 0.24, 0.32 ];
const O = [ 540, 1270 ], R = 400, FIBRE = 45, STEP = 4, LAST = 76; // the cloth: a circle, the length of a fibre, the degrees between fibres
const RAYS = [ - 385, - 315, - 245, - 175, - 105, - 35, 35, 105, 175, 245, 315, 385 ], FROM = 470;
const PLOT = { x0: 170, x1: 950, y0: 1060, y1: 560 };
const CLIP = [ 140, 440, 800, 680 ]; // where the renders are

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

// The Charlie sheen of a surface lit from where the eye is, by the cosine of the view angle: the distribution, the
// visibility of Neubelt and Pettineo, and the cosine of the light. It is over its largest value, which is near grazing.
const charlie = ( c ) => ( 2 + 1 / SHEEN_ALPHA ) * ( 1 - c * c ) ** ( 0.5 / SHEEN_ALPHA ) / ( 2 * Math.PI ) / ( 4 * ( 2 - c ) );
const PEAK = Math.max( ...Array.from( { length: 901 }, ( _, i ) => charlie( Math.cos( rad( i / 10 ) ) ) ) );
const sheen = ( cos ) => charlie( cos ) / PEAK;

// GGX lit from where the eye is, over its peak
const gloss = ( cos ) => ( GLOSS_ALPHA ** 2 / ( cos * cos * ( GLOSS_ALPHA ** 2 - 1 ) + 1 ) ) ** 2;

// a ball in pixels, each the mean of the samples of it that are on the ball. `shade` is of the cosine of the view angle
function pixels( shade ) {

	const { x, y, r, n } = BALL, size = 2 * r / n, out = [];

	for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) {

		const sum = [ 0, 0, 0 ];
		let count = 0;

		for ( let a = 0; a < 4; a ++ ) for ( let b = 0; b < 4; b ++ ) {

			const u = ( i + ( a + 0.5 ) / 4 ) / n * 2 - 1, v = ( j + ( b + 0.5 ) / 4 ) / n * 2 - 1;
			if ( u * u + v * v >= 1 ) continue;
			shade( Math.sqrt( 1 - u * u - v * v ) ).forEach( ( c, k ) => sum[ k ] += c );
			count ++;

		}

		if ( count > 0 ) out.push( rect( x - r + i * size - 0.4, y - r + j * size - 0.4, size + 0.8, size + 0.8, { fill: `rgb(${ sum.map( ( c ) => Math.round( 255 * Math.min( 1, c / count ) ** ( 1 / 2.2 ) ) ).join( ',' ) })` } ) );

	}

	return out;

}

// where a ray going straight down at x first meets the cloth: a fibre, or the surface between them
function cast( x ) {

	let hit = { y: O[ 1 ] - Math.sqrt( R * R - ( x - O[ 0 ] ) ** 2 ), fibre: null };

	for ( let a = - LAST; a <= LAST; a += STEP ) {

		const x0 = O[ 0 ] + R * Math.sin( rad( a ) ), x1 = O[ 0 ] + ( R + FIBRE ) * Math.sin( rad( a ) );
		if ( ( x - x0 ) * ( x - x1 ) > 0 || x0 === x1 ) continue;

		const k = ( x - x0 ) / ( x1 - x0 ), y = O[ 1 ] - ( R + k * FIBRE ) * Math.cos( rad( a ) );
		if ( y < hit.y ) hit = { y, fibre: a };

	}

	return hit;

}

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the two lobes
	if ( sheen( 1 ) > 0.05 || sheen( Math.cos( rad( 80 ) ) ) < 0.5 ) throw new Error( 'sheen: the sheen is not dark straight on and bright at grazing angles.' );
	if ( gloss( 1 ) !== 1 || gloss( Math.cos( rad( 45 ) ) ) > 0.1 ) throw new Error( 'sheen: the gloss is not brightest in the mirror direction.' );
	for ( let a = 1; a <= 70; a ++ ) if ( sheen( Math.cos( rad( a ) ) ) < sheen( Math.cos( rad( a - 1 ) ) ) ) throw new Error( 'sheen: the sheen does not grow toward the edge.' );

	// and of the rays
	const hits = RAYS.map( ( dx ) => ( { x: O[ 0 ] + dx, dx, ...cast( O[ 0 ] + dx ) } ) ), mid = hits.filter( ( h ) => Math.abs( h.dx ) < 120 ), side = hits.filter( ( h ) => Math.abs( h.dx ) > 120 );

	if ( mid.some( ( h ) => h.fibre !== null ) ) throw new Error( 'sheen: a ray in the middle does not pass between the fibres.' );
	if ( side.some( ( h ) => h.fibre === null ) ) throw new Error( 'sheen: a ray at the edge misses the fibres.' );

	const { x, y, r } = BALL;

	d.add(
		`<defs><clipPath id="round"><circle cx="${ x }" cy="${ y }" r="${ r }" /></clipPath></defs>`,
		group( 'balls', [
			group( 'gloss', pixels( ( cos ) => PLASTIC.map( ( c ) => c * ( 0.25 + 0.75 * cos ) + gloss( cos ) ) ) ),
			group( 'velvet', pixels( ( cos ) => VELVET.map( ( c, i ) => c * ( 0.3 + 0.7 * cos ) + FUZZ[ i ] * 0.8 * sheen( cos ) ) ) ),
		], { 'clip-path': 'url(#round)' } ),
		text( AREA.cx, 1190, 'sheen', { id: 'name', size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	// the cloth from the side
	const lit = new Set( side.map( ( h ) => h.fibre ) ), fibres = [], bright = [];

	for ( let a = - LAST; a <= LAST; a += STEP ) {

		const ends = [ R, R + FIBRE ].flatMap( ( k ) => [ O[ 0 ] + k * Math.sin( rad( a ) ), O[ 1 ] - k * Math.cos( rad( a ) ) ] );
		fibres.push( line( ...ends, { stroke: C.dim, sw: 5 } ) );
		if ( lit.has( a ) ) bright.push( line( ...ends, { stroke: C.sun, sw: 7 } ) );

	}

	const ray = ( h ) => [ line( h.x, FROM, h.x, h.y - 16, { stroke: C.ink, sw: 4, opacity: 0.7 } ), path( `M ${ h.x - 12 } ${ f( h.y - 34 ) } L ${ h.x } ${ f( h.y - 14 ) } L ${ h.x + 12 } ${ f( h.y - 34 ) }`, { stroke: C.ink, sw: 4, opacity: 0.7 } ) ];

	d.add( group( 'cloth', [
		circle( ...O, R, { fill: C.panel, stroke: C.ink, sw: 6, 'clip-path': 'url(#above)' } ),
		`<defs><clipPath id="above"><rect x="0" y="0" width="1080" height="${ AREA.bottom }" /></clipPath></defs>`,
		fibres,
		group( 'mid', [ mid.map( ray ), mid.map( ( h ) => circle( h.x, h.y, 12, { fill: C.ground, stroke: C.ink, sw: 4 } ) ) ] ),
		text( O[ 0 ], 1010, 'dark', { id: 'dark', size: 56, weight: 700, anchor: 'middle', fill: C.dim } ),
		group( 'side', side.map( ray ) ),
		group( 'catch', [ bright, side.map( ( h ) => circle( h.x, h.y, 13, { fill: C.sun } ) ), text( 310, 1160, 'bright', { size: 56, weight: 700, anchor: 'middle', fill: C.sun } ), text( 770, 1160, 'bright', { size: 56, weight: 700, anchor: 'middle', fill: C.sun } ) ] ),
	] ) );

	// the two lobes against the view angle
	const px = ( a ) => PLOT.x0 + a / 90 * ( PLOT.x1 - PLOT.x0 ), py = ( v ) => PLOT.y0 + v * ( PLOT.y1 - PLOT.y0 );
	const curve = ( fn ) => Array.from( { length: 91 }, ( _, a ) => `${ a === 0 ? 'M' : 'L' } ${ f( px( a ) ) } ${ f( py( fn( Math.cos( rad( a ) ) ) ) ) }` ).join( ' ' );

	d.add( group( 'plot', [
		rect( AREA.x, PLOT.y1 - 70, AREA.w, PLOT.y0 - PLOT.y1 + 190, { fill: C.ground, rx: 14 } ),
		path( `M ${ PLOT.x0 } ${ PLOT.y1 - 20 } V ${ PLOT.y0 } H ${ PLOT.x1 + 20 }`, { stroke: C.dim, sw: 5 } ),
		text( PLOT.x0 - 50, PLOT.y0 + 64, 'straight on', { size: 42, fill: C.dim } ),
		text( PLOT.x1 + 20, PLOT.y0 + 64, 'grazing', { size: 42, fill: C.dim, anchor: 'end' } ),
		path( curve( sheen ), { id: 'sheen-curve', stroke: C.sun, sw: 10, draw: true } ),
		text( px( 66 ), py( sheen( Math.cos( rad( 66 ) ) ) ) - 30, 'sheen', { id: 'sheen-name', size: 52, weight: 700, fill: C.sun, anchor: 'end' } ),
		path( curve( gloss ), { id: 'gloss-curve', stroke: C.bounce, sw: 10, draw: true } ),
		text( px( 16 ), py( 0.72 ), 'mirror', { id: 'gloss-name', size: 52, weight: 700, fill: C.bounce } ),
	] ) );

	const most = d.cue( 'Most surfaces' ), differs = d.cue( 'Cloth is different' ), covered = d.cue( 'It is covered' ), straight = d.cue( 'Looking straight on' ), edges = d.cue( 'Toward the edges' );
	const rim = d.cue( 'So the rim' ), grazing = d.cue( 'which is bright at grazing' ), mirror = d.cue( 'instead of in the mirror' );

	tl.set( '#balls, #velvet, #name, #cloth, #mid, #dark, #side, #catch, #plot, #sheen-name, #gloss-name', { opacity: 0 }, 0 );

	// the render of velvet, then a glossy ball, for a moment
	d.video( 'sheen', { at: 0, duration: most - 0.05, rect: CLIP } );
	tl.to( '#balls', { opacity: 1, duration: 0.3 }, most - 0.3 );
	tl.to( '#velvet', { opacity: 1, duration: 0.3 }, differs );

	// the fibres, and what a ray meets
	tl.to( '#balls', { opacity: 0, duration: 0.3 }, covered - 0.3 );
	tl.to( '#cloth', { opacity: 1, duration: 0.3 }, covered );
	tl.to( '#mid', { opacity: 1, duration: 0.3 }, straight );
	tl.to( '#dark', { opacity: 1, duration: 0.3 }, d.cue( 'and it looks dark' ) );
	tl.to( '#side', { opacity: 1, duration: 0.3 }, edges );
	tl.to( '#catch', { opacity: 1, duration: 0.3 }, d.cue( 'each one catches' ) );

	// the rim of the ball, in the render: without the sheen, then with it
	tl.to( '#cloth', { opacity: 0, duration: 0.3 }, rim - 0.3 );
	d.video( 'sheen-toggle', { at: rim, duration: grazing - 0.3 - rim, rect: CLIP } );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'sheen:' ) );

	// the lobes
	tl.to( '#name', { opacity: 0, duration: 0.3 }, grazing - 0.3 );
	tl.to( '#plot', { opacity: 1, duration: 0.3 }, grazing - 0.1 );
	tl.draw( '#sheen-curve', grazing, { duration: 1 } );
	tl.to( '#sheen-name', { opacity: 1, duration: 0.3 }, grazing + 0.8 );
	tl.draw( '#gloss-curve', mirror, { duration: 0.8 } );
	tl.to( '#gloss-name', { opacity: 1, duration: 0.3 }, mirror + 0.6 );

	// back to the first picture
	tl.to( '#plot', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	d.video( 'sheen-loop', { at: d.end - 0.2, duration: d.duration - d.end + 0.2, rect: CLIP } );

}
