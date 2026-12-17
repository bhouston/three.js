// A brushed steel plate from above, lit by a lamp over its middle, in chunky pixels: each is the anisotropic GGX
// distribution at its half vector, narrow along the grooves and wide across them, so the highlight is a streak at a
// right angle to the grooves. Beside it the isotropic lobe of the same peak, a round spot. Then the surface cut along a
// scratch and across the scratches, as rows of facets whose slopes are drawn from GGX of the two widths, each
// reflecting a ray. The highlights, their widths and the reflections are computed, and the claims are checked.
// A real render of such a disc (scenes/anisotropy.js) opens the short, shows the round spot turn into the streak when
// anisotropy is named, and closes the short as the disc turns.

import { C, AREA, arrow, circle, group, line, path, rect, text, textWidth } from '../shared/draw.js';

const AX = 0.1, AY = 0.5; // the widths of GGX along the grooves and across them
const LAMP = 1; // the height of the lamp over the middle of the plate, in radii of the plate
const DISC = { x: 540, y: 780, r: 330, n: 20 };
const STEEL = [ 0.17, 0.2, 0.27 ], GLINT = [ 1, 0.96, 0.88 ];
const INCIDENCE = 15, RAY = 190, FACETS = 6, PITCH = 140, FIRST = 190, SPAN = 52;
const CLIP = [ 140, 440, 800, 680 ]; // where the renders are

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// anisotropic GGX, over its peak: x is along the grooves
const lobe = ( hx, hy, hz, ax, ay ) => 1 / ( ( hx / ax ) ** 2 + ( hy / ay ) ** 2 + hz ** 2 ) ** 2;

// how bright the point ( x, y ) of the plate is, seen from straight above: the lobe at the half vector of the lamp and the eye
function highlight( x, y, ax, ay ) {

	const length = Math.hypot( x, y, LAMP ), l = [ - x / length, - y / length, LAMP / length ];
	const h = [ l[ 0 ], l[ 1 ], l[ 2 ] + 1 ], k = Math.hypot( ...h );

	return lobe( h[ 0 ] / k, h[ 1 ] / k, h[ 2 ] / k, ax, ay );

}

// how far from the middle the highlight falls to half, along a direction
function reach( dx, dy, ax, ay ) {

	let r = 0;
	while ( r < 3 && highlight( dx * r, dy * r, ax, ay ) > 0.5 ) r += 0.002;
	return r;

}

// the plate in pixels, each the mean of the samples of it that are on the plate
function pixels( shade ) {

	const { x, y, r, n } = DISC, size = 2 * r / n, out = [];

	for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) {

		let sum = 0, count = 0;

		for ( let a = 0; a < 4; a ++ ) for ( let b = 0; b < 4; b ++ ) {

			const u = ( i + ( a + 0.5 ) / 4 ) / n * 2 - 1, v = ( j + ( b + 0.5 ) / 4 ) / n * 2 - 1;
			if ( u * u + v * v < 1 ) sum += shade( u, v ), count ++;

		}

		if ( count === 0 ) continue;

		const k = ( sum / count ) ** 0.7, color = STEEL.map( ( s, c ) => Math.round( 255 * ( s + ( GLINT[ c ] - s ) * k ) ) );
		out.push( rect( x - r + i * size - 0.4, y - r + j * size - 0.4, size + 0.8, size + 0.8, { fill: `rgb(${ color.join( ',' ) })` } ) );

	}

	return out;

}

// GGX in one dimension: the slope that a share `u` of the facets is below
const slopeAt = ( u, alpha ) => alpha * ( 2 * u - 1 ) / Math.sqrt( 1 - ( 2 * u - 1 ) ** 2 );

// the angle, from the vertical, that a facet of a slope reflects the light to
const bounce = ( slope ) => INCIDENCE - 2 * Math.atan( slope ) * 180 / Math.PI;

