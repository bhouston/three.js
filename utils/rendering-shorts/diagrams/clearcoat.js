// A ball of car paint in chunky pixels: a wide, coloured GGX highlight of the paint, and over it the small white GGX
// highlight of the clear coat. Then the paint in cross-section: a base with metallic flakes under a layer of lacquer.
// A ray meets the lacquer, Fresnel's equations split it into a thin mirror reflection and the rest, which Snell's law
// bends down to the base, where it leaves as a wide lobe. Last, a bumpy base under a flat coat, each with its own
// normals. The highlights, the split, the refraction and the lobe are computed, and the claims are checked.
// A real render of such a ball (scenes/clearcoat.js) opens and closes the short, and its coat fades in as it is named.

import { C, AREA, arrow, group, line, path, polygon, rect, text } from '../shared/draw.js';

const IOR = 1.5, INCIDENCE = 40; // lacquer, and the angle of the ray that is drawn
const COAT_ALPHA = 0.12, BASE_ALPHA = 0.45; // the widths of GGX of the two layers
const BALL = { x: 540, y: 800, r: 345, n: 23 };
const PAINT = [ 0.06, 0.42, 0.55 ], FLAKE = [ 0.45, 0.95, 1 ], LIGHT = [ - 0.45, 0.5, 0.74 ];
const TOP = 790, MID = 980, P = [ 430, TOP ], RAY = 440;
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

// GGX over its peak, from the cosine of the angle between the normal and the half vector
const ggx = ( cos, alpha ) => ( alpha * alpha / ( cos * cos * ( alpha * alpha - 1 ) + 1 ) ) ** 2;

// Fresnel's equations for light that is not polarised: the share a surface of the lacquer reflects
function fresnel( deg ) {

	const ci = Math.cos( rad( deg ) ), ct = Math.sqrt( 1 - ( Math.sin( rad( deg ) ) / IOR ) ** 2 );
	return ( ( ( ci - IOR * ct ) / ( ci + IOR * ct ) ) ** 2 + ( ( IOR * ci - ct ) / ( IOR * ci + ct ) ) ** 2 ) / 2;

}

// the two layers at a point of the ball, seen from the front: the paint, and how much of the coat's highlight is over it
function shade( u, v ) {

	const k = Math.hypot( ...LIGHT ), l = LIGHT.map( ( c ) => c / k ), n = [ u, - v, Math.sqrt( Math.max( 0, 1 - u * u - v * v ) ) ];
	const h = [ l[ 0 ], l[ 1 ], l[ 2 ] + 1 ], hk = Math.hypot( ...h ), nh = ( n[ 0 ] * h[ 0 ] + n[ 1 ] * h[ 1 ] + n[ 2 ] * h[ 2 ] ) / hk;
	const nl = Math.max( 0, n[ 0 ] * l[ 0 ] + n[ 1 ] * l[ 1 ] + n[ 2 ] * l[ 2 ] ), lit = nl > 0 ? 1 : 0;
	const base = ggx( nh, BASE_ALPHA ) * lit, coat = ggx( nh, COAT_ALPHA ) * lit;

	return { base, coat, color: PAINT.map( ( c, i ) => Math.min( 1, c * ( 0.14 + 0.8 * nl ) + FLAKE[ i ] * 0.55 * base ) ) };

}

