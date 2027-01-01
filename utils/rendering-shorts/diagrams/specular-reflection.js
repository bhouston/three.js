// A surface from the side, a light and an eye. Diffuse: the light enters, bounces around inside and leaves evenly in
// every direction. Specular: it bounces off the top in the mirror direction, and the eye sees a highlight only on that
// path, so the highlight slides along the surface as the eye moves. On a rough surface the direction is a lobe and the
// highlight is wide. The mirror direction, where the highlight is for each place of the eye, how bright it is off the
// path and how wide it is are computed, with a power of the cosine to the mirror direction as the lobe.

import { C, AREA, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const YS = 1000, P = [ 540, YS ], L = [ 200, 620 ], N = [ 0, - 1 ]; // the surface, the point that is lit, the light, the normal (y is down)
const REACH = 480; // how far the eye is from the point
const SHARP = 90, ROUGH = 6; // the powers of the cosine of the two lobes: a polished surface and a rough one

const rad = ( deg ) => deg * Math.PI / 180;
const unit = ( [ x, y ] ) => [ x / Math.hypot( x, y ), y / Math.hypot( x, y ) ];
const reflect = ( v, n ) => {

	const k = 2 * ( v[ 0 ] * n[ 0 ] + v[ 1 ] * n[ 1 ] ); return [ v[ 0 ] - k * n[ 0 ], v[ 1 ] - k * n[ 1 ] ];

};

const MIRROR = reflect( unit( [ P[ 0 ] - L[ 0 ], P[ 1 ] - L[ 1 ] ] ), N ), ANGLE = Math.atan2( MIRROR[ 0 ], - MIRROR[ 1 ] ) * 180 / Math.PI; // the bounce, and its angle from the normal
const E0 = [ P[ 0 ] + MIRROR[ 0 ] * REACH, P[ 1 ] + MIRROR[ 1 ] * REACH ]; // the eye on the path of the bounce

const onArc = ( deg ) => [ P[ 0 ] + Math.sin( rad( deg ) ) * REACH, P[ 1 ] - Math.cos( rad( deg ) ) * REACH ];
const lobe = ( cos, power ) => Math.max( cos, 0 ) ** power;

// how bright the point x of the surface is to an eye: the lobe, at the angle between the bounce there and the eye
function seen( x, eye, power ) {

	const out = reflect( unit( [ x - L[ 0 ], YS - L[ 1 ] ] ), N ), view = unit( [ eye[ 0 ] - x, eye[ 1 ] - YS ] );
	return lobe( out[ 0 ] * view[ 0 ] + out[ 1 ] * view[ 1 ], power );

}

// where the light is mirrored into the eye: on the line from the light's mirror image to the eye
const highlight = ( eye ) => L[ 0 ] + ( eye[ 0 ] - L[ 0 ] ) * ( YS - L[ 1 ] ) / ( 2 * YS - L[ 1 ] - eye[ 1 ] );

// half the width of the highlight, to half of its brightness
function halfWidth( eye, power ) {

	const centre = highlight( eye );
	let left = 0, right = 0;

	while ( seen( centre - left, eye, power ) > 0.5 ) left ++;
	while ( seen( centre + right, eye, power ) > 0.5 ) right ++;

	return ( left + right ) / 2;

}

// where the bounce from x to the eye is drawn to: short of the eye
function short( x, eye ) {

	const to = unit( [ eye[ 0 ] - x, eye[ 1 ] - YS ] );
	return [ eye[ 0 ] - to[ 0 ] * 66, eye[ 1 ] - to[ 1 ] * 66 ];

}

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

	const { tl } = d;

	// what the narration says of the bounce
	if ( Math.abs( highlight( E0 ) - P[ 0 ] ) > 1e-6 || seen( P[ 0 ], E0, SHARP ) < 0.999 ) throw new Error( 'specular-reflection: the eye is not on the path of the bounce.' );
	if ( E0[ 0 ] + 50 > AREA.right ) throw new Error( 'specular-reflection: the eye is out of the frame.' );

	const SLIDE = [ 600, 930 ].map( ( x ) => [ x, E0[ 1 ] ] ); // the eye moves its head, left and right
	if ( SLIDE.some( ( eye ) => Math.abs( highlight( eye ) - P[ 0 ] ) < 25 || seen( highlight( eye ), eye, SHARP ) < 0.999 ) ) throw new Error( 'specular-reflection: the highlight does not move with the eye.' );

	const narrow = halfWidth( E0, SHARP ), wide = halfWidth( E0, ROUGH );
	if ( wide < 3 * narrow ) throw new Error( 'specular-reflection: the rough highlight is not wide.' );

	// the surface, smooth and rough
	const random = mulberry32( 7 ), jagged = 'M ' + Array.from( { length: 31 }, ( _, i ) => `${ AREA.x + i * 30 } ${ f( YS + ( i % 30 === 0 ? 0 : ( random() - 0.5 ) * 22 ) ) }` ).join( ' L ' );

	d.add(
		`<defs>
			<marker id="tip-in" markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.ink }" /></marker>
			<marker id="tip-out" markerWidth="4" markerHeight="4" refX="3.4" refY="2" orient="auto"><path d="M 0 0 L 4 2 L 0 4 Z" fill="${ C.sun }" /></marker>
			<radialGradient id="glow"><stop offset="0" stop-color="#fff" /><stop offset="0.5" stop-color="${ C.sun }" stop-opacity="0.5" /><stop offset="1" stop-color="${ C.sun }" stop-opacity="0" /></radialGradient>
		</defs>`,
		rect( AREA.x, YS, AREA.w, AREA.bottom - YS, { fill: C.panel } ),
		line( AREA.x, YS, AREA.right, YS, { id: 'smooth', stroke: C.ink, sw: 8 } ),
		path( jagged, { id: 'rough', stroke: C.ink, sw: 8 } ),
	);

	// diffuse: in, around, and out everywhere
	const Q = [ P[ 0 ] + 40, YS ], inside = [ P, [ 512, 1050 ], [ 566, 1082 ], [ 520, 1124 ], [ 600, 1140 ], [ 556, 1070 ], Q ];
	const fan = Array.from( { length: 7 }, ( _, i ) => rad( - 75 + i * 25 ) );

	d.add( group( 'diffuse', [
		path( 'M ' + inside.map( ( p ) => p.join( ' ' ) ).join( ' L ' ), { id: 'inside', stroke: C.bounce, sw: 6, draw: true } ),
		fan.map( ( a ) => group( null, arrow( Q[ 0 ] + Math.sin( a ) * 30, YS - Math.cos( a ) * 30, Q[ 0 ] + Math.sin( a ) * 250, YS - Math.cos( a ) * 250, { stroke: C.bounce, sw: 7, head: 26 } ), { cls: 'out' } ) ),
		circle( ...Q, 20, { fill: C.bounce, cls: 'out' } ),
		text( AREA.x + 30, 1130, 'diffuse', { id: 'diffuse-name', size: 56, weight: 700, fill: C.bounce } ),
	] ) );

	// specular: the lobe of a rough surface, the bounce, the highlight
	const R = 430, shape = Array.from( { length: 91 }, ( _, i ) => { // the lobe, as a polar curve about the point

		const a = rad( - 90 + i * 2 ), r = R * lobe( Math.cos( a - rad( ANGLE ) ), ROUGH );
		return [ P[ 0 ] + Math.sin( a ) * r, P[ 1 ] - Math.cos( a ) * r ];

	} );

	const arc = ( from, to, r, stroke ) => path( `M ${ f( P[ 0 ] + Math.sin( rad( from ) ) * r ) } ${ f( P[ 1 ] - Math.cos( rad( from ) ) * r ) } A ${ r } ${ r } 0 0 1 ${ f( P[ 0 ] + Math.sin( rad( to ) ) * r ) } ${ f( P[ 1 ] - Math.cos( rad( to ) ) * r ) }`, { stroke, sw: 6 } );

	d.add(
		polygon( shape, { id: 'lobe', fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 6, 'stroke-linejoin': 'round' } ),
		group( 'mirror', [ line( ...P, P[ 0 ], P[ 1 ] - 300, { stroke: C.dim, sw: 5, dash: '14 12' } ), arc( - ANGLE, 0, 130, C.ink ), arc( 0, ANGLE, 130, C.sun ) ] ),
		`<line id="in" x1="${ L[ 0 ] }" y1="${ L[ 1 ] }" x2="${ P[ 0 ] }" y2="${ P[ 1 ] }" stroke="${ C.ink }" stroke-width="7" stroke-linecap="round" marker-end="url(#tip-in)" />`,
		`<line id="out" x1="${ P[ 0 ] }" y1="${ P[ 1 ] }" x2="${ f( short( P[ 0 ], E0 )[ 0 ] ) }" y2="${ f( short( P[ 0 ], E0 )[ 1 ] ) }" stroke="${ C.sun }" stroke-width="8" stroke-linecap="round" marker-end="url(#tip-out)" />`,
		`<ellipse id="blob" cx="${ P[ 0 ] }" cy="${ YS }" rx="${ f( narrow * 2 ) }" ry="40" fill="url(#glow)" />`,
		text( AREA.right - 30, 1130, 'specular', { id: 'specular-name', size: 56, weight: 700, anchor: 'end', fill: C.sun } ),
		group( 'light', [
			...Array.from( { length: 8 }, ( _, i ) => line( L[ 0 ] + Math.cos( i * Math.PI / 4 ) * 44, L[ 1 ] + Math.sin( i * Math.PI / 4 ) * 44, L[ 0 ] + Math.cos( i * Math.PI / 4 ) * 62, L[ 1 ] + Math.sin( i * Math.PI / 4 ) * 62, { stroke: C.ink, sw: 7 } ) ),
			circle( ...L, 32, { fill: C.ink } ),
		] ),
		group( 'eye', [
			path( `M ${ f( E0[ 0 ] - 50 ) } ${ f( E0[ 1 ] ) } Q ${ f( E0[ 0 ] ) } ${ f( E0[ 1 ] - 50 ) } ${ f( E0[ 0 ] + 50 ) } ${ f( E0[ 1 ] ) } Q ${ f( E0[ 0 ] ) } ${ f( E0[ 1 ] + 50 ) } ${ f( E0[ 0 ] - 50 ) } ${ f( E0[ 1 ] ) } Z`, { fill: C.ground, stroke: C.ink, sw: 7 } ),
			circle( ...E0, 17, { fill: C.ink } ),
		] ),
	);

	// the eye, along an arc about the point, in steps of 2 degrees: the highlight is as bright as the lobe says
	const sweep = ( stops, start, duration, power ) => {

		const path = [ stops[ 0 ] ];

		for ( let i = 1; i < stops.length; i ++ ) {

			const from = stops[ i - 1 ], to = stops[ i ], steps = Math.ceil( Math.abs( to - from ) / 2 );
			for ( let k = 1; k <= steps; k ++ ) path.push( from + ( to - from ) * k / steps );

		}

		const total = path.slice( 1 ).reduce( ( sum, a, i ) => sum + Math.abs( a - path[ i ] ), 0 ), place = ( a ) => ( { x: onArc( a )[ 0 ] - E0[ 0 ], y: onArc( a )[ 1 ] - E0[ 1 ] } );
		let t = start;

		tl.set( '#eye', place( path[ 0 ] ), start - 0.35 );
		if ( power ) tl.set( '#blob', { opacity: 0 }, start - 0.35 );
		tl.to( '#eye', { opacity: 1, duration: 0.3 }, start - 0.3 );

		for ( let i = 1; i < path.length; i ++ ) {

			const length = duration * Math.abs( path[ i ] - path[ i - 1 ] ) / total;

			tl.to( '#eye', { ...place( path[ i ] ), duration: length, ease: 'none' }, t );
			if ( power ) tl.to( '#blob', { opacity: + lobe( Math.cos( rad( path[ i ] - ANGLE ) ), power ).toFixed( 3 ), duration: length, ease: 'none' }, t );
			t += length;

		}

	};

	// the eye moves its head, and the highlight is where the light is mirrored into it
	const slide = ( start, duration ) => {

		const stops = [ ...SLIDE, E0 ], share = [ 0.35, 0.45, 0.2 ];
		let t = start;

		stops.forEach( ( eye, i ) => {

			const at = highlight( eye ), vars = { duration: duration * share[ i ], ease: 'sine.inOut' };

			tl.to( '#eye', { x: eye[ 0 ] - E0[ 0 ], ...vars }, t );
			tl.to( '#out', { attr: { x1: at, x2: short( at, eye )[ 0 ], y2: short( at, eye )[ 1 ] }, ...vars }, t );
			tl.to( '#in', { attr: { x2: at }, ...vars }, t );
			tl.to( '#blob', { x: at - P[ 0 ], ...vars }, t );
			t += duration * share[ i ];

		} );

	};

	const two = d.cue( 'Some enters' ), rest = d.cue( 'The rest' ), only = d.cue( 'You only see it' ), move = d.cue( 'Move, and' ), rough = d.cue( 'On a rough surface' );

	tl.set( '#rough, #lobe, #mirror, #diffuse-name, #specular-name, .out', { opacity: 0 }, 0 );
	slide( 0.5, 2.4 );

	// diffuse
	tl.to( '#out, #blob, #eye', { opacity: 0, duration: 0.3 }, two - 0.3 );
	tl.draw( '#inside', two + 0.2, { duration: d.cue( 'and comes back out' ) - two - 0.2, ease: 'none' } );
	tl.to( '.out', { opacity: 1, duration: 0.25, stagger: 0.1 }, d.cue( 'and comes back out' ) );
	tl.to( '#diffuse-name', { opacity: 1, duration: 0.3 }, d.cue( 'that is diffuse' ) );
	sweep( [ 12, 56 ], d.cue( 'it looks the same' ), 1.3, 0 );

	// specular
	tl.to( '#eye', { opacity: 0, duration: 0.3 }, rest - 0.3 );
	tl.to( '#diffuse', { opacity: 0.2, duration: 0.3 }, rest );
	tl.to( '#out', { opacity: 1, duration: 0.4 }, d.cue( 'bounces off the top' ) );
	tl.to( '#mirror', { opacity: 1, duration: 0.3 }, d.cue( 'like a mirror' ) );
	tl.to( '#specular-name', { opacity: 1, duration: 0.3 }, d.cue( 'that is specular' ) );

	// only on the path of the bounce
	tl.to( '#diffuse', { opacity: 0, duration: 0.3 }, only - 0.3 );
	sweep( [ 12, 56, ANGLE ], only + 0.2, move - only - 0.4, SHARP );
	tl.to( '#blob', { opacity: 1, duration: 0.1 }, move - 0.15 );
	tl.to( '#mirror, #specular-name', { opacity: 0, duration: 0.3 }, move - 0.3 );
	slide( move + 0.1, rough - move - 0.3 );

	// rough: a lobe, and a wide highlight
	tl.to( '#smooth', { opacity: 0, duration: 0.3 }, rough );
	tl.to( '#rough', { opacity: 1, duration: 0.3 }, rough );
	tl.fromTo( '#lobe', { opacity: 0, scale: 0.3, svgOrigin: `${ P[ 0 ] } ${ P[ 1 ] }` }, { opacity: 1, scale: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, d.cue( 'spreads into' ) );
	tl.to( '#blob', { attr: { rx: wide * 2 }, opacity: 0.85, duration: 0.7, ease: 'power2.out' }, d.cue( 'grows wide', - 0.3 ) );

	// back to the first picture
	tl.to( '#lobe, #rough', { opacity: 0, duration: 0.3 }, d.end - 0.2 );
	tl.to( '#smooth', { opacity: 1, duration: 0.3 }, d.end - 0.2 );
	tl.to( '#blob', { attr: { rx: narrow * 2 }, opacity: 1, duration: 0.4 }, d.end - 0.2 );

}
