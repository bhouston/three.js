// The metalness workflow. A ball of large pixels, shaded with one base colour at five values of metalness: its diffuse
// colour is the base colour times one minus the metalness, and its reflectance at normal incidence goes from that of a
// non-metal (index of refraction 1.5) to the base colour. Before it, a surface from the side, twice. A non-metal: a thin
// white reflection (its share is Schlick's Fresnel at the angle drawn), the rest refracted in by Snell's law, scattered
// and returned in the base colour. A metal: nothing enters, and the reflection is the base colour. The ball, the shares
// and the directions are computed. A rendered sphere of the base colour stands for the ball in the first seconds, and at the
// end, where its metalness goes from zero to one (scenes/metalness.js and scenes/metalness-switch.js).

import { C, AREA, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';

const BASE = [ 1, 0.766, 0.336 ]; // the reflectance of gold, in linear light
const IOR = 1.5, F0 = ( ( IOR - 1 ) / ( IOR + 1 ) ) ** 2; // of a non-metal
const STEPS = [ 0, 0.25, 0.5, 0.75, 1 ], HERO = STEPS.length - 1;
const BALL = { x: 560, y: 820, n: 13, px: 36 }, ROUGHNESS = 0.4;
const SURFACE = 880, HIT = [ 540, SURFACE ], FROM = [ 270, 560 ], SEED = 5;

const encode = ( v ) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055;
const css = ( rgb ) => `rgb(${ rgb.map( ( v ) => Math.round( encode( Math.min( 1, Math.max( 0, v ) ) ) * 255 ) ).join( ',' ) })`;
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const unit = ( a ) => a.map( ( v ) => v / Math.hypot( ...a ) );
const schlick = ( f0, cos ) => f0 + ( 1 - f0 ) * ( 1 - cos ) ** 5;
const luminance = ( rgb ) => 0.2126 * rgb[ 0 ] + 0.7152 * rgb[ 1 ] + 0.0722 * rgb[ 2 ];
const f = ( v ) => v.toFixed( 1 );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The two colours a metalness makes of the base colour.
const diffuseOf = ( metalness ) => BASE.map( ( v ) => v * ( 1 - metalness ) );
const specularOf = ( metalness ) => BASE.map( ( v ) => F0 + ( v - F0 ) * metalness );

// What is around the ball: a bright sky over a dark floor, and a lamp.
const LAMP = unit( [ - 0.55, 0.65, 0.55 ] ), VIEW = [ 0, 0, 1 ];
const sky = ( dir ) => dir[ 1 ] > 0 ? 0.25 + 0.75 * dir[ 1 ] : 0.06;

// The radiance of the point of the ball whose normal is `n`.
function shade( n, metalness ) {

	const diffuse = diffuseOf( metalness ), specular = specularOf( metalness ), alpha = ROUGHNESS ** 2;
	const nl = Math.max( 0, dot( n, LAMP ) ), nv = Math.max( 1e-3, dot( n, VIEW ) ), h = unit( LAMP.map( ( v, i ) => v + VIEW[ i ] ) ), nh = dot( n, h ), vh = dot( VIEW, h );

	// the lamp: Lambert under a GGX lobe
	const ggx = alpha ** 2 / ( Math.PI * ( nh * nh * ( alpha ** 2 - 1 ) + 1 ) ** 2 ), k = alpha / 2;
	const visibility = 1 / ( 4 * ( nl * ( 1 - k ) + k ) * ( nv * ( 1 - k ) + k ) );

	// the surroundings: what the diffuse layer gathers, and the mirror direction
	const mirror = n.map( ( v, i ) => 2 * nv * v - VIEW[ i ] ), ambient = 0.3 + 0.25 * n[ 1 ];

	return [ 0, 1, 2 ].map( ( c ) => {

		const fl = schlick( specular[ c ], vh ), fe = schlick( specular[ c ], nv );

		return 2.6 * nl * ( ( 1 - fl ) * diffuse[ c ] / Math.PI + fl * ggx * visibility ) + ( 1 - fe ) * diffuse[ c ] * ambient + fe * sky( mirror );

	} );

}

export default function ( d ) {

	const { tl } = d;

	if ( F0 < 0.02 || F0 > 0.06 ) throw new Error( 'metalness: a non-metal does not reflect a few percent.' );
	if ( diffuseOf( 1 ).some( ( v ) => v !== 0 ) || specularOf( 1 ).some( ( v, i ) => Math.abs( v - BASE[ i ] ) > 1e-9 ) ) throw new Error( 'metalness: a metal is not the base colour as a tint and nothing else.' );
	if ( diffuseOf( 0 ).some( ( v, i ) => v !== BASE[ i ] ) || specularOf( 0 ).some( ( v ) => v !== F0 ) ) throw new Error( 'metalness: a non-metal is not the base colour under a colourless reflection.' );

	// the ball, at each metalness
	const { n: N, px } = BALL, left = BALL.x - N * px / 2, top = BALL.y - N * px / 2;

	const ball = ( metalness, index ) => {

		const pixels = [];

		for ( let j = 0; j < N; j ++ ) for ( let i = 0; i < N; i ++ ) {

			const x = ( i + 0.5 ) / N * 2 - 1, y = 1 - ( j + 0.5 ) / N * 2, r2 = x * x + y * y;
			if ( r2 < 1 ) pixels.push( rect( left + i * px, top + j * px, px + 0.5, px + 0.5, { fill: css( shade( [ x, y, Math.sqrt( 1 - r2 ) ], metalness ) ) } ) );

		}

		return group( `ball${ index }`, pixels );

	};

	const knob = ( metalness ) => 400 + 560 * metalness;

	d.add( group( 'stage', [
		group( 'balls', STEPS.map( ball ) ),
		group( 'base', [ rect( AREA.x, 600, 150, 150, { fill: css( BASE ), stroke: C.ink, sw: 5, rx: 10 } ), text( AREA.x, 800, 'base', { size: 40, weight: 700 } ), text( AREA.x, 846, 'colour', { size: 40, weight: 700 } ) ] ),
		text( AREA.x, 1179, 'metalness', { size: 44, weight: 700 } ),
		line( knob( 0 ), 1165, knob( 1 ), 1165, { stroke: C.edge, sw: 12 } ),
		circle( knob( STEPS[ HERO ] ), 1165, 24, { id: 'knob', fill: C.sun, stroke: C.ground, sw: 5 } ),
		text( BALL.x, 1100, 'diffuse colour', { id: 'at0', size: 44, weight: 700, anchor: 'middle', fill: C.bounce } ),
		text( BALL.x, 1100, 'reflection tint', { id: 'at1', size: 44, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	// the surface from the side: the ray that arrives, its mirror direction, and the share that is reflected
	const inDir = unit( [ HIT[ 0 ] - FROM[ 0 ], HIT[ 1 ] - FROM[ 1 ], 0 ] ), cosIn = inDir[ 1 ], TO = [ 2 * HIT[ 0 ] - FROM[ 0 ], FROM[ 1 ] ];
	const white = schlick( F0, cosIn ), tinted = BASE.map( ( v ) => schlick( v, cosIn ) );

	if ( white > 0.06 || luminance( tinted ) < 0.6 ) throw new Error( 'metalness: the shares of the two reflections are not those of the narration.' );
	if ( tinted[ 0 ] - tinted[ 2 ] < 0.4 ) throw new Error( 'metalness: the reflection of the metal is not tinted.' );

	// Snell's law, then a seeded walk between scatterers that ends back at the surface
	const sinT = Math.sqrt( 1 - cosIn * cosIn ) / IOR, enter = [ HIT[ 0 ] + 130 * sinT, HIT[ 1 ] + 130 * Math.sqrt( 1 - sinT * sinT ) ];
	const random = mulberry32( SEED );

	const walks = [ - 1, 0, 1 ].map( ( side ) => {

		const points = [ enter ];

		for ( let i = 0; i < 2; i ++ ) points.push( [ enter[ 0 ] + side * ( 70 + i * 60 ) + ( random() - 0.5 ) * 90, SURFACE + 60 + random() * 150 ] );

		const out = [ enter[ 0 ] + side * 190 + ( random() - 0.5 ) * 40, SURFACE ], angle = side * 0.5 + ( random() - 0.5 ) * 0.3; // where it leaves, and its angle from the normal

		return group( null, [
			path( 'M ' + [ ...points, out ].map( ( p ) => p.map( f ).join( ' ' ) ).join( ' L ' ), { stroke: css( BASE ), sw: 6 } ),
			points.slice( 1 ).map( ( p ) => circle( ...p, 9, { fill: css( BASE ) } ) ),
			arrow( ...out, out[ 0 ] + Math.sin( angle ) * 190, out[ 1 ] - Math.cos( angle ) * 190, { stroke: css( BASE ), sw: 9, head: 26 } ),
		], { cls: 'walk' } );

	} );

	const slab = ( fill, opacity, edge ) => [ rect( AREA.x, SURFACE, AREA.w, 300, { fill, 'fill-opacity': opacity } ), line( AREA.x, SURFACE, AREA.right, SURFACE, { stroke: edge, sw: 8 } ) ];
	const arrives = () => arrow( ...FROM, HIT[ 0 ] - inDir[ 0 ] * 6, HIT[ 1 ] - inDir[ 1 ] * 6, { stroke: C.ink, sw: 12, head: 30 } );

	d.add(
		group( 'nonmetal', [
			slab( css( BASE ), 0.22, C.ink ),
			text( AREA.x, 490, 'NON-METAL', { size: 56, weight: 700, fill: C.bounce } ),
			arrives(),
			group( 'few', [ arrow( ...HIT, ...TO, { stroke: '#ffffff', sw: 5, head: 22 } ), text( AREA.right, 500, `${ Math.round( white * 100 ) }% white`, { size: 48, weight: 700, anchor: 'end' } ) ] ),
			group( 'rest', [ line( ...HIT, ...enter, { stroke: C.ink, sw: 11 } ) ] ),
			walks,
			text( AREA.cx, 1162, 'returns as base colour', { id: 'returns', size: 44, weight: 700, anchor: 'middle', fill: css( BASE ) } ),
		] ),
		group( 'metal', [
			slab( css( BASE.map( ( v ) => v * 0.12 ) ), 1, css( BASE ) ),
			text( AREA.x, 490, 'METAL', { size: 56, weight: 700, fill: C.sun } ),
			arrives(),
			text( AREA.cx, 1040, 'nothing enters', { size: 52, weight: 700, anchor: 'middle' } ),
			group( 'most', [ arrow( ...HIT, ...TO, { stroke: css( tinted ), sw: 26, head: 50 } ), text( AREA.right, 690, `${ Math.round( luminance( tinted ) * 10 ) * 10 }%`, { size: 56, weight: 700, anchor: 'end', fill: css( tinted ) } ), text( AREA.right, 750, 'tinted', { size: 48, weight: 700, anchor: 'end', fill: css( tinted ) } ) ] ),
		] ),
	);

	// one metalness is shown at a time, and the slider says which
	let shown = HERO;

	const slide = ( i, at ) => {

		tl.to( '#knob', { attr: { cx: knob( STEPS[ i ] ) }, duration: 0.25, ease: 'power2.inOut' }, at );
		if ( i === shown ) return;
		tl.to( `#ball${ shown }`, { opacity: 0, duration: 0.25 }, at );
		tl.to( `#ball${ i }`, { opacity: 1, duration: 0.25 }, at );
		shown = i;

	};

	const non = d.cue( 'Non-metals' ), metals = d.cue( 'Metals let nothing in' ), workflow = d.cue( 'So the metalness workflow' ), zero = d.cue( 'At zero' ), one = d.cue( 'At one' );

	tl.set( STEPS.map( ( _, i ) => `#ball${ i }` ).filter( ( _, i ) => i !== HERO ).join( ', ' ) + ', #at0, #at1, #nonmetal, #few, #rest, .walk, #returns, #metal, #most', { opacity: 0 }, 0 );

	// the slider, once
	slide( 0, 0.5 );
	slide( 2, 1 );
	slide( HERO, 1.5 );

	// a non-metal
	tl.to( '#stage', { opacity: 0, duration: 0.3 }, non - 0.3 );
	tl.to( '#nonmetal', { opacity: 1, duration: 0.3 }, non );
	tl.to( '#few', { opacity: 1, duration: 0.3 }, d.cue( 'reflect a few percent' ) );
	tl.to( '#rest', { opacity: 1, duration: 0.3 }, d.cue( 'the rest enters' ) );
	tl.to( '.walk', { opacity: 1, duration: 0.3, stagger: 0.3 }, d.cue( 'scatters' ) );
	tl.to( '#returns', { opacity: 1, duration: 0.3 }, d.cue( 'comes back' ) );

	// a metal
	tl.to( '#nonmetal', { opacity: 0, duration: 0.3 }, metals - 0.3 );
	tl.to( '#metal', { opacity: 1, duration: 0.3 }, metals );
	tl.to( '#most', { opacity: 1, duration: 0.3 }, d.cue( 'reflect most of the light' ) );
	tl.pulse( '#most', d.cue( 'gold reflects yellow' ), { amount: 1.06 } );

	// one colour and one number
	tl.to( '#metal', { opacity: 0, duration: 0.3 }, workflow - 0.3 );
	tl.to( '#stage', { opacity: 1, duration: 0.3 }, workflow );
	tl.pulse( '#base', d.cue( 'one base colour' ), { amount: 1.15 } );
	tl.pulse( '#knob', d.cue( 'one number' ), { amount: 1.5 } );

	slide( 0, zero );
	tl.to( '#at0', { opacity: 1, duration: 0.3 }, zero + 0.2 );
	tl.to( '#at0', { opacity: 0, duration: 0.2 }, one - 0.35 );
	[ 1, 2, 3 ].forEach( ( i ) => slide( i, one - 0.6 + i * 0.15 ) );
	slide( HERO, one );
	tl.to( '#at1', { opacity: 1, duration: 0.3 }, one + 0.2 );

	// the rendered sphere, in the place of the ball: with the slider of the first seconds, and from metalness zero to one at the end.
	// scenes/metalness-switch.js switches SWITCH seconds in, and ends as scenes/metalness.js starts
	const SWITCH = 2.2, REAL = [ BALL.x - 250, BALL.y - 240, 500, 480 ], real = one - SWITCH;

	d.video( 'metalness', { at: 0, duration: non, rect: REAL } );
	d.video( 'metalness-switch', { at: real, duration: d.duration - real + 1e-6, rect: REAL } );
	tl.set( '#balls', { opacity: 0 }, 0 );
	tl.set( '#balls', { opacity: 1 }, non );
	tl.to( '#balls', { opacity: 0, duration: 0.25 }, real );

	// back to the first picture
	tl.to( '#at1', { opacity: 0, duration: 0.3 }, d.end );

}
