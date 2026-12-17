// Image-based lighting in cross-section: an environment map is a ring of HDR pixels around a ball. The rim of the ball
// reads the ring sharply (one pixel per direction), its body reads a cosine-weighted convolution of the ring, and the
// two blurred rings are the ring convolved with a narrow and with a cosine lobe. Every colour is computed from the ring.

import { C, circle, group, line, path, rect, text, textWidth } from '../shared/draw.js';

const O = [ 540, 810 ], N = 48, FINE = 96, SUB = 8;
const ENV = [ 325, 385 ], GLOSS = [ 262, 312 ], MATTE = [ 199, 249 ], BALL = 150, RIM = 122;
const SUN = 6; // the pixel of the sun
const LOBE = 24; // the exponent of the narrow lobe of the first blurred copy
const TAU = Math.PI * 2;

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const mix = ( a, b, t ) => a.map( ( v, i ) => v + ( b[ i ] - v ) * t );
const lum = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
const angle = ( i, n = N ) => ( i + 0.5 ) / n * TAU; // counter-clockwise from the right, up is a quarter turn
const at = ( r, a ) => [ O[ 0 ] + r * Math.cos( a ), O[ 1 ] - r * Math.sin( a ) ];
const f = ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }`;

// The panorama: radiance per pixel, far above 1 at the sun.
function panorama() {

	const random = mulberry32( 7 );

	return Array.from( { length: N }, ( _, i ) => {

		const a = angle( i ), up = Math.sin( a ), grain = 0.88 + random() * 0.24;

		if ( i === SUN ) return [ 60, 48, 30 ];
		if ( i === 14 || i === 15 ) return [ 2.3, 2.3, 2.4 ]; // a cloud
		if ( i === 22 || i === 23 ) return [ 0.07, 0.1, 0.08 ]; // trees on the horizon
		if ( up > 0 ) return mix( [ 0.22, 0.5, 1.5 ], [ 1, 1.1, 1.3 ], ( 1 - up ) ** 2 ).map( ( v ) => v * grain );

		return ( Math.cos( a ) < - 0.2 ? [ 0.14, 0.34, 0.1 ] : [ 0.36, 0.26, 0.14 ] ).map( ( v ) => v * grain );

	} );

}

// The ring gathered around direction `a` with the lobe cos^power, normalized.
function gather( env, a, power ) {

	const sum = [ 0, 0, 0 ];
	let total = 0;

	for ( let i = 0; i < N * SUB; i ++ ) {

		const w = Math.max( 0, Math.cos( angle( i, N * SUB ) - a ) ) ** power;

		total += w;
		env[ Math.floor( i / SUB ) ].forEach( ( v, k ) => sum[ k ] += v * w );

	}

	return sum.map( ( v ) => v / total );

}

const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( ( v * 1.2 / ( 1 + v * 1.2 ) ) ** ( 1 / 2.2 ) * 255 ) ).join( ',' ) })`;

// A piece of a ring between two angles.
function sector( r0, r1, a0, a1, opts ) {

	return path( `M ${ f( at( r1, a0 ) ) } A ${ r1 } ${ r1 } 0 0 0 ${ f( at( r1, a1 ) ) } L ${ f( at( r0, a1 ) ) } A ${ r0 } ${ r0 } 0 0 1 ${ f( at( r0, a0 ) ) } Z`, { stroke: 'none', ...opts } );

}

const ring = ( id, [ r0, r1 ], colors, gap ) => group( id, colors.map( ( c, i ) => sector( r0, r1, i / colors.length * TAU, ( i + 1 ) / colors.length * TAU, gap ? { fill: css( c ), stroke: C.ground, sw: 3 } : { fill: css( c ), stroke: css( c ), sw: 1.5 } ) ) );

// How far a ray from `p` along angle `a` goes before the circle of radius `r` around the ball.
function reach( p, a, r ) {

	const dx = Math.cos( a ), dy = - Math.sin( a ), px = p[ 0 ] - O[ 0 ], py = p[ 1 ] - O[ 1 ], b = px * dx + py * dy;
	const t = - b + Math.sqrt( b * b - ( px * px + py * py - r * r ) );

	return [ p[ 0 ] + t * dx, p[ 1 ] + t * dy ];

}

const CLIP = [ 90, 430, 900, 690 ]; // where the three.js renders are shown

