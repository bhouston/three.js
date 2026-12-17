// The noise of the video, on the CPU, so that every point, pixel and curve a diagram draws is computed and true.
// Values are in [0, 1) unless said otherwise. `node shared/noise.js` checks it.

const fract = ( v ) => v - Math.floor( v );
const u32 = ( v ) => v >>> 0;

// The real root of x ** ( d + 1 ) = x + 1: the golden ratio for d = 1, the plastic number for d = 2 (Roberts 2018).
export function phi( d ) {

	let x = 2;
	for ( let i = 0; i < 40; i ++ ) x = Math.pow( 1 + x, 1 / ( d + 1 ) );
	return x;

}

// The steps of the R_d sequence as 0.32 fixed point integers.
export const rSteps = ( d ) => Array.from( { length: d }, ( _, k ) => Math.round( fract( 1 / phi( d ) ** ( k + 1 ) ) * 2 ** 32 ) );

// A Kronecker (Weyl) sequence in fixed point: one integer multiply, the overflow is the wrap.
export const kronecker = ( index, step ) => u32( Math.imul( index, step ) ) / 2 ** 32;

// Sample `index` of the R_d sequence.
export const rSequence = ( index, d ) => rSteps( d ).map( ( step ) => kronecker( index, step ) );

// The same in floating point with any steps (fractions, primes, the golden ratio twice): for the counterexamples.
export const additive = ( index, steps, start = 0 ) => steps.map( ( step ) => fract( start + index * step ) );

// pcg4d, Jarzynski and Olano 2020, "Hash Functions for GPU Rendering". Four integers in, four out.
export function pcg4d( x, y, z = 0, w = 0 ) {

	const v = [ x, y, z, w ].map( ( c ) => u32( Math.imul( c, 1664525 ) + 1013904223 ) );

	const mix = () => {

		v[ 0 ] = u32( v[ 0 ] + Math.imul( v[ 1 ], v[ 3 ] ) );
		v[ 1 ] = u32( v[ 1 ] + Math.imul( v[ 2 ], v[ 0 ] ) );
		v[ 2 ] = u32( v[ 2 ] + Math.imul( v[ 0 ], v[ 1 ] ) );
		v[ 3 ] = u32( v[ 3 ] + Math.imul( v[ 1 ], v[ 2 ] ) );

	};

	mix();
	for ( let i = 0; i < 4; i ++ ) v[ i ] = u32( v[ i ] ^ ( v[ i ] >>> 16 ) );
	mix();

	return v;

}

// Four independent white-noise values of a pixel.
export const hash = ( x, y, seed = 0 ) => pcg4d( x, y, seed, 0x9e3779b9 ).map( ( v ) => v / 2 ** 32 );

// The proper setup: a hashed start per pixel and dimension (a Cranley-Patterson rotation) of the R4 sequence over frames.
export function rotated( x, y, frame, seed = 0 ) {

	const steps = rSteps( 4 );
	return pcg4d( x, y, seed, 0x9e3779b9 ).map( ( v, k ) => u32( v + Math.imul( frame, steps[ k ] ) ) / 2 ** 32 );

}

// The one-liner built on a sine: fract( sin( dot( p, ( 12.9898, 78.233 ) ) ) * 43758.5453 ), in single precision as a GPU would.
export const sineHash = ( x, y ) => fract( Math.fround( Math.sin( Math.fround( x * 12.9898 + y * 78.233 ) ) ) * 43758.5453 );

// Interleaved gradient noise, Jimenez 2014. One dimension, even in every 3 by 3 block.
export const ign = ( x, y ) => fract( 52.9829189 * fract( 0.06711056 * x + 0.00583715 * y ) );

// A plain lattice (plane wave): fract( x * a + y * b ).
export const lattice = ( x, y, a = 1 / phi( 2 ), b = 1 / phi( 2 ) ** 2 ) => fract( x * a + y * b );

// The incorrect setup the video shows: one lattice value per pixel feeds all four dimensions, in a 32 by 32 tile
// that only shifts from frame to frame.
export function oneSource( x, y, frame = 0, tile = 32 ) {

	const P = phi( 2 ), [ ox, oy ] = rSequence( frame, 2 );
	const t = lattice( ( x + Math.floor( ox * tile ) ) % tile, ( y + Math.floor( oy * tile ) ) % tile ) ;

	return [ fract( t ), fract( t * 2 / P ), fract( t * 3 * P * 0.4198754210 ), fract( t * 4 / P ** 2 ) ];

}

// The tables of the incorrect setup over frames: six slice rotations and four step offsets, both indexed by the frame.
export const ROTATIONS = [ 60, 300, 180, 240, 120, 0 ], OFFSETS = [ 0, 0.5, 0.25, 0.75 ];
export const tables = ( frame ) => [ ROTATIONS[ frame % 6 ] / 360, OFFSETS[ frame % 4 ] ];

// A seeded generator for "random" in a diagram (mulberry32): Math.random() is not allowed, a frame must be reproducible.
export function random( seed = 1 ) {

	let a = seed >>> 0;

	return () => {

		a = u32( a + 0x6d2b79f5 );
		let t = Math.imul( a ^ ( a >>> 15 ), a | 1 );
		t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
		return u32( t ^ ( t >>> 14 ) ) / 2 ** 32;

	};

}

// The gaps between n sorted points on the circle, for the three-gap theorem.
export function gaps( points ) {

	const sorted = [ ...points ].sort( ( a, b ) => a - b );
	return sorted.map( ( p, i ) => i + 1 < sorted.length ? sorted[ i + 1 ] - p : 1 - p + sorted[ 0 ] );

}

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( ok, what ) => { if ( ! ok ) throw new Error( what ); };

	assert( Math.abs( phi( 1 ) - 1.6180339887 ) < 1e-9 && Math.abs( phi( 2 ) - 1.3247179572 ) < 1e-9, 'phi' );
	assert( rSteps( 1 )[ 0 ] === 2654435769 && String( rSteps( 2 ) ) === '3242174889,2447445414', 'steps' );
	assert( String( rSteps( 4 ) ) === '3679390609,3152041523,2700274806,2313257605', 'R4 steps' );

	const sizes = new Set( gaps( Array.from( { length: 50 }, ( _, i ) => kronecker( i, rSteps( 1 )[ 0 ] ) ) ).map( ( g ) => g.toFixed( 6 ) ) );
	assert( sizes.size <= 3, 'three gaps' );

	assert( new Set( Array.from( { length: 1000 }, ( _, f ) => String( tables( f ) ) ) ).size === 12, 'twelve pairs' );

	let mean = 0;
	for ( let i = 0; i < 4096; i ++ ) mean += hash( i % 64, i >> 6 )[ 2 ] / 4096;
	assert( Math.abs( mean - 0.5 ) < 0.02, 'hash mean' );

	console.log( 'noise.js: ok' );

}