// the ball in pixels, each the mean of the samples of it that are on the ball
function pixels( fill ) {

	const { x, y, r, n } = BALL, size = 2 * r / n, out = [];

	for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) {

		const sum = [ 0, 0, 0, 0 ];
		let count = 0;

		for ( let a = 0; a < 4; a ++ ) for ( let b = 0; b < 4; b ++ ) {

			const u = ( i + ( a + 0.5 ) / 4 ) / n * 2 - 1, v = ( j + ( b + 0.5 ) / 4 ) / n * 2 - 1;
			if ( u * u + v * v >= 1 ) continue;
			fill( shade( u, v ) ).forEach( ( c, k ) => sum[ k ] += c );
			count ++;

		}

		if ( count === 0 || sum[ 3 ] / count < 0.02 ) continue;

		out.push( rect( x - r + i * size - 0.4, y - r + j * size - 0.4, size + 0.8, size + 0.8, { fill: `rgb(${ sum.slice( 0, 3 ).map( ( c ) => Math.round( 255 * ( c / count ) ** ( 1 / 2.2 ) ) ).join( ',' ) })`, 'fill-opacity': + ( sum[ 3 ] / count ).toFixed( 3 ) } ) );

	}

	return out;

}

const percent = ( v ) => Math.round( v * 100 ) + '%';