export default function ( d ) {

	const { tl } = d, env = panorama();
	const parts = [];
	const sharp = env, gloss = Array.from( { length: FINE }, ( _, i ) => gather( env, angle( i, FINE ), LOBE ) ), matte = Array.from( { length: FINE }, ( _, i ) => gather( env, angle( i, FINE ), 1 ) );

	// the claims: the sun is the brightest pixel, each copy is blurrier than the one before, and the matte ball is brightest toward the sun
	const rough = ( colors ) => colors.reduce( ( sum, c, i ) => sum + Math.abs( lum( c ) - lum( colors[ ( i + 1 ) % colors.length ] ) ), 0 );
	const brightest = matte.reduce( ( best, c, i ) => lum( c ) > lum( matte[ best ] ) ? i : best, 0 );

	if ( env.some( ( c, i ) => i !== SUN && lum( c ) >= lum( env[ SUN ] ) ) ) throw new Error( 'image-based-lighting: the sun is not the brightest pixel.' );
	if ( ! ( rough( sharp ) > rough( gloss ) && rough( gloss ) > rough( matte ) ) ) throw new Error( 'image-based-lighting: the copies do not get blurrier.' );
	if ( Math.abs( angle( brightest, FINE ) - angle( SUN ) ) > 0.5 ) throw new Error( 'image-based-lighting: the matte ball is not brightest toward the sun.' );

	const plate = ( id, x, y, label ) => {

		const w = textWidth( label, 38 ) + 44;
		return group( id, [ rect( x - w / 2, y - 38, w, 56, { fill: C.ground, 'fill-opacity': 0.88, rx: 10 } ), text( x, y, label, { size: 38, weight: 700, anchor: 'middle' } ) ] );

	};

	const sun = angle( SUN ), P = at( BALL, sun ), glow = at( ( ENV[ 0 ] + ENV[ 1 ] ) / 2, sun );

	// the first and the last picture: the panorama around a ball that it lights
	parts.push(
		circle( ...glow, 66, { fill: '#ffc861', opacity: 0.28 } ), circle( ...glow, 48, { fill: '#ffe2a0', opacity: 0.4 } ),
		ring( 'env', ENV, env, true ),
		ring( 'matte', MATTE, matte, false ), ring( 'gloss', GLOSS, gloss, false ),
		env.map( ( c, i ) => line( ...at( ENV[ 0 ] - 8, angle( i ) ), ...at( BALL + 10, angle( i ) ), { stroke: css( c ), sw: 4, cls: 'ray' } ) ),
		group( 'ball', [
			ring( 'body', [ 0.01, RIM ], matte, false ),
			ring( 'rim', [ RIM, BALL ], sharp, false ),
			circle( ...O, RIM, { fill: 'none', stroke: C.ground, sw: 4 } ),
			circle( ...O, BALL, { fill: 'none', stroke: C.ink, sw: 4 } ),
		] ),
	);

	// the brightness of each pixel, as a bar on a logarithmic scale
	parts.push(
		group( 'bars', env.map( ( c, i ) => line( ...at( ENV[ 0 ] - 10, angle( i ) ), ...at( ENV[ 0 ] - 10 - 13 * Math.log2( 1 + lum( c ) * 4 ), angle( i ) ), { stroke: C.ink, sw: 10, 'stroke-linecap': 'butt' } ) ) ),
		text( O[ 0 ], O[ 1 ] - ENV[ 0 ] + 96, 'sky', { id: 'sky', size: 40, weight: 700, anchor: 'middle' } ),
		text( ...at( 196, sun ).map( ( v, i ) => v + ( i ? 14 : 0 ) ), 'sun', { id: 'sun', size: 40, weight: 700, anchor: 'middle' } ),
		text( O[ 0 ], O[ 1 ] + ENV[ 0 ] - 60, 'ground', { id: 'ground', size: 40, weight: 700, anchor: 'middle' } ),
	);

	// one direction read twice: the pixel it points at, and the wide lobe around it (drawn to where the cosine is a half)
	const half = TAU / N / 2, wide = Math.PI / 3, arc = Array.from( { length: 25 }, ( _, i ) => reach( P, sun - wide + i / 24 * 2 * wide, ENV[ 0 ] ) );
	const pick = Math.floor( sun / TAU * FINE );

	parts.push(
		group( 'narrow', [
			path( `M ${ f( P ) } L ${ f( at( ENV[ 0 ], sun - half ) ) } L ${ f( at( ENV[ 0 ], sun + half ) ) } Z`, { fill: css( sharp[ SUN ] ), 'fill-opacity': 0.55, stroke: C.ink, sw: 4 } ),
			sector( ENV[ 0 ], ENV[ 1 ], sun - half, sun + half, { fill: 'none', stroke: C.ink, sw: 7 } ),
			circle( ...P, 28, { fill: css( sharp[ SUN ] ), stroke: C.ink, sw: 5 } ),
		] ),
		group( 'wide', [
			path( `M ${ f( P ) } L ${ arc.map( f ).join( ' L ' ) } Z`, { fill: css( matte[ pick ] ), 'fill-opacity': 0.4, stroke: C.ink, sw: 4 } ),
		] ),
		group( 'pick', [
			sector( MATTE[ 0 ], MATTE[ 1 ], sun - half, sun + half, { fill: 'none', stroke: C.ink, sw: 7 } ),
			circle( ...P, 28, { fill: css( matte[ pick ] ), stroke: C.ink, sw: 5 } ),
		] ),
		plate( 'one', O[ 0 ], O[ 1 ] + 14, 'one pixel' ), plate( 'many', O[ 0 ], O[ 1 ] + 14, 'many pixels' ),
		plate( 'lighting', O[ 0 ], O[ 1 ] + 14, 'lighting' ), plate( 'reflections', O[ 0 ], O[ 1 ] + BALL + 62, 'reflections' ), plate( 'background', O[ 0 ], O[ 1 ] - ENV[ 0 ] + 62, 'background' ),
	);

	const shiny = d.cue( 'Shiny surfaces' ), roughs = d.cue( 'Rough and matte' ), all = d.cue( 'One image gives' );

	tl.set( '#bars, #sky, #sun, #ground, .ray, #matte, #gloss, #narrow, #wide, #pick, #one, #many, #lighting, #reflections, #background', { opacity: 0 }, 0 );
	tl.pulse( '#ball', d.cue( 'There is not a single lamp' ), { amount: 1.08 } );

	// the photograph and what it stores
	tl.pulse( '#env', d.cue( 'The light is a photograph' ), { amount: 1.04 } );
	tl.to( '#bars', { opacity: 1, duration: 0.4 }, d.cue( 'true brightness' ) );
	tl.to( '#sky', { opacity: 1, duration: 0.3 }, d.cue( 'the sky' ) );
	tl.to( '#sun', { opacity: 1, duration: 0.3 }, d.cue( 'the sun' ) );
	tl.to( '#ground', { opacity: 1, duration: 0.3 }, d.cue( 'the ground' ) );
	tl.to( '#bars, #sky, #sun, #ground', { opacity: 0, duration: 0.3 }, d.cue( 'Wrap it around' ) );
	tl.to( '.ray', { opacity: 0.9, duration: 0.25, stagger: 0.03 }, d.cue( 'every pixel of it becomes' ) );

	// read sharply, by the rim
	tl.to( '.ray', { opacity: 0, duration: 0.3 }, shiny - 0.3 );
	tl.to( '#body', { opacity: 0.2, duration: 0.3 }, shiny );
	tl.to( '#narrow, #one', { opacity: 1, duration: 0.3 }, shiny + 0.2 );

	// read blurred, by the body
	tl.to( '#narrow, #one', { opacity: 0, duration: 0.3 }, roughs - 0.3 );
	tl.to( '#body', { opacity: 1, duration: 0.3 }, roughs );
	tl.to( '#rim', { opacity: 0.2, duration: 0.3 }, roughs );
	tl.to( '#gloss', { opacity: 1, duration: 0.4 }, d.cue( 'blurred copies' ) );
	tl.to( '#matte', { opacity: 1, duration: 0.4 }, d.cue( 'blurred copies', 0.4 ) );
	tl.to( '#pick', { opacity: 1, duration: 0.3 }, d.cue( 'made ahead of time' ) );
	tl.to( '#wide, #many', { opacity: 1, duration: 0.4 }, d.cue( 'the light gathered' ) );

	// one image, three uses
	tl.to( '#wide, #pick, #many, #matte, #gloss', { opacity: 0, duration: 0.3 }, all - 0.3 );
	tl.to( '#rim', { opacity: 1, duration: 0.3 }, all );
	tl.to( '#lighting', { opacity: 1, duration: 0.3 }, d.cue( 'you lighting' ) );
	tl.to( '#reflections', { opacity: 1, duration: 0.3 }, d.cue( 'reflections and' ) );
	tl.to( '#background', { opacity: 1, duration: 0.3 }, d.cue( 'background that' ) );

	// back to the first picture
	tl.to( '#lighting, #reflections, #background', { opacity: 0, duration: 0.3 }, d.end );

	// The three.js renders. A clip is drawn over the diagram, which is hidden while it shows; `labels` are shown under it.
	d.add( group( 'dia', parts ) );

	const render = ( name, at, until, labels = [] ) => {

		const ids = labels.map( ( label, i ) => `${ name }-l${ i }` );

		d.add( labels.map( ( [ x, y, word, fill ], i ) => text( x, y, word, { id: ids[ i ], size: 44, weight: 700, anchor: 'middle', fill: fill ?? C.ink } ) ) );
		d.video( name, { at, duration: until - at, rect: CLIP } );

		if ( at === 0 ) tl.set( '#dia', { opacity: 0 }, 0 );
		else tl.to( '#dia', { opacity: 0, duration: 0.25 }, at );

		if ( at > 0 && ids.length > 0 ) tl.fromTo( '#' + ids.join( ', #' ), { opacity: 0 }, { opacity: 1, duration: 0.25 }, at );

		if ( until < d.duration ) tl.to( '#dia', { opacity: 1, duration: 0.25 }, until - 0.25 );
		if ( until < d.duration && ids.length > 0 ) tl.to( '#' + ids.join( ', #' ), { opacity: 0, duration: 0.25 }, until - 0.25 );

	};

	render( 'image-based-lighting', 0, d.cue( 'The light is a photograph' ) );
	render( 'image-based-lighting-wrap', d.cue( 'Wrap it around' ), d.cue( 'Shiny surfaces' ) );
	render( 'image-based-lighting-end', d.end - 0.3, d.duration );

}
