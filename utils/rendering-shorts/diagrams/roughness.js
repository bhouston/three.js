// A surface from the side, zoomed in until it is a row of small mirrors. Their slopes are drawn by a seeded generator
// from the GGX distribution of slopes, whose width is the roughness squared. Parallel rays come in and each reflects
// about the normal of its own facet. Above the surface, the directions that the light of many such facets leaves in, as
// a polar histogram: one spike when the surface is smooth, a wide lobe when it is rough, and the curve that GGX
// predicts for it. The reflections and the histogram are computed, and the histogram is checked against GGX.
// When the slider is run again, a rendered metal sphere of the same three roughnesses takes the place of the histogram (scenes/roughness.js).

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const ROUGHNESS = [ 0.1, 0.4, 0.7 ], HERO = 2; // the three places of the slider. The width of GGX, alpha, is the roughness squared
const INCIDENCE = 25, D = [ Math.sin( INCIDENCE * Math.PI / 180 ), Math.cos( INCIDENCE * Math.PI / 180 ) ]; // the direction the light travels in (y is down)
const BASE = 1010, PITCH = 100, SPAN = 38, FIRST = 140, DRAWN = 9, LIT = [ 1, 2, 3, 4, 5, 6, 7 ]; // the facets that are drawn, and those a ray is drawn to
const MANY = 4000, BIN = 10, SEED = 2; // the facets of the histogram, the width of its bins in degrees
const O = [ 470, 770 ], R = 300, RAY = 210;

const rad = ( deg ) => deg * Math.PI / 180, f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// GGX in one dimension: the share of facets with a slope below `slope`, and the slope that a share `u` of them is below
const below = ( slope, alpha ) => 0.5 * ( 1 + slope / Math.hypot( alpha, slope ) );
const slopeAt = ( u, alpha ) => alpha * ( 2 * u - 1 ) / Math.sqrt( 1 - ( 2 * u - 1 ) ** 2 );

// the direction a facet of a slope reflects the light in, and its angle from the vertical, to the right
function reflect( slope ) {

	const length = Math.hypot( slope, 1 ), n = [ - slope / length, - 1 / length ], k = 2 * ( D[ 0 ] * n[ 0 ] + D[ 1 ] * n[ 1 ] );
	const out = [ D[ 0 ] - k * n[ 0 ], D[ 1 ] - k * n[ 1 ] ];

	return { out, n, angle: Math.atan2( out[ 0 ], - out[ 1 ] ) * 180 / Math.PI };

}

// the share of the light that GGX sends between two angles
const share = ( from, to, alpha ) => below( Math.tan( rad( ( INCIDENCE - from ) / 2 ) ), alpha ) - below( Math.tan( rad( ( INCIDENCE - to ) / 2 ) ), alpha );

const polar = ( deg, r ) => [ O[ 0 ] + Math.sin( rad( deg ) ) * r, O[ 1 ] - Math.cos( rad( deg ) ) * r ];

