// Spherical harmonics of bands 0 to 2. An environment on a sphere is projected onto the nine real basis functions by
// numerical integration; the outer ring is a cross-section of the environment (the great circle z = 0), the inner
// ring is the same cross-section rebuilt from the nine coefficients, and the bars are the coefficients themselves.
// The nine patterns are the basis functions on a sphere, in an orthographic view: warm is positive, cool negative.

import { C, circle, group, path, rect, text } from '../shared/draw.js';

const O = [ 540, 810 ], ENV = [ 325, 385 ], COPY = [ 255, 310 ], PIXELS = 72, FINE = 144;
const BANDS = [[ 0 ], [ 1, 2, 3 ], [ 4, 5, 6, 7, 8 ]];
const TAU = Math.PI * 2;

function mulberry32( seed ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// The real spherical harmonics of bands 0, 1 and 2, with y as the pole.
const basis = ( [ x, y, z ] ) => [
	0.282095,
	0.488603 * x, 0.488603 * y, 0.488603 * z,
	1.092548 * x * z, 1.092548 * z * y, 0.315392 * ( 3 * y * y - 1 ), 1.092548 * x * y, 0.546274 * ( x * x - z * z ),
];

// The environment: a sky that is brighter above, a dim ground, a warm glow on the right, and clouds, trees and stones as detail.
function environment() {

	const random = mulberry32( 11 ), blobs = Array.from( { length: 16 }, ( _, i ) => {

		const a = ( i + 0.2 + random() * 0.6 ) / 16 * TAU, up = Math.sin( a ), size = 0.04 + random() * 0.05;
		return { at: [ Math.cos( a ), up, 0 ], cos: Math.cos( size ), color: up > 0.25 ? [ 1.9, 1.9, 1.9 ] : up > - 0.1 ? [ 0.03, 0.12, 0.04 ] : [ 0.75, 0.62, 0.45 ] };

	} );

	return ( dir ) => {

		const [ x, y ] = dir, blob = blobs.find( ( b ) => b.at[ 0 ] * x + b.at[ 1 ] * y > b.cos && Math.abs( dir[ 2 ] ) < 0.2 );

		if ( blob !== undefined ) return blob.color;

		const base = y > 0 ? [ 0.14, 0.4 + 0.1 * y, 0.85 + 0.25 * y ] : [ 0.3, 0.2, 0.14 ], glow = Math.max( 0, x ) ** 2;

		return [ base[ 0 ] + 1.6 * glow, base[ 1 ] + 0.5 * glow, base[ 2 ] ];

	};

}

const lum = ( c ) => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
const css = ( c ) => `rgb(${ c.map( ( v ) => Math.round( ( Math.max( 0, v ) / ( 1 + 0.6 * Math.max( 0, v ) ) ) ** ( 1 / 2.2 ) * 255 ) ).join( ',' ) })`;
const at = ( r, a ) => [ O[ 0 ] + r * Math.cos( a ), O[ 1 ] - r * Math.sin( a ) ];
const f = ( p ) => `${ p[ 0 ].toFixed( 1 ) } ${ p[ 1 ].toFixed( 1 ) }`;
const arc = ( r, a0, a1 ) => `M ${ f( at( r, a0 ) ) } A ${ r } ${ r } 0 0 0 ${ f( at( r, a1 ) ) }`;

function ring( id, [ r0, r1 ], colors, gap ) {

	return group( id, colors.map( ( c, i ) => {

		const a0 = i / colors.length * TAU, a1 = ( i + 1 ) / colors.length * TAU;
		return path( `${ arc( r1, a0, a1 ) } L ${ f( at( r0, a1 ) ) } A ${ r0 } ${ r0 } 0 0 1 ${ f( at( r0, a0 ) ) } Z`, gap ? { fill: css( c ), stroke: C.ground, sw: 3 } : { fill: css( c ), stroke: css( c ), sw: 1.5 } );

	} ) );

}

export default function ( d ) {

	const { tl } = d, light = environment();

	// the projection: nine coefficients per channel, integrated over the sphere
	const coefs = Array.from( { length: 9 }, () => [ 0, 0, 0 ] ), gram = Array.from( { length: 81 }, () => 0 ), samples = [];
	const NT = 120, NP = 240;

	for ( let i = 0; i < NT; i ++ ) for ( let j = 0; j < NP; j ++ ) {

		const theta = ( i + 0.5 ) / NT * Math.PI, phi = ( j + 0.5 ) / NP * TAU, w = Math.sin( theta ) * Math.PI / NT * TAU / NP;
		const dir = [ Math.sin( theta ) * Math.cos( phi ), Math.cos( theta ), Math.sin( theta ) * Math.sin( phi ) ], Y = basis( dir ), L = light( dir );

		Y.forEach( ( y, k ) => {

			L.forEach( ( v, ch ) => coefs[ k ][ ch ] += v * y * w ); Y.forEach( ( y2, k2 ) => gram[ k * 9 + k2 ] += y * y2 * w );

		} );
		samples.push( { Y, L, w } );

	}

	if ( gram.some( ( v, i ) => Math.abs( v - ( i % 10 === 0 ? 1 : 0 ) ) > 2e-3 ) ) throw new Error( 'spherical-harmonics: the basis is not orthonormal.' );

	const rebuild = ( Y, bands ) => [ 0, 1, 2 ].map( ( ch ) => BANDS.slice( 0, bands + 1 ).flat().reduce( ( sum, k ) => sum + coefs[ k ][ ch ] * Y[ k ], 0 ) );
	const error = ( bands ) => Math.sqrt( samples.reduce( ( sum, s ) => sum + s.w * rebuild( s.Y, bands ).reduce( ( e, v, ch ) => e + ( v - s.L[ ch ] ) ** 2, 0 ), 0 ) );

	if ( ! ( error( 0 ) > error( 1 ) && error( 1 ) > error( 2 ) ) ) throw new Error( 'spherical-harmonics: a band does not bring the copy closer.' );

	// the cross-section, and its copies from one, four and nine coefficients
	const section = ( a ) => [ Math.cos( a ), Math.sin( a ), 0 ];
	const env = Array.from( { length: PIXELS }, ( _, i ) => light( section( ( i + 0.5 ) / PIXELS * TAU ) ) );
	const copies = [ 0, 1, 2 ].map( ( bands ) => Array.from( { length: FINE }, ( _, i ) => rebuild( basis( section( ( i + 0.5 ) / FINE * TAU ) ), bands ) ) );

	// the claims: the copy is bright above, dim below, warmer on the right, and blurrier than the lighting
	const copy = ( a ) => rebuild( basis( section( a ) ), 2 ), top = copy( Math.PI / 2 ), bottom = copy( - Math.PI / 2 ), right = copy( 0 ), left = copy( Math.PI );
	const rough = ( colors ) => colors.reduce( ( sum, c, i ) => sum + Math.abs( lum( c ) - lum( colors[ ( i + 1 ) % colors.length ] ) ), 0 );

	if ( ! ( lum( top ) > 2 * lum( bottom ) ) ) throw new Error( 'spherical-harmonics: the copy is not brighter above.' );
	if ( ! ( right[ 0 ] / right[ 2 ] > 1.5 * left[ 0 ] / left[ 2 ] ) ) throw new Error( 'spherical-harmonics: the copy is not warmer on the right.' );
	if ( ! ( rough( copies[ 2 ] ) < 0.5 * rough( env ) ) ) throw new Error( 'spherical-harmonics: the copy is not blurrier.' );

	// the nine numbers of each channel, as bars
	const peak = Math.max( ...coefs.flat().map( Math.abs ) ), BASE = 840, CHANNELS = [ '#ff6257', '#5fd36a', '#5aa2ff' ];
	const bars = BANDS.map( ( band, b ) => group( `bars${ b }`, band.map( ( k ) => coefs[ k ].map( ( v, ch ) => {

		const h = Math.max( 4, Math.abs( v ) / peak * 104 ), x = O[ 0 ] + ( k - 4 ) * 46 - 19 + ch * 13;
		return rect( x, v > 0 ? BASE - h : BASE, 12, h, { fill: CHANNELS[ ch ] } );

	} ) ) ) );

	const mark = ( id, a ) => path( arc( 236, a - 0.55, a + 0.55 ), { id, stroke: C.sun, sw: 9 } );

	// the first and the last picture: the lighting, nine numbers, and the copy they give
	d.add( group( 'rings', [
		ring( 'env', ENV, env, true ),
		ring( 'copy0', COPY, copies[ 0 ], false ), ring( 'copy1', COPY, copies[ 1 ], false ), ring( 'copy2', COPY, copies[ 2 ], false ),
		path( `M ${ O[ 0 ] - 206 } ${ BASE } H ${ O[ 0 ] + 206 }`, { stroke: C.dim, sw: 4 } ),
		bars,
		text( O[ 0 ], BASE - 124, '9 numbers', { size: 46, weight: 700, anchor: 'middle' } ),
		mark( 'above', Math.PI / 2 ), mark( 'below', - Math.PI / 2 ), mark( 'side', 0 ),
	] ) );

	// the nine patterns, each a sphere seen from the front right and a little above
	const hex = ( color ) => [ 1, 3, 5 ].map( ( i ) => parseInt( color.slice( i, i + 2 ), 16 ) );
	const tone = ( v ) => `rgb(${ hex( C.panel ).map( ( p, i ) => Math.round( p + ( hex( v > 0 ? C.sun : C.bounce )[ i ] - p ) * Math.abs( v ) ** 0.6 ) ).join( ',' ) })`;
	const yaw = 0.6, pitch = 0.45, forward = [ Math.sin( yaw ) * Math.cos( pitch ), Math.sin( pitch ), Math.cos( yaw ) * Math.cos( pitch ) ], side = [ Math.cos( yaw ), 0, - Math.sin( yaw ) ];
	const up = [ - Math.sin( pitch ) * Math.sin( yaw ), Math.cos( pitch ), - Math.sin( pitch ) * Math.cos( yaw ) ];
	const R = 82, G = 18, scale = basis( [ 0, 0, 0 ] ).map( ( _, k ) => Math.max( ...samples.map( ( s ) => Math.abs( s.Y[ k ] ) ) ) );

	const sphere = ( k, cx, cy ) => {

		const cells = [];

		for ( let i = 0; i < G; i ++ ) for ( let j = 0; j < G; j ++ ) {

			let u = ( i + 0.5 ) / G * 2 - 1, v = 1 - ( j + 0.5 ) / G * 2;
			const r = Math.hypot( u, v );

			if ( r > 1.12 ) continue;
			if ( r > 0.999 ) {

				u *= 0.999 / r; v *= 0.999 / r;

			}

			const w = Math.sqrt( 1 - u * u - v * v ), dir = [ 0, 1, 2 ].map( ( n ) => side[ n ] * u + up[ n ] * v + forward[ n ] * w );
			cells.push( rect( cx - R + i * 2 * R / G - 0.4, cy - R + j * 2 * R / G - 0.4, 2 * R / G + 0.8, 2 * R / G + 0.8, { fill: tone( basis( dir )[ k ] / scale[ k ] ) } ) );

		}

		return group( null, [
			`<clipPath id="ball${ k }"><circle cx="${ cx }" cy="${ cy }" r="${ R }" /></clipPath>`,
			group( null, cells, { 'clip-path': `url(#ball${ k })`, 'shape-rendering': 'crispEdges' } ),
			circle( cx, cy, R, { fill: 'none', stroke: C.ink, sw: 4 } ),
		], { cls: `band${ k === 0 ? 0 : k < 4 ? 1 : 2 }` } );

	};

	const SUM = 1130, STEP = 64 * 0.6, X0 = O[ 0 ] - 6.5 * STEP, part = ( id, n, label, fill ) => text( X0 + n * STEP, SUM, label, { id, size: 64, weight: 700, mono: true, fill } );

	d.add(
		sphere( 0, 540, 520 ),
		[ 1, 2, 3 ].map( ( k, i ) => sphere( k, 540 + ( i - 1 ) * 190, 725 ) ),
		[ 4, 5, 6, 7, 8 ].map( ( k, i ) => sphere( k, 540 + ( i - 2 ) * 180, 930 ) ),
		part( 'sum0', 0, '1' ), part( 'sum1', 2, '+ 3' ), part( 'sum2', 6, '+ 5' ), part( 'sum3', 10, '= 9', C.sun ),
	);

	const patterns = d.cue( 'They are a set' ), weigh = d.cue( 'Weigh them' );

	tl.set( '#above, #below, #side, .band0, .band1, .band2, #sum0, #sum1, #sum2, #sum3', { opacity: 0 }, 0 );

	// the broad shape of the lighting
	tl.pulse( '#copy2', d.cue( 'Matte surfaces' ), { amount: 1.04 } );
	tl.to( '#above', { opacity: 1, duration: 0.3 }, d.cue( 'bright above' ) );
	tl.to( '#below', { opacity: 1, duration: 0.3 }, d.cue( 'dim below' ) );
	tl.to( '#side', { opacity: 1, duration: 0.3 }, d.cue( 'warmer on one side' ) );
	tl.to( '#above, #below, #side', { opacity: 0, duration: 0.3 }, d.cue( 'Spherical harmonics describe', 0.8 ) );

	// the patterns, band by band
	tl.to( '#rings', { opacity: 0, duration: 0.3 }, patterns - 0.1 );
	tl.to( '.band0, #sum0', { opacity: 1, duration: 0.3 }, d.cue( 'one constant' ) );
	tl.to( '.band1', { opacity: 1, duration: 0.3, stagger: 0.12 }, d.cue( 'three that split' ) );
	tl.to( '#sum1', { opacity: 1, duration: 0.3 }, d.cue( 'three that split' ) );
	tl.to( '.band2', { opacity: 1, duration: 0.3, stagger: 0.1 }, d.cue( 'five that split' ) );
	tl.to( '#sum2', { opacity: 1, duration: 0.3 }, d.cue( 'five that split' ) );
	tl.to( '#sum3', { opacity: 1, duration: 0.3 }, d.cue( 'five that split', 1 ) );

	// weighed and added, band by band
	tl.to( '.band0, .band1, .band2, #sum0, #sum1, #sum2, #sum3', { opacity: 0, duration: 0.3 }, weigh - 0.3 );
	tl.set( '#copy1, #copy2, #bars1, #bars2', { opacity: 0 }, weigh );
	tl.to( '#rings', { opacity: 1, duration: 0.3 }, weigh );
	tl.to( '#copy1, #bars1', { opacity: 1, duration: 0.4 }, d.cue( 'add them up' ) );
	tl.to( '#copy2, #bars2', { opacity: 1, duration: 0.4 }, d.cue( 'you get a blurry copy' ) );
	tl.pulse( '#bars0, #bars1, #bars2', d.cue( 'Nine numbers per' ), { amount: 1.1 } );
	tl.pulse( '#copy2', d.cue( 'the lookup is' ), { amount: 1.04 } );

}
