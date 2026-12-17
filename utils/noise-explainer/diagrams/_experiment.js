import fs from 'node:fs';
import path from 'node:path';
import { out as output } from '../tools/lib.js';
import FFT from 'fft.js';
import { PNG } from 'pngjs';
import { C } from '../shared/draw.js';
import { hash, ign, random } from '../shared/noise.js';
import { fract, golden, range } from './_gold.js';

export const ranks = [[ 0, 0 ], [ 2, 3 ], [ 3, 1 ], [ 1, 2 ]];
const pixel = ( x, y ) => hash( x, y )[ 0 ];
const block = ( x, y ) => fract( pixel( x >> 1, y >> 1 ) + ranks[ 2 * ( y % 2 ) + x % 2 ][ 0 ] / 4 );

// Red channel and cycle offset from the FAST sampler in three.js PR #35244.
function atlas( name ) {

	const file = path.join( output, 'fast', 'gauss1-ema01-' + name + '.png' );
	const { width, height, data } = PNG.sync.read( fs.readFileSync( file ) );
	if ( width !== 256 || height !== 4096 ) throw new Error( 'Expected a 256×4096 FAST atlas' );
	return ( x, y, frame = 0 ) => {

		const cycle = Math.floor( frame / 32 );
		const u = ( x + 37 * cycle ) % 128;
		const v = ( y + 71 * cycle ) % 128 + frame % 32 * 128;
		return ( data[ 4 * ( v * width + u ) ] + 0.5 ) / 256;

	};

}

export const temporal = atlas( 'spatio-temporal' );
export const spatial = atlas( 'spatial' );

export const methods = [
	{ name: 'Fresh draws', fill: C.bounce, start: pixel, fresh: true },
	{ name: 'Hash + R1', fill: C.violet, start: pixel },
	{ name: 'IGN + R1', fill: C.sun, start: ign },
	{ name: 'Shifted 2×2 + R1', fill: C.good, start: block },
	{ name: 'FAST blue', fill: '#f18bc4', start: temporal, volume: true },
];

const N = 128, count = N * N;
const field = fn => Float64Array.from( { length: count }, ( _, i ) => fn( i % N, i >> 7 ) );

export function patch( x, y, size, values ) {

	const png = new PNG( { width: N, height: N } );
	values.forEach( ( v, i ) => {

		const c = Math.round( 255 * Math.max( 0, Math.min( 1, v ) ) );
		png.data.set( [ c, c, c, 255 ], i * 4 );

	} );

	return `<image x="${ x }" y="${ y }" width="${ size }" height="${ size }" style="image-rendering:pixelated" href="data:image/png;base64,${ PNG.sync.write( png ).toString( 'base64' ) }"/>`;

}

// Transform rows, then columns. Average power, not complex amplitudes, across phase changes.
export function spectrum( start ) {

	const fft = new FFT( N ), row = fft.createComplexArray(), out = fft.createComplexArray();
	const power = new Float64Array( count ), data = new Float64Array( 2 * count );
	const hann = range( N, i => Math.sin( Math.PI * i / N ) ** 2 );
	let image;

	for ( let f = 0; f < 16; f ++ ) {

		const scroll = start === ign ? f * 5.588238 : 0;
		const signal = field( ( x, y ) => Math.cos( 2 * Math.PI * ( start === temporal ? start( x, y, f ) : start( x + scroll, y + scroll ) + golden( f ) ) ) );
		if ( f === 0 ) image = signal.map( v => 0.5 + 0.5 * v );
		const mean = signal.reduce( ( a, b ) => a + b ) / count;
		signal.forEach( ( v, i ) => {

			data[ 2 * i ] = ( v - mean ) * hann[ i % N ] * hann[ i >> 7 ];
			data[ 2 * i + 1 ] = 0;

		} );

		for ( const stride of [ 1, N ] ) for ( let j = 0; j < N; j ++ ) {

			const base = j * N / stride;
			for ( let k = 0; k < 2 * N; k ++ ) row[ k ] = data[ 2 * ( base + ( k >> 1 ) * stride ) + k % 2 ];
			fft.transform( out, row );
			for ( let k = 0; k < 2 * N; k ++ ) data[ 2 * ( base + ( k >> 1 ) * stride ) + k % 2 ] = out[ k ];

		}

		for ( let i = 0; i < count; i ++ ) power[ i ^ ( count / 2 + N / 2 ) ] += data[ 2 * i ] ** 2 + data[ 2 * i + 1 ] ** 2;

	}

	const peak = power.indexOf( Math.max( ...power ) );
	const mean = power.reduce( ( a, b ) => a + b ) / count;
	return { image, plot: power.map( p => Math.log10( 1 + 20 * p / mean ) / 3 ), dx: peak % N - 64, dy: ( peak >> 7 ) - 64 };

}

// Identical separable 1:2:1 reconstruction for the estimate and the exact intensity.
function blur( values ) {

	for ( const stride of [ 1, N ] ) values = values.map( ( v, i ) => ( ( values[ i - stride ] ?? 0 ) + 2 * v + ( values[ i + stride ] ?? 0 ) ) / 4 );
	return values;

}

let results;

export function experiment( variants = methods ) {

	if ( results && variants === methods ) return results;

	const target = field( ( x, y ) => {

		const u = ( x - 63.5 ) / 61, v = ( y - 63.5 ) / 61, z2 = 1 - u * u - v * v;
		return z2 < 0 ? 0 : 0.09 + 0.9 * Math.max( 0, ( - 2 * u - 2 * v + Math.sqrt( z2 ) ) / 3 );

	} );
	const reference = blur( target );
	const series = variants.map( ( { start, fresh, volume, ...style } ) => {

		const shifts = field( start ), hits = new Float64Array( count ), next = random( 42 );
		const frames = [];

		for ( let n = 1; n <= 1024; n ++ ) {

			const step = golden( n - 1 );
			for ( let i = 0; i < count; i ++ ) {

				const sample = volume ? start( i % N, i >> 7, n - 1 ) : fresh && n > 1 ? next() : fract( shifts[ i ] + step );
				if ( sample < target[ i ] ) hits[ i ] ++;

			}

			if ( ( n & ( n - 1 ) ) !== 0 ) continue;
			const image = blur( hits.map( v => v / n ) );
			const error = Math.sqrt( image.reduce( ( sum, v, i ) => sum + ( v - reference[ i ] ) ** 2, 0 ) / count );
			frames.push( { n, image, error } );

		}

		return { ...style, frames, reference };

	} );

	if ( variants === methods ) results = series;
	return series;

}