export default function ( d ) {

	const { tl } = d;

	// what the narration says of the split and of the two highlights
	const reflected = fresnel( INCIDENCE ), inside = Math.asin( Math.sin( rad( INCIDENCE ) ) / IOR );

	if ( reflected < 0.02 || reflected > 0.08 ) throw new Error( 'clearcoat: the coat does not reflect a few percent.' );

	let sharp = 0, wide = 0;

	for ( let j = 0; j < 200; j ++ ) for ( let i = 0; i < 200; i ++ ) {

		const u = ( i + 0.5 ) / 100 - 1, v = ( j + 0.5 ) / 100 - 1;
		if ( u * u + v * v >= 1 ) continue;
		const s = shade( u, v );
		if ( s.coat > 0.5 ) sharp ++;
		if ( s.base > 0.5 ) wide ++;

	}

	if ( sharp === 0 || wide < 6 * sharp ) throw new Error( 'clearcoat: the highlight of the paint is not the wider one.' );

	const { x, y, r } = BALL;

	d.add(
		`<defs><clipPath id="round"><circle cx="${ x }" cy="${ y }" r="${ r }" /></clipPath></defs>`,
		group( 'ball', [
			group( 'ball-base', pixels( ( s ) => [ ...s.color, 1 ] ) ),
			group( 'ball-coat', pixels( ( s ) => [ 1, 1, 1, Math.min( 1, s.coat * 1.4 ) ] ) ),
		], { 'clip-path': 'url(#round)' } ),
	);

	// the cross-section
	const random = mulberry32( 3 ), flakes = [];

	while ( flakes.length < 26 ) {

		const fx = AREA.x + 30 + random() * ( AREA.w - 60 ), fy = MID + 55 + random() * ( AREA.bottom - MID - 80 ), a = ( random() - 0.5 ) * 1.6;
		if ( fx > 620 && fy > 1080 ) continue; // the name of the layer
		flakes.push( line( fx - Math.cos( a ) * 20, fy - Math.sin( a ) * 20, fx + Math.cos( a ) * 20, fy + Math.sin( a ) * 20, { stroke: C.ink, sw: 5, opacity: 0.65 } ) );

	}

	// a bumpy base: its height, and its normal
	const bump = ( bx ) => MID + 24 * Math.sin( bx / 52 ) + 10 * Math.sin( bx / 23 + 1 ), slope = ( bx ) => 24 / 52 * Math.cos( bx / 52 ) + 10 / 23 * Math.cos( bx / 23 + 1 );
	const wavy = Array.from( { length: 91 }, ( _, i ) => [ AREA.x + i * 10, bump( AREA.x + i * 10 ) ] );
	const NORMALS = [ 190, 350, 510, 670, 830 ];

	if ( Math.max( ...NORMALS.map( ( nx ) => Math.abs( slope( nx ) ) ) ) < 0.3 ) throw new Error( 'clearcoat: the normals of the base that are drawn do not show its bumps.' );

	const source = [ P[ 0 ] - Math.sin( rad( INCIDENCE ) ) * RAY, P[ 1 ] - Math.cos( rad( INCIDENCE ) ) * RAY ], tip = [ P[ 0 ] + Math.sin( rad( INCIDENCE ) ) * RAY, source[ 1 ] ];
	const Q = [ P[ 0 ] + ( MID - TOP ) * Math.tan( inside ), MID ];

	// the lobe of the base about its mirror direction, as GGX of the half angle
	const lobe = Array.from( { length: 81 }, ( _, i ) => {

		const a = - 80 + i * 2, reach = 400 * ggx( Math.cos( rad( a ) / 2 - inside / 2 ), BASE_ALPHA );
		return [ Q[ 0 ] + Math.sin( rad( a ) ) * reach, Q[ 1 ] - Math.cos( rad( a ) ) * reach ];

	} );

	d.add( group( 'section', [
		rect( AREA.x, MID + 40, AREA.w, AREA.bottom - MID - 40, { fill: C.bounce, 'fill-opacity': 0.32 } ),
		group( 'flat', [ rect( AREA.x, MID, AREA.w, 40, { fill: C.bounce, 'fill-opacity': 0.32 } ), line( AREA.x, MID, AREA.right, MID, { stroke: C.bounce, sw: 6 } ) ] ),
		group( 'bumpy', [
			polygon( [ ...wavy, [ AREA.right, MID + 40 ], [ AREA.x, MID + 40 ]], { fill: C.bounce, 'fill-opacity': 0.32 } ),
			path( 'M ' + wavy.map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ), { stroke: C.bounce, sw: 6 } ),
		] ),
		flakes,
		text( AREA.right - 20, 1160, 'paint', { id: 'paint-name', size: 48, weight: 700, anchor: 'end' } ),
		group( 'coat', [
			rect( AREA.x, TOP, AREA.w, AREA.bottom - TOP, { fill: C.ink, 'fill-opacity': 0.1 } ),
			line( AREA.x, TOP, AREA.right, TOP, { stroke: C.ink, sw: 6 } ),
			text( AREA.right - 20, TOP + 105, 'clear coat', { id: 'coat-name', size: 48, weight: 700, anchor: 'end' } ),
		] ),
		polygon( lobe, { id: 'lobe', fill: C.bounce, 'fill-opacity': 0.35, stroke: C.bounce, sw: 6, 'stroke-linejoin': 'round' } ),
		group( 'in', [ arrow( ...source, P[ 0 ] - Math.sin( rad( INCIDENCE ) ) * 10, P[ 1 ] - Math.cos( rad( INCIDENCE ) ) * 10, { stroke: C.ink, sw: 9, head: 30 } ) ] ),
		group( 'sharp', [
			arrow( ...P, ...tip, { stroke: C.sun, sw: 4 + 18 * reflected, head: 26 } ),
			text( tip[ 0 ] + 24, tip[ 1 ] + 60, percent( reflected ), { size: 64, weight: 900, fill: C.sun } ),
		] ),
		group( 'rest', [
			arrow( ...P, Q[ 0 ] - Math.sin( inside ) * 8, Q[ 1 ] - Math.cos( inside ) * 8, { stroke: C.ink, sw: 4 + 5 * ( 1 - reflected ), head: 28 } ),
			text( P[ 0 ] - 30, TOP + 110, percent( 1 - reflected ), { size: 64, weight: 900, anchor: 'end' } ),
		] ),
		group( 'coat-normals', NORMALS.map( ( nx ) => arrow( nx, TOP, nx, TOP - 150, { stroke: C.sun, sw: 8, head: 28 } ) ) ),
		group( 'base-normals', NORMALS.map( ( nx ) => {

			const k = Math.hypot( slope( nx ), 1 );
			return arrow( nx, bump( nx ), nx + slope( nx ) / k * 130, bump( nx ) - 130 / k, { stroke: C.bounce, sw: 8, head: 28 } );

		} ) ),
		text( AREA.x, TOP - 200, 'coat normals', { id: 'coat-normals-name', size: 48, weight: 700, fill: C.sun } ),
		group( 'base-normals-name', [ rect( 640, 1102, 350, 78, { fill: C.ground, rx: 10 } ), text( AREA.right - 24, 1158, 'base normals', { size: 48, weight: 700, anchor: 'end', fill: C.bounce } ) ] ),
	] ) );

	d.add(
		text( AREA.cx, 1180, 'paint only', { id: 'bare', size: 52, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( AREA.cx, 1180, 'with clear coat', { id: 'coated', size: 52, weight: 700, anchor: 'middle', fill: C.sun } ),
	);

	const under = d.cue( 'Underneath' ), top = d.cue( 'On top' ), meets = d.cue( 'Light meets' ), few = d.cue( 'a few percent' ), rest = d.cue( 'and the rest' ), own = d.cue( 'which makes its own' );
	const two = d.cue( 'Two highlights' ), adds = d.cue( 'Clearcoat adds' ), map = d.cue( 'and even its own normal map' ), smooth = d.cue( 'so the coat can stay smooth' );

	tl.set( '#ball, #bare, #coated, #section, #bumpy, #coat, #lobe, #in, #sharp, #rest, #coat-normals, #base-normals, #coat-normals-name, #base-normals-name', { opacity: 0 }, 0 );

	// the render of the ball, then the two materials
	d.video( 'clearcoat', { at: 0, duration: under - 0.05, rect: CLIP } );
	tl.to( '#section', { opacity: 1, duration: 0.3 }, under );
	tl.to( '#coat', { opacity: 1, duration: 0.4 }, top );

	// the ray and its two parts
	tl.to( '#in', { opacity: 1, duration: 0.3 }, meets );
	tl.to( '#sharp', { opacity: 1, duration: 0.3 }, few );
	tl.to( '#rest', { opacity: 1, duration: 0.3 }, rest );
	tl.fromTo( '#lobe', { opacity: 0, scale: 0.3, svgOrigin: `${ f( Q[ 0 ] ) } ${ Q[ 1 ] }` }, { opacity: 1, scale: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, own );

	// the two highlights on the ball: the paint's, then the coat's over it
	tl.to( '#section', { opacity: 0, duration: 0.3 }, two - 0.3 );
	tl.set( '#ball-coat', { opacity: 0 }, two - 0.05 );
	tl.to( '#ball', { opacity: 1, duration: 0.3 }, two );
	tl.to( '#ball-coat', { opacity: 1, duration: 0.3 }, d.cue( 'stacked' ) );

	// the render: the paint alone, then the coat over it
	const second = d.cue( 'that second layer' );

	d.video( 'clearcoat-toggle', { at: adds, duration: map - adds, rect: CLIP } );
	tl.to( '#ball', { opacity: 0, duration: 0.25 }, adds );
	tl.to( '#bare', { opacity: 1, duration: 0.25 }, adds );
	tl.to( '#bare', { opacity: 0, duration: 0.25 }, second - 0.25 );
	tl.to( '#coated', { opacity: 1, duration: 0.25 }, second );
	tl.to( '#coated', { opacity: 0, duration: 0.25 }, map - 0.25 );

	// a flat coat over a bumpy base
	tl.set( '#in, #sharp, #rest, #lobe, #flat, #paint-name, #coat-name', { opacity: 0 }, map - 0.05 );
	tl.set( '#bumpy', { opacity: 1 }, map - 0.05 );
	tl.to( '#section', { opacity: 1, duration: 0.3 }, map );
	tl.to( '#coat-normals, #coat-normals-name', { opacity: 1, duration: 0.3 }, smooth );
	tl.to( '#base-normals, #base-normals-name', { opacity: 1, duration: 0.3 }, d.cue( 'over a bumpy base' ) );

	// back to the first picture
	tl.to( '#section', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	d.video( 'clearcoat-loop', { at: d.end - 0.2, duration: d.duration - d.end + 0.2, rect: CLIP } );

}