const plate = ( x, y, label, fill, anchor = 'middle' ) => {

	const w = textWidth( label, 40 ) + 44, left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
	return [ rect( left, y - 44, w, 62, { fill: C.ground, 'fill-opacity': 0.88, rx: 10 } ), text( left + w / 2, y, label, { size: 40, weight: 700, anchor: 'middle', fill } ) ];

};

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the highlight
	const along = reach( 1, 0, AX, AY ), across = reach( 0, 1, AX, AY ), mean = Math.sqrt( AX * AY ), round = [ reach( 1, 0, mean, mean ), reach( 0, 1, mean, mean ) ];

	if ( across < 4 * along ) throw new Error( 'anisotropy: the highlight is not a streak across the grooves.' );
	if ( Math.abs( round[ 0 ] - round[ 1 ] ) > 1e-9 ) throw new Error( 'anisotropy: the isotropic highlight is not round.' );
	if ( along * DISC.r * 2 < 30 ) throw new Error( 'anisotropy: the streak is thinner than a pixel.' );

	// the facets of the two cuts: the same shares, the two widths
	const random = mulberry32( 11 ), us = Array.from( { length: FACETS }, () => 0.08 + 0.84 * random() );
	const cuts = [ AX, AY ].map( ( alpha ) => us.map( ( u ) => slopeAt( u, alpha ) ) ), spread = cuts.map( ( slopes ) => Math.max( ...slopes.map( bounce ) ) - Math.min( ...slopes.map( bounce ) ) );

	if ( spread[ 0 ] > 25 || spread[ 1 ] < 3 * spread[ 0 ] ) throw new Error( 'anisotropy: the cut across the scratches is not the rough one.' );

	const { x, y, r } = DISC, lines = mulberry32( 5 );

	const grooves = Array.from( { length: Math.floor( 2 * r / 22 ) }, ( _, i ) => line( x - r, y - r + 11 + i * 22, x + r, y - r + 11 + i * 22, { stroke: '#080b14', sw: 4, opacity: 0.12 + 0.3 * lines(), 'stroke-linecap': 'butt' } ) );

	d.add(
		`<defs><clipPath id="round"><circle cx="${ x }" cy="${ y }" r="${ r }" /></clipPath></defs>`,
		group( 'plate', [
			group( 'spin', [
				group( null, [
					circle( x, y, r, { fill: `rgb(${ STEEL.map( ( s ) => Math.round( 255 * s ) ).join( ',' ) })` } ),
					group( 'aniso', pixels( ( u, v ) => highlight( u, v, AX, AY ) ) ),
					group( 'iso', pixels( ( u, v ) => highlight( u, v, mean, mean ) ) ),
					group( 'grooves', grooves ),
				], { 'clip-path': 'url(#round)' } ),
				group( 'tangent', [ arrow( x - 250, y, x + 250, y, { stroke: C.good, sw: 12, head: 40 } ) ] ),
			] ),
			circle( x, y, r, { fill: 'none', stroke: C.dim, sw: 6 } ),
		] ),
	);

	// the streak and the grooves, at a right angle
	const mx = x + 150, my = y + 190;

	d.add( group( 'marks', [
		line( mx, y - 250, mx, y + 250, { stroke: C.sun, sw: 8 } ),
		line( x - 250, my, x + 250, my, { stroke: C.bounce, sw: 8 } ),
		path( `M ${ mx - 36 } ${ my } V ${ my - 36 } H ${ mx }`, { stroke: C.ink, sw: 5 } ),
		group( 'what', [ plate( mx + 24, y - 150, 'highlight', C.sun, 'start' ), plate( x - 240, my + 70, 'grooves', C.bounce, 'start' ) ] ),
		group( 'two', [ plate( mx + 24, y - 150, 'rough', C.sun, 'start' ), plate( x - 240, my + 70, 'smooth', C.bounce, 'start' ) ] ),
	] ) );

	d.add(
		text( AREA.cx, 1186, 'anisotropy', { id: 'name', size: 60, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( AREA.cx, 1186, 'tangent', { id: 'tangent-name', size: 60, weight: 700, anchor: 'middle', fill: C.good } ),
	);

	// the two cuts
	const cut = ( id, base, slopes, label, word, fill ) => {

		const centre = ( i ) => FIRST + i * PITCH, ends = ( i ) => [[ centre( i ) - SPAN, base + slopes[ i ] * SPAN ], [ centre( i ) + SPAN, base - slopes[ i ] * SPAN ]];
		const profile = [[ AREA.x, base ], ...slopes.flatMap( ( _, i ) => ends( i ) ), [ AREA.right, base ]];

		const rays = slopes.map( ( slope, i ) => {

			const out = rad( bounce( slope ) ), tip = [ centre( i ) + Math.sin( out ) * RAY, base - Math.cos( out ) * RAY ];

			if ( Math.cos( out ) < 0.2 || tip[ 0 ] > AREA.right || tip[ 0 ] < AREA.x ) throw new Error( 'anisotropy: a ray that is drawn leaves the frame.' );

			return [
				line( centre( i ) - Math.sin( rad( INCIDENCE ) ) * RAY, base - Math.cos( rad( INCIDENCE ) ) * RAY, centre( i ) - Math.sin( rad( INCIDENCE ) ) * 8, base - Math.cos( rad( INCIDENCE ) ) * 8, { stroke: C.ink, sw: 5, opacity: 0.5 } ),
				arrow( centre( i ), base, ...tip, { stroke: fill, sw: 7, head: 24 } ),
			];

		} );

		return group( id, [
			path( 'M ' + profile.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ) + ` V ${ base + 60 } H ${ AREA.x } Z`, { fill: C.panel, stroke: C.faint, sw: 5 } ),
			slopes.map( ( _, i ) => line( ...ends( i )[ 0 ], ...ends( i )[ 1 ], { stroke: C.ink, sw: 8 } ) ),
			rays,
			text( AREA.x, base - RAY - 60, [ label + '  ', [ word, fill ]], { size: 48, weight: 700 } ),
		] );

	};

	d.add( cut( 'along', 760, cuts[ 0 ], 'along', 'smooth', C.bounce ), cut( 'across', 1130, cuts[ 1 ], 'across', 'rough', C.sun ) );

	const spot = d.cue( 'not a round spot' ), brushing = d.cue( 'Brushing leaves' ), smooth = d.cue( 'Along a scratch' ), rough = d.cue( 'Across the scratches' ), so = d.cue( 'So the reflection' );
	const right = d.cue( 'stretches at a right angle' ), named = d.cue( 'That is anisotropy' ), needs = d.cue( 'A renderer needs' ), tangent = d.cue( 'a tangent direction' ), same = d.cue( 'Hair, vinyl' );

	tl.set( '#plate, #iso, #marks, #two, #name, #tangent, #tangent-name, #along, #across', { opacity: 0 }, 0 );

	// the render of the streak, then a round spot, for a moment
	d.video( 'anisotropy', { at: 0, duration: spot - 0.05, rect: CLIP } );
	tl.to( '#plate', { opacity: 1, duration: 0.3 }, spot - 0.3 );
	tl.to( '#iso', { opacity: 1, duration: 0.3 }, spot );
	tl.to( '#iso', { opacity: 0, duration: 0.3 }, Math.min( spot + 1.1, brushing - 0.3 ) );

	// the scratches
	tl.to( '#aniso', { opacity: 0.15, duration: 0.4 }, brushing );
	tl.to( '#grooves', { keyframes: [ { y: 10 }, { y: - 10 }, { y: 0 } ], duration: 1.2, ease: 'sine.inOut' }, brushing + 0.4 );

	// the two cuts
	tl.to( '#plate', { opacity: 0, duration: 0.3 }, smooth - 0.3 );
	tl.to( '#along', { opacity: 1, duration: 0.3 }, smooth );
	tl.to( '#across', { opacity: 1, duration: 0.3 }, rough );

	// the streak again, and what it is at a right angle to
	tl.to( '#along, #across', { opacity: 0, duration: 0.3 }, so - 0.3 );
	tl.set( '#aniso', { opacity: 1 }, so - 0.05 );
	tl.to( '#plate', { opacity: 1, duration: 0.3 }, so );
	tl.to( '#marks', { opacity: 1, duration: 0.3 }, right );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, named );

	// the render: one roughness, then two
	d.video( 'anisotropy-toggle', { at: named, duration: needs - named, rect: CLIP } );
	tl.to( '#plate, #marks', { opacity: 0, duration: 0.25 }, named );
	tl.to( '#plate, #marks', { opacity: 1, duration: 0.25 }, needs - 0.25 );

	// two roughnesses and a tangent
	tl.to( '#name', { opacity: 0, duration: 0.3 }, needs );
	tl.to( '#what', { opacity: 0, duration: 0.3 }, d.cue( 'two roughness values' ) - 0.3 );
	tl.to( '#two', { opacity: 1, duration: 0.3 }, d.cue( 'two roughness values' ) );
	tl.to( '#marks', { opacity: 0, duration: 0.3 }, tangent - 0.3 );
	tl.to( '#tangent, #tangent-name', { opacity: 1, duration: 0.3 }, tangent );
	tl.to( '#spin', { rotation: 90, svgOrigin: `${ x } ${ y }`, duration: 1.2, ease: 'power2.inOut' }, d.cue( 'which way the grooves run' ) );

	// back to the first picture: the render of the disc, turning until its grooves run as they did
	d.video( 'anisotropy-loop', { at: same, duration: d.duration - same, rect: CLIP } );
	tl.to( '#plate, #tangent, #tangent-name', { opacity: 0, duration: 0.25 }, same );

}
