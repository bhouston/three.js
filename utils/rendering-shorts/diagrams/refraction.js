// A ray through the surface of water, bent by Snell's law: n1 sin( a1 ) = n2 sin( a2 ). Going in it bends toward the
// normal; going out it bends away, and past the critical angle all of it reflects. Every ray, both products of Snell's law,
// the critical angle and how much reflects (Fresnel, unpolarized) are computed.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';

const P = [ 540, 800 ], LENGTH = 340; // where the ray meets the water, and the length of a ray in pixels
const AIR = 1, WATER = 1.33;
const HERO = 55, INTO = [ 55, 25, 65, 55 ]; // the angles of a ray that enters, from the normal, in degrees
const OUT = 30, TRAPPED = 60, STEP = 2; // a ray that leaves, from this angle in the water to that one

const rad = ( deg ) => deg * Math.PI / 180, deg = ( r ) => r * 180 / Math.PI;
const snell = ( angle, from, to ) => deg( Math.asin( from / to * Math.sin( rad( angle ) ) ) ); // NaN when no ray gets through
const CRITICAL = deg( Math.asin( AIR / WATER ) );
const f = ( v ) => v.toFixed( 1 );

// The end of a ray from P at an angle from the normal: `up` is into the air, `right` is to the right of the normal.
const end = ( angle, up, right, length = LENGTH ) => [ P[ 0 ] + ( right ? 1 : - 1 ) * length * Math.sin( rad( angle ) ), P[ 1 ] + ( up ? - 1 : 1 ) * length * Math.cos( rad( angle ) ) ];

// How much of the light reflects inside the water, at an angle.
function reflectance( angle ) {

	const out = snell( angle, WATER, AIR );

	if ( Number.isNaN( out ) || out >= 90 ) return 1;

	const ci = Math.cos( rad( angle ) ), ct = Math.cos( rad( out ) );

	return ( ( ( WATER * ci - AIR * ct ) / ( WATER * ci + AIR * ct ) ) ** 2 + ( ( WATER * ct - AIR * ci ) / ( WATER * ct + AIR * ci ) ) ** 2 ) / 2;

}