export default function ( d ) {

	const { tl } = d;

	// the same facets at every roughness: only the width of their slopes changes
	const random = mulberry32( SEED ), us = Array.from( { length: MANY }, random );

	const states = ROUGHNESS.map( ( roughness ) => {

		const alpha = roughness ** 2, slopes = us.map( ( u ) => slopeAt( u, alpha ) ), bins = Array( 180 / BIN ).fill( 0 );

		for ( const slope of slopes ) {

			const { angle } = reflect( slope );
			if ( angle > - 90 && angle < 90 ) bins[ Math.floor( ( angle + 90 ) / BIN ) ] ++; // light sent below the horizon meets the surface again: it is left out

		}

		const expected = bins.map( ( _, i ) => share( - 90 + i * BIN, - 90 + ( i + 1 ) * BIN, alpha ) );
		if ( bins.some( ( count, i ) => Math.abs( count / MANY - expected[ i ] ) > 0.02 ) ) throw new Error( 'roughness: the facets are not spread as GGX says.' );

		const lit = LIT.map( ( i ) => reflect( slopes[ i ] ).angle );

		return { roughness, alpha, slopes, bins, lit, spread: Math.max( ...lit ) - Math.min( ...lit ), widest: Math.max( ...bins ) / MANY };

	} );

	// what the narration says of them
	if ( states[ 0 ].spread > 4 || states[ 0 ].widest < 0.9 ) throw new Error( 'roughness: the facets of the smooth surface do not agree.' );
	if ( states[ HERO ].spread < 40 || states[ HERO ].widest > 0.5 ) throw new Error( 'roughness: the facets of the rough surface do not disagree.' );
	if ( states.some( ( s, i ) => i > 0 && s.spread <= states[ i - 1 ].spread ) ) throw new Error( 'roughness: more roughness is not more disagreement.' );

	const state = ( s, index ) => {

		const centre = ( i ) => FIRST + i * PITCH, ends = ( i ) => [[ centre( i ) - SPAN, BASE + s.slopes[ i ] * SPAN ], [ centre( i ) + SPAN, BASE - s.slopes[ i ] * SPAN ]];
		const profile = [[ AREA.x, BASE ], ...Array.from( { length: DRAWN }, ( _, i ) => ends( i ) ).flat(), [ AREA.right, BASE ]];

		const rays = LIT.map( ( i ) => {

			const { out, n } = reflect( s.slopes[ i ] ), at = [ centre( i ), BASE ], tip = [ at[ 0 ] + out[ 0 ] * RAY, at[ 1 ] + out[ 1 ] * RAY ];

			if ( out[ 1 ] > - 0.15 || tip[ 0 ] > AREA.right || tip[ 0 ] < AREA.x ) throw new Error( 'roughness: a ray that is drawn leaves the frame.' );

			return [
				line( at[ 0 ] - D[ 0 ] * RAY, at[ 1 ] - D[ 1 ] * RAY, at[ 0 ] - D[ 0 ] * 8, at[ 1 ] - D[ 1 ] * 8, { stroke: C.ink, sw: 5, opacity: 0.55 } ),
				line( ...at, at[ 0 ] + n[ 0 ] * 70, at[ 1 ] + n[ 1 ] * 70, { stroke: C.bounce, sw: 5, dash: '9 8' } ),
				arrow( ...at, ...tip, { stroke: C.sun, sw: 7, head: 24 } ),
			];

		} );

		const max = Math.max( ...s.bins ), wedges = s.bins.map( ( count, i ) => count / max < 0.02 ? '' : polygon( [ O, ...[ 0, 0.25, 0.5, 0.75, 1 ].map( ( k ) => polar( - 90 + ( i + k ) * BIN, R * count / max ) ) ], { fill: C.sun, 'fill-opacity': 0.55, stroke: C.sun, sw: 4, 'stroke-linejoin': 'round' } ) );

		// what GGX predicts for a bin about each angle, on the scale of the histogram
		const curve = 'M ' + Array.from( { length: 171 }, ( _, i ) => - 85 + i ).map( ( a ) => polar( a, Math.min( R * 1.02, R * share( a - BIN / 2, a + BIN / 2, s.alpha ) * MANY / max ) ).map( f ).join( ' ' ) ).join( ' L ' );

		return group( `r${ index }`, [
			group( null, [ polygon( [ ...profile, [ AREA.right, BASE + 90 ], [ AREA.x, BASE + 90 ]], { fill: C.panel } ), path( 'M ' + profile.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ), { stroke: C.faint, sw: 5 } ) ], { cls: 'profile' } ),
			group( null, Array.from( { length: DRAWN }, ( _, i ) => line( ...ends( i )[ 0 ], ...ends( i )[ 1 ], { stroke: C.ink, sw: 8 } ) ), { cls: 'facets' } ),
			group( null, rays, { cls: 'rays' } ),
			group( null, wedges, { cls: 'spread' } ),
			index === HERO ? path( curve, { id: 'ggx', stroke: C.bounce, sw: 7, draw: true } ) : '',
		] );

	};

	const knob = ( roughness ) => 400 + 560 * roughness;

	d.add(
		rect( AREA.x, BASE + 6, AREA.w, 84, { fill: C.panel } ),
		states.map( state ),
		group( 'axes', [ line( O[ 0 ] - R, O[ 1 ], O[ 0 ] + R, O[ 1 ], { stroke: C.dim, sw: 5 } ), text( AREA.x, 500, 'where the', { size: 40, weight: 700, fill: C.dim } ), text( AREA.x, 548, 'light goes', { size: 40, weight: 700, fill: C.dim } ) ] ),
		text( AREA.right, 600, 'GGX', { id: 'ggx-name', size: 60, weight: 700, anchor: 'end', fill: C.bounce } ),
		text( AREA.cx, 760, 'microfacets', { id: 'name', size: 64, weight: 700, anchor: 'middle', fill: C.sun } ),
		text( AREA.x, 1174, 'roughness', { size: 44, weight: 700 } ),
		line( knob( 0 ), 1160, knob( 1 ), 1160, { stroke: C.edge, sw: 12 } ),
		circle( knob( ROUGHNESS[ HERO ] ), 1160, 24, { id: 'knob', fill: C.sun, stroke: C.ground, sw: 5 } ),
	);

	// one roughness is shown at a time, and the slider says which
	let shown = HERO;

	const slide = ( i, at ) => {

		tl.to( '#knob', { attr: { cx: knob( ROUGHNESS[ i ] ) }, duration: 0.3, ease: 'power2.inOut' }, at );
		if ( i === shown ) return;
		tl.to( `#r${ shown }`, { opacity: 0, duration: 0.3 }, at );
		tl.to( `#r${ i }`, { opacity: 1, duration: 0.3 }, at );
		shown = i;

	};

	const zoom = d.cue( 'Zoom far enough' ), mirrors = d.cue( 'tiny mirrors' ), each = d.cue( 'each reflecting' ), smooth = d.cue( 'On a smooth surface' ), rough = d.cue( 'On a rough one' ), disagree = d.cue( 'Roughness is how much' ), formula = d.cue( 'A formula' );

	tl.set( ROUGHNESS.map( ( _, i ) => `#r${ i }` ).filter( ( _, i ) => i !== HERO ).join( ', ' ) + ', #name, #ggx-name', { opacity: 0 }, 0 );

	// the slider
	slide( 0, 0.5 );
	slide( 1, 1.1 );
	slide( HERO, 1.6 );

	// the surface alone, from flat to what it is close up
	tl.to( '.rays, .spread, #axes', { opacity: 0, duration: 0.3 }, zoom - 0.1 );
	tl.fromTo( '.profile, .facets', { scaleY: 0.06, svgOrigin: `${ AREA.cx } ${ BASE }` }, { scaleY: 1, duration: d.cue( 'it is not flat' ) - zoom - 0.3, ease: 'power2.inOut', immediateRender: false }, zoom + 0.25 );
	tl.to( '#name', { opacity: 1, duration: 0.3 }, d.cue( 'microfacets' ) );
	tl.pulse( '.facets', mirrors, { amount: 1.04 } );

	// each reflects in its own direction
	tl.to( '#name', { opacity: 0, duration: 0.3 }, each - 0.3 );
	tl.to( '.rays', { opacity: 1, duration: 0.5 }, each );

	// smooth, then rough
	slide( 0, smooth );
	tl.to( '.spread, #axes', { opacity: 1, duration: 0.4 }, d.cue( 'and you get a sharp' ) );
	slide( 1, rough );
	slide( HERO, d.cue( 'every which way' ) );
	tl.pulse( '.spread', d.cue( 'smears into' ), { amount: 1.05 } );

	// a rendered sphere over the facets, rough as they are, then through the slider with them. scenes/roughness.js starts its slider REAL seconds in
	const REAL = 1.4, real = disagree - REAL;

	d.video( 'roughness', { at: real, duration: formula - real, rect: [ 240, 420, 600, 540 ] } );
	tl.to( '.rays, .spread, #axes', { opacity: 0, duration: 0.25 }, real );
	tl.to( '.spread, #axes', { opacity: 1, duration: 0.25 }, formula - 0.25 );

	// the slider again
	slide( 0, disagree );
	slide( 1, disagree + 0.6 );
	slide( HERO, disagree + 1.2 );

	// GGX
	tl.to( '.rays', { opacity: 0.3, duration: 0.25 }, formula - 0.25 );
	tl.draw( '#ggx', d.cue( 'GGX' ) - 0.2, { duration: 1 } );
	tl.to( '#ggx-name', { opacity: 1, duration: 0.3 }, d.cue( 'GGX' ) );

	// back to the first picture
	tl.to( '#ggx, #ggx-name', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.to( '.rays', { opacity: 1, duration: 0.3 }, d.end - 0.2 );

}
