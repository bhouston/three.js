// Lambert's cosine law from the side: a beam of parallel rays of a fixed width falls on a surface that is tilted through
// several angles. The beam's footprint on the surface is its width over the cosine of the angle between the normal and
// the light, and the surface and the swatch are shaded by that cosine. Then the light scattered from a point, the same
// in every direction, and an eye in two places that sees the same brightness. The footprints, the cosines and the
// shades are computed. Two renders with the Lambert material alone: a tile that turns away from a lamp, after the question
// (scenes/lambert.js), and a statue under a light that circles it, at the end (scenes/lambert-statue.js).

import { C, arrow, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';

const P = [ 400, 900 ], WIDTH = 200, HALF = 300, TOP = 470; // the pivot of the surface, the width of the beam, half the length of the surface, where the beam starts
const ANGLES = [ 0, 30, 45, 60 ], HERO = 3, SCATTER = 1; // the tilts, the one of the first frame and the one the scattering is shown on
const ALBEDO = [ 0.95, 0.8, 0.55 ];

const rad = ( deg ) => deg * Math.PI / 180;
const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const shade = ( light ) => `rgb(${ ALBEDO.map( ( v ) => Math.round( encode( v * light ) * 255 ) ).join( ',' ) })`; // a lit matte surface, as the display shows it

// The surface tilted by `deg`: its direction, its normal, and where the two edges of the beam meet it.
function tilt( deg ) {

	const along = [ Math.cos( rad( deg ) ), Math.sin( rad( deg ) ) ], normal = [ along[ 1 ], - along[ 0 ] ], toLight = [ 0, - 1 ];
	const on = ( s ) => [ P[ 0 ] + along[ 0 ] * s, P[ 1 ] + along[ 1 ] * s ];

	// the rays are vertical: one at x meets the surface where its line does
	const meet = ( x ) => on( ( x - P[ 0 ] ) / along[ 0 ] ), a = meet( P[ 0 ] - WIDTH / 2 ), b = meet( P[ 0 ] + WIDTH / 2 );
	const footprint = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] ), cos = normal[ 0 ] * toLight[ 0 ] + normal[ 1 ] * toLight[ 1 ];

	if ( Math.abs( footprint * cos - WIDTH ) > 1e-6 ) throw new Error( 'lambert: the footprint is not the width of the beam over the cosine.' );
	if ( footprint > 2 * HALF ) throw new Error( 'lambert: the beam is wider than the surface.' );

	return { deg, along, normal, on, meet, a, b, footprint, cos, light: cos }; // the light a point receives, per unit of area, is the beam's over its footprint

}

const eye = ( x, y, id, fill ) => group( id, [
	path( `M ${ x - 46 } ${ y } Q ${ x } ${ y - 44 } ${ x + 46 } ${ y } Q ${ x } ${ y + 44 } ${ x - 46 } ${ y } Z`, { fill: C.ground, stroke: C.ink, sw: 6 } ),
	circle( x, y, 15, { fill: C.ink } ),
	rect( x - 38, y + 44, 76, 60, { fill, stroke: C.ink, sw: 5, rx: 8 } ),
] );