export default function ( d ) {

	const { tl } = d, bent = snell( HERO, AIR, WATER ), sides = [ AIR * Math.sin( rad( HERO ) ), WATER * Math.sin( rad( bent ) ) ];

	if ( Math.abs( sides[ 0 ] - sides[ 1 ] ) > 1e-12 ) throw new Error( 'refraction: the two sides of Snell\'s law do not match.' );
	if ( snell( OUT, WATER, AIR ) <= OUT || ! ( CRITICAL > OUT && CRITICAL < TRAPPED ) || ! Number.isNaN( snell( TRAPPED, WATER, AIR ) ) ) throw new Error( 'refraction: the ray that leaves does not bend away and then reflect.' );

	const seg = ( id, a, b, opts = '' ) => `<line id="${ id }" x1="${ f( a[ 0 ] ) }" y1="${ f( a[ 1 ] ) }" x2="${ f( b[ 0 ] ) }" y2="${ f( b[ 1 ] ) }" stroke="${ C.sun }" stroke-width="10" stroke-linecap="round" ${ opts }/>`;
	const dashed = ( id, a, b, stroke = C.faint ) => `<line id="${ id }" x1="${ f( a[ 0 ] ) }" y1="${ f( a[ 1 ] ) }" x2="${ f( b[ 0 ] ) }" y2="${ f( b[ 1 ] ) }" stroke="${ stroke }" stroke-width="5" stroke-dasharray="6 16" stroke-linecap="round" />`;
	const tip = 'marker-end="url(#tip)"', label = ( x, y, content, opts = {} ) => text( x, y, content, { size: 44, weight: 700, mono: true, ...opts } );
	const arc = ( angle, up, r = 120 ) => {

		const [ x, y ] = end( angle, up, ! up, r ); return path( `M ${ P[ 0 ] } ${ P[ 1 ] + ( up ? - r : r ) } A ${ r } ${ r } 0 0 0 ${ f( x ) } ${ f( y ) }`, { stroke: C.ink, sw: 6 } );

	};

	d.add(
		`<defs><marker id="tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.sun }" /></marker></defs>`,
		rect( 90, P[ 1 ], 900, 400, { fill: C.bounce, opacity: 0.2 } ),
		line( 90, P[ 1 ], 990, P[ 1 ], { stroke: C.ink, sw: 6 } ),
		line( P[ 0 ], P[ 1 ] - 270, P[ 0 ], P[ 1 ] + 270, { stroke: C.dim, sw: 4, dash: '16 12' } ),
		text( 100, P[ 1 ] - 26, `air  n = ${ AIR }`, { size: 40, weight: 700, fill: C.dim } ),
		text( 985, P[ 1 ] + 56, `water  n = ${ WATER }`, { size: 40, weight: 700, fill: C.dim, anchor: 'end' } ),
	);

	// a ray that enters: the first and the last picture
	d.add( group( 'into', [
		dashed( 'straightA', P, end( HERO, false, true ) ),
		seg( 'inA', end( HERO, true, false ), P ),
		seg( 'outA', P, end( bent, false, true ), tip ),
	] ) );

	// Snell's law, on the ray of the first picture
	d.add(
		group( 'arcs', [ arc( HERO, true ), arc( bent, false ) ] ),
		label( 985, 585, `${ AIR } × sin ${ HERO.toFixed( 0 ) }°`, { cls: 'side', anchor: 'end' } ),
		label( 100, 1090, `${ WATER } × sin ${ bent.toFixed( 0 ) }°`, { cls: 'side' } ),
		label( 985, 650, `= ${ sides[ 0 ].toFixed( 2 ) }`, { cls: 'match', anchor: 'end', fill: C.good, size: 52 } ),
		label( 100, 1155, `= ${ sides[ 1 ].toFixed( 2 ) }`, { cls: 'match', fill: C.good, size: 52 } ),
	);

	// a ray that leaves, and the part of it that reflects
	d.add( group( 'outof', [
		dashed( 'critical', P, end( CRITICAL, false, false, 400 ), C.warn ),
		text( 100, 1160, 'critical angle', { id: 'criticalName', size: 40, weight: 700, fill: C.warn } ),
		dashed( 'straightB', P, end( OUT, true, true ) ),
		seg( 'reflB', P, end( OUT, false, true ), tip ),
		seg( 'outB', P, end( snell( OUT, WATER, AIR ), true, true ), tip ),
		seg( 'inB', end( OUT, false, false ), P ),
	] ) );

	d.add( circle( ...end( HERO, true, false ), 18, { id: 'photon', fill: C.ink, stroke: C.ground, sw: 5 } ), circle( ...P, 11, { fill: C.ink } ) );

	const to = ( id, a, b, at, duration ) => tl.to( '#' + id, { attr: { x1: + f( a[ 0 ] ), y1: + f( a[ 1 ] ), x2: + f( b[ 0 ] ), y2: + f( b[ 1 ] ) }, duration, ease: 'none' }, at );

	tl.set( '#arcs, .side, .match, #outof, #photon', { opacity: 0 }, 0 );
	tl.set( '#reflB', { opacity: reflectance( OUT ) }, 0 );
	tl.set( '#outB', { opacity: 1 - reflectance( OUT ) }, 0 );

	// light is slower in the water, by the ratio of the indices
	const speed = d.cue( 'Light changes speed' ), air = 0.75, water = air * WATER / AIR, from = end( HERO, true, false ), last = end( bent, false, true );

	tl.to( '#photon', { opacity: 1, duration: 0.15 }, speed );
	tl.to( '#photon', { x: P[ 0 ] - from[ 0 ], y: P[ 1 ] - from[ 1 ], duration: air, ease: 'none' }, speed + 0.1 );
	tl.to( '#photon', { x: last[ 0 ] - from[ 0 ], y: last[ 1 ] - from[ 1 ], duration: water, ease: 'none' }, speed + 0.1 + air );
	tl.to( '#photon', { opacity: 0, duration: 0.2 }, speed + 0.1 + air + water );
	tl.pulse( '#outA', d.cue( 'that bends it' ), { amount: 1.06 } );

	tl.to( '#arcs', { opacity: 1, duration: 0.3 }, d.cue( 'the sine of the angle' ) );
	tl.to( '.side', { opacity: 1, duration: 0.3, stagger: 0.3 }, d.cue( 'times that side' ) );
	tl.to( '.match', { opacity: 1, duration: 0.3 }, d.cue( 'must match' ) );

	// into the water, at a few angles: always nearer the normal than the straight line
	const going = d.cue( 'Going into' ), coming = d.cue( 'Coming back out' );
	let at = going + 0.2;

	tl.to( '#arcs, .side, .match', { opacity: 0, duration: 0.3 }, going - 0.1 );

	for ( let i = 1; i < INTO.length; i ++ ) {

		const pieces = Math.ceil( Math.abs( INTO[ i ] - INTO[ i - 1 ] ) / 5 ), duration = ( coming - 0.5 - going ) * Math.abs( INTO[ i ] - INTO[ i - 1 ] ) / 80 / pieces;

		for ( let j = 1; j <= pieces; j ++, at += duration ) {

			const angle = INTO[ i - 1 ] + ( INTO[ i ] - INTO[ i - 1 ] ) * j / pieces, inside = snell( angle, AIR, WATER );

			if ( inside >= angle ) throw new Error( 'refraction: a ray into the water does not bend toward the normal.' );

			to( 'inA', end( angle, true, false ), P, at, duration );
			to( 'straightA', P, end( angle, false, true ), at, duration );
			to( 'outA', P, end( inside, false, true ), at, duration );

		}

	}

	// out of the water, at a growing angle
	const past = d.cue( 'And past a critical' ), stop = d.cue( 'all of it reflects' ) + 0.3, angles = [ CRITICAL ];

	for ( let angle = OUT + STEP; angle <= TRAPPED; angle += STEP ) angles.push( angle );

	angles.sort( ( a, b ) => a - b );

	tl.to( '#into', { opacity: 0, duration: 0.3 }, coming - 0.2 );
	tl.to( '#outof', { opacity: 1, duration: 0.3 }, coming );
	tl.set( '#critical, #criticalName', { opacity: 0 }, 0 );
	tl.to( '#critical, #criticalName', { opacity: 1, duration: 0.3 }, past );

	angles.forEach( ( angle, i ) => {

		const before = angles[ i - 1 ] ?? OUT, duration = ( stop - past - 0.2 ) * ( angle - before ) / ( TRAPPED - OUT ), t = past + 0.2 + ( stop - past - 0.2 ) * ( before - OUT ) / ( TRAPPED - OUT );
		const outside = angle < CRITICAL ? snell( angle, WATER, AIR ) : 90, reflects = reflectance( angle );

		if ( angle < CRITICAL && outside <= angle ) throw new Error( 'refraction: a ray out of the water does not bend away from the normal.' );
		if ( angle >= CRITICAL && reflects !== 1 ) throw new Error( 'refraction: past the critical angle not all of the light reflects.' );

		to( 'inB', end( angle, false, false ), P, t, duration );
		to( 'straightB', P, end( angle, true, true ), t, duration );
		to( 'reflB', P, end( angle, false, true ), t, duration );
		to( 'outB', P, end( outside, true, true ), t, duration );
		tl.to( '#reflB', { opacity: + reflects.toFixed( 3 ), duration, ease: 'none' }, t );
		tl.to( '#outB', { opacity: + ( 1 - reflects ).toFixed( 3 ), duration, ease: 'none' }, t );

	} );

	tl.to( '#straightB', { opacity: 0, duration: 0.3 }, stop );
	tl.pulse( '#reflB', d.cue( 'total internal' ), { amount: 1.06 } );

	// back to the first picture
	tl.to( '#outof', { opacity: 0, duration: 0.3 }, d.end - 0.5 );
	tl.to( '#into', { opacity: 1, duration: 0.3 }, d.end - 0.3 );

}