export default function ( d ) {

	const { tl } = d, states = ANGLES.map( tilt );

	if ( states[ HERO ].footprint / WIDTH < 1.9 || states.some( ( s, i ) => i > 0 && s.light >= states[ i - 1 ].light ) ) throw new Error( 'lambert: turning away does not spread the beam and dim the surface.' );

	const X0 = P[ 0 ] - WIDTH / 2, X1 = P[ 0 ] + WIDTH / 2;

	const state = ( s, i ) => {

		const depth = ( p, k ) => [ p[ 0 ] - s.normal[ 0 ] * k, p[ 1 ] - s.normal[ 1 ] * k ], ends = [ s.on( - HALF ), s.on( HALF ) ];
		const tip = [ P[ 0 ] + s.normal[ 0 ] * 230, P[ 1 ] + s.normal[ 1 ] * 230 ], mid = rad( s.deg / 2 ), R = 110;

		return group( `tilt${ i }`, [
			group( null, [
				polygon( [[ X0, TOP ], [ X1, TOP ], s.b, s.a ], { fill: C.sun, opacity: 0.16 } ),
				Array.from( { length: 5 }, ( _, k ) => X0 + k * WIDTH / 4 ).map( ( x ) => arrow( x, TOP, ...s.meet( x ), { stroke: C.sun, sw: 5, head: 20 } ) ),
			], { cls: 'beam' } ),
			polygon( [ ends[ 0 ], ends[ 1 ], depth( ends[ 1 ], 44 ), depth( ends[ 0 ], 44 ) ], { fill: shade( s.light ), stroke: C.ink, sw: 6, 'stroke-linejoin': 'round' } ),
			line( ...depth( s.a, 68 ), ...depth( s.b, 68 ), { stroke: C.warn, sw: 12, cls: 'foot' } ),
			group( null, [
				line( ...P, P[ 0 ], P[ 1 ] - 190, { stroke: C.sun, sw: 5, dash: '12 10' } ),
				arrow( ...P, ...tip, { stroke: C.ink, sw: 7, head: 26 } ),
				s.deg > 0 ? path( `M ${ P[ 0 ] } ${ P[ 1 ] - R } A ${ R } ${ R } 0 0 1 ${ ( P[ 0 ] + s.normal[ 0 ] * R ).toFixed( 1 ) } ${ ( P[ 1 ] + s.normal[ 1 ] * R ).toFixed( 1 ) }`, { stroke: C.ink, sw: 5 } ) : '',
				s.deg > 0 ? text( P[ 0 ] + Math.sin( mid ) * ( R + 44 ), P[ 1 ] - Math.cos( mid ) * ( R + 44 ) + 14, s.deg + '°', { size: 38, weight: 700, anchor: 'middle', stroke: C.ground, sw: 9, 'paint-order': 'stroke' } ) : '',
			], { cls: 'normal' } ),
			rect( 770, 560, 200, 200, { fill: shade( s.light ), stroke: C.ink, sw: 6, rx: 12 } ),
			text( 990, 940, [ 'area × ', [ ( s.footprint / WIDTH ).toFixed( 2 ), C.warn ]], { size: 44, weight: 700, anchor: 'end', cls: 'area' } ),
			text( 990, 1004, [ 'light × ', [ s.light.toFixed( 2 ), C.sun ]], { size: 44, weight: 700, anchor: 'end', cls: 'less' } ),
			text( 990, 1004, [ `cos ${ s.deg }° = `, [ s.cos.toFixed( 2 ), C.sun ]], { size: 44, weight: 700, anchor: 'end', cls: 'cosine' } ),
		] );

	};

	d.add( group( 'lit', [
		rect( X0 - 12, TOP - 34, WIDTH + 24, 30, { fill: C.sun, rx: 8 } ),
		text( X1 + 30, TOP - 6, 'light', { size: 40, weight: 700, fill: C.sun } ),
		states.map( state ),
		text( 870, 812, 'brightness', { size: 38, weight: 700, anchor: 'middle' } ),
	] ) );

	// the light that leaves: the same in every direction above the surface, whatever the eye's place
	const s = states[ SCATTER ], out = ( deg, r ) => { // a direction `deg` from the normal

		const a = rad( s.deg + deg );
		return [ P[ 0 ] + Math.sin( a ) * r, P[ 1 ] - Math.cos( a ) * r ];

	};

	const seen = shade( s.light ), EYES = [ out( - 58, 380 ), out( 42, 330 ) ]; // the brightness seen has no term in the eye's direction

	d.add(
		group( 'fan', Array.from( { length: 7 }, ( _, i ) => group( null, arrow( ...out( - 75 + i * 25, 26 ), ...out( - 75 + i * 25, 250 ), { stroke: C.bounce, sw: 7, head: 26 } ), { cls: 'out' } ) ) ),
		eye( ...EYES[ 0 ], 'eye0', seen ), eye( ...EYES[ 1 ], 'eye1', seen ),
		text( 990, 1004, 'the same', { id: 'same', size: 48, weight: 700, anchor: 'end', fill: C.bounce } ),
		text( 540, 1160, 'facing the lamp', { id: 'facing', size: 48, weight: 700, anchor: 'middle' } ),
		text( 540, 1160, 'turned away', { id: 'away', size: 48, weight: 700, anchor: 'middle' } ),
		text( 540, 1180, 'diffuse only', { id: 'only', size: 44, weight: 700, anchor: 'middle', fill: C.dim } ),
	);

	// one tilt is shown at a time
	let shown = HERO;

	const turn = ( i, at ) => {

		if ( i === shown ) return;
		tl.to( `#tilt${ shown }`, { opacity: 0, duration: 0.25 }, at );
		tl.to( `#tilt${ i }`, { opacity: 1, duration: 0.25 }, at );
		shown = i;

	};

	const beam = d.cue( 'The same beam' ), cosine = d.cue( 'How much less' ), matte = d.cue( 'A matte surface' ), law = d.cue( 'That is Lambert' );

	tl.set( ANGLES.map( ( _, i ) => `#tilt${ i }` ).filter( ( _, i ) => i !== HERO ).join( ', ' ) + ', .area, .less, .cosine, #fan, #eye0, #eye1, #same, #facing, #away, #only', { opacity: 0 }, 0 );

	// facing the light, and turned away from it
	turn( 0, 0.9 );
	turn( 2, d.cue( 'turned away' ) );
	turn( HERO, d.cue( 'turned away', 0.5 ) );

	// a rendered matte tile that turns away from a lamp. scenes/lambert.js turns it from half a second in, for a second and a half
	const real = d.cue( 'Not because' ) + 0.1;

	d.video( 'lambert', { at: real, duration: beam - real, rect: [ 90, 440, 900, 640 ] } );
	tl.to( '#lit', { opacity: 0, duration: 0.25 }, real );
	tl.to( '#facing', { opacity: 1, duration: 0.25 }, real );
	tl.to( '#facing', { opacity: 0, duration: 0.2 }, real + 1 );
	tl.to( '#away', { opacity: 1, duration: 0.25 }, real + 1.3 );
	tl.to( '#away', { opacity: 0, duration: 0.25 }, beam - 0.25 );
	tl.to( '#lit', { opacity: 1, duration: 0.25 }, beam - 0.25 );

	// the same beam, over more surface
	turn( 0, beam );
	tl.to( '.area', { opacity: 1, duration: 0.3 }, beam + 0.3 );
	turn( 1, d.cue( 'hitting at an angle' ) );
	turn( 2, d.cue( 'hitting at an angle', 0.5 ) );
	turn( HERO, d.cue( 'is spread' ) );
	tl.pulse( '.foot', d.cue( 'a larger area' ), { amount: 1.15 } );
	tl.to( '.less', { opacity: 1, duration: 0.3 }, d.cue( 'so each point' ) );

	// the cosine of the angle
	tl.to( '.less, .area', { opacity: 0, duration: 0.3 }, cosine );
	tl.to( '.cosine', { opacity: 1, duration: 0.3 }, d.cue( 'the cosine of' ) );
	tl.pulse( '.normal', d.cue( 'the normal and' ), { amount: 1.1 } );
	turn( 2, d.cue( 'the normal and', 0.5 ) );
	turn( 1, d.cue( 'the dot product' ) );

	// what leaves
	turn( SCATTER, matte - 0.1 );
	tl.to( '.cosine, .normal', { opacity: 0, duration: 0.3 }, matte );
	tl.to( '.beam', { opacity: 0.25, duration: 0.3 }, matte );
	tl.to( '#fan', { opacity: 1, duration: 0.2 }, d.cue( 'scatters' ) );
	tl.fromTo( '.out', { opacity: 0 }, { opacity: 1, duration: 0.25, stagger: 0.12 }, d.cue( 'scatters' ) );
	tl.to( '#eye0', { opacity: 1, duration: 0.3 }, d.cue( 'so it looks' ) );
	tl.to( '#eye1', { opacity: 1, duration: 0.3 }, d.cue( 'the same from' ) );
	tl.to( '#same', { opacity: 1, duration: 0.3 }, d.cue( 'the same from', 0.3 ) );

	// back to the first picture, with its cosine
	tl.to( '#fan, #eye0, #eye1, #same', { opacity: 0, duration: 0.3 }, law - 0.2 );
	tl.to( '.normal', { opacity: 1, duration: 0.3 }, law );
	tl.set( '.beam', { opacity: 1 }, law + 0.15 );
	turn( HERO, law );
	tl.to( '.cosine', { opacity: 1, duration: 0.3 }, law + 0.3 );

	// a rendered matte statue under a light that circles it, then the first picture again
	const statue = d.cue( 'the diffuse term' ) - 0.1, back = d.end - 0.15;

	d.video( 'lambert-statue', { at: statue, duration: back - statue, rect: [ 240, 430, 600, 700 ] } );
	tl.to( '#lit', { opacity: 0, duration: 0.25 }, statue );
	tl.to( '#only', { opacity: 1, duration: 0.25 }, statue );
	tl.set( '.cosine', { opacity: 0 }, statue + 0.3 );
	tl.to( '#only', { opacity: 0, duration: 0.25 }, back - 0.25 );
	tl.to( '#lit', { opacity: 1, duration: 0.25 }, back - 0.25 );

}
