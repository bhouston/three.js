// Light in two dimensions: every picture of light in the diagrams is computed here, not sketched.
// A scene is circles and boxes on a grid of W by H pixels. A shape has a `light`, the radiance it emits, or is black.
// A picture is a Float64Array of W * H * 3: the radiance that reaches each pixel, averaged over all directions.
// `node shared/flat.js` checks the methods against a reference.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { out } from '../tools/lib.js';

export const W = 320, H = 180;

const TAU = Math.PI * 2;

const AMBER = [ 9, 5.2, 1.8 ], CYAN = [ 1.2, 4.6, 6.5 ];

export const SCENE = [
	{ circle: [ 52, 62, 13 ], light: AMBER },
	{ circle: [ 270, 128, 8 ], light: CYAN },
	{ box: [ 112, 34, 122, 104 ] },
	{ circle: [ 168, 116, 15 ] },
	{ box: [ 196, 40, 232, 50 ] },
	{ circle: [ 236, 92, 5 ] },
	{ box: [ 60, 132, 96, 140 ] },
];

// The first shape that a ray meets before `far`: { t, light }, or null.
export function trace( scene, x, y, dx, dy, near = 0, far = Infinity ) {

	let t = far, hit = null;

	for ( const shape of scene ) {

		let a, b;

		if ( shape.circle ) {

			const [ cx, cy, r ] = shape.circle, ox = x - cx, oy = y - cy, p = ox * dx + oy * dy, q = p * p - ox * ox - oy * oy + r * r;
			if ( q < 0 ) continue;
			const s = Math.sqrt( q );
			a = - p - s; b = - p + s;

		} else {

			const [ x0, y0, x1, y1 ] = shape.box;
			const u0 = ( x0 - x ) / dx, u1 = ( x1 - x ) / dx, v0 = ( y0 - y ) / dy, v1 = ( y1 - y ) / dy;
			a = Math.max( Math.min( u0, u1 ), Math.min( v0, v1 ) );
			b = Math.min( Math.max( u0, u1 ), Math.max( v0, v1 ) );
			if ( ! ( a <= b ) ) continue;

		}

		if ( b < near ) continue;

		const first = Math.max( a, near );
		if ( first < t ) {

			t = first; hit = shape;

		}

	}

	return hit === null ? null : { t, light: hit.light ?? [ 0, 0, 0 ] };

}

export const inside = ( scene, x, y ) => scene.find( ( { circle: c, box: b } ) => c ? ( x - c[ 0 ] ) ** 2 + ( y - c[ 1 ] ) ** 2 < c[ 2 ] ** 2 : x > b[ 0 ] && x < b[ 2 ] && y > b[ 1 ] && y < b[ 3 ] );

// A repeatable random number generator (mulberry32).
export function random( seed ) {

	return () => {

		seed = ( seed + 0x6d2b79f5 ) | 0;
		let t = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

// `rays` rays from every pixel. With `next`, in random directions, otherwise evenly spaced.
export function traced( scene, rays, next ) {

	const out = new Float64Array( W * H * 3 );

	for ( let y = 0, k = 0; y < H; y ++ ) for ( let x = 0; x < W; x ++, k += 3 ) for ( let i = 0; i < rays; i ++ ) {

		const angle = ( i + ( next ? next() * rays : 0.5 ) ) / rays * TAU;
		const hit = trace( scene, x + 0.5, y + 0.5, Math.cos( angle ), Math.sin( angle ) );
		if ( hit ) for ( let c = 0; c < 3; c ++ ) out[ k + c ] += hit.light[ c ] / rays;

	}

	return out;

}

/**
 * Radiance cascades (Sannikov 2023). Cascade n has probes `spacing` * 2^n apart, `directions` * 4^n directions and rays
 * that end at `reach` * 4^n and start where those of cascade n - 1 end. The cascades are merged from far to near, with
 * bilinear interpolation of the four nearest probes. One cascade with an infinite reach is a plain grid of probes.
 */
export function cascades( scene, { spacing = 1, directions = 4, reach = 2, count = 5 } = {} ) {

	let far = null;

	for ( let n = count - 1; n >= 0; n -- ) {

		const s = spacing * 2 ** n, D = directions * 4 ** n, cols = Math.ceil( W / s ), rows = Math.ceil( H / s );
		const start = n === 0 ? 0 : reach * 4 ** ( n - 1 ), end = n === count - 1 ? Infinity : reach * 4 ** n;

		// a probe keeps the mean of the four directions that the next lower cascade reads as one
		const kept = n === 0 ? D : D / 4, share = kept === D ? 1 : 0.25;
		const data = new Float64Array( cols * rows * kept * 3 );

		for ( let j = 0; j < rows; j ++ ) for ( let i = 0; i < cols; i ++ ) {

			const x = ( i + 0.5 ) * s, y = ( j + 0.5 ) * s, base = ( j * cols + i ) * kept * 3;

			for ( let d = 0; d < D; d ++ ) {

				const angle = ( d + 0.5 ) / D * TAU, k = base + ( n === 0 ? d : d >> 2 ) * 3;
				const hit = trace( scene, x, y, Math.cos( angle ), Math.sin( angle ), start, end );

				if ( hit ) for ( let c = 0; c < 3; c ++ ) data[ k + c ] += hit.light[ c ] * share;
				else if ( far ) for ( let c = 0; c < 3; c ++ ) data[ k + c ] += far.sample( x, y, d, c ) * share;

			}

		}

		far = {
			sample( x, y, d, c ) {

				const u = Math.min( Math.max( x / s - 0.5, 0 ), cols - 1 ), v = Math.min( Math.max( y / s - 0.5, 0 ), rows - 1 );
				const i = Math.min( Math.floor( u ), Math.max( cols - 2, 0 ) ), j = Math.min( Math.floor( v ), Math.max( rows - 2, 0 ) ), fu = u - i, fv = v - j;
				const at = ( a, b ) => data[ ( ( j + b ) * cols + i + a ) * kept * 3 + d * 3 + c ];

				return ( at( 0, 0 ) * ( 1 - fu ) + at( 1, 0 ) * fu ) * ( 1 - fv ) + ( at( 0, 1 ) * ( 1 - fu ) + at( 1, 1 ) * fu ) * fv;

			},
			kept
		};

	}

	const out = new Float64Array( W * H * 3 );

	for ( let y = 0, k = 0; y < H; y ++ ) for ( let x = 0; x < W; x ++ ) for ( let c = 0; c < 3; c ++, k ++ ) {

		for ( let d = 0; d < far.kept; d ++ ) out[ k ] += far.sample( x + 0.5, y + 0.5, d, c ) / far.kept;

	}

	return out;

}

// The directions of a sweep: `slopes` of them in each of the eight halves of the four sides, with the angle each stands for.
export function sweepDirections( slopes ) {

	const list = [];

	for ( let side = 0; side < 4; side ++ ) for ( const sign of [ - 1, 1 ] ) for ( let i = 0; i < slopes; i ++ ) {

		list.push( { side, sign, slope: Math.tan( ( i + 0.5 ) / slopes * Math.PI / 4 ), weight: 1 / ( 8 * slopes ) } );

	}

	return list;

}

/**
 * One direction of a sweep: light travels along +x, -x, +y or -y ( `side` 0 to 3 ), one row of cells after the other, and drifts
 * sideways by `slope` of a cell each time. A cell mixes the two cells upwind of it. Returns the light that arrives in each cell.
 */
export function swept( scene, { side, sign, slope }, solid = solids( scene ) ) {

	const out = new Float64Array( W * H * 3 ), vertical = side > 1, reverse = side % 2 === 1;
	const layers = vertical ? H : W, lanes = vertical ? W : H;
	const index = ( layer, lane ) => {

		const l = reverse ? layers - 1 - layer : layer; return vertical ? l * W + lane : lane * W + l;

	};

	let front = new Float64Array( lanes * 3 ), next = new Float64Array( lanes * 3 );

	for ( let layer = 0; layer < layers; layer ++ ) {

		for ( let lane = 0; lane < lanes; lane ++ ) {

			const cell = index( layer, lane ), shape = solid[ cell ], up = lane - sign;

			for ( let c = 0; c < 3; c ++ ) {

				const light = front[ lane * 3 + c ] * ( 1 - slope ) + ( up >= 0 && up < lanes ? front[ up * 3 + c ] : 0 ) * slope;

				out[ cell * 3 + c ] = shape ? ( shape.light?.[ c ] ?? 0 ) : light;
				next[ lane * 3 + c ] = out[ cell * 3 + c ];

			}

		}

		[ front, next ] = [ next, front ];

	}

	return out;

}

export const solids = ( scene ) => Array.from( { length: W * H }, ( _, k ) => inside( scene, k % W + 0.5, Math.floor( k / W ) + 0.5 ) );

// The sum of the sweeps of all directions.
export function sweeps( scene, slopes ) {

	const out = new Float64Array( W * H * 3 ), solid = solids( scene );

	for ( const direction of sweepDirections( slopes ) ) swept( scene, direction, solid ).forEach( ( v, k ) => {

		out[ k ] += v * direction.weight;

	} );

	return out;

}

export const rmse = ( a, b, scene = SCENE ) => {

	const solid = solids( scene );
	let sum = 0, n = 0;
	for ( let k = 0; k < a.length; k ++ ) if ( ! solid[ Math.floor( k / 3 ) ] ) {

		sum += ( a[ k ] - b[ k ] ) ** 2; n ++;

	}

	return Math.sqrt( sum / n );

};

const once = new Map(), source = fs.readFileSync( fileURLToPath( import.meta.url ) );

// The result of `fn`, computed once and kept in <out>/flat/: several diagrams show the same pictures, and a preview runs again and again.
// ponytail: the key is this file and the text of `fn`, not the constants that `fn` reads elsewhere. Delete <out>/flat/ after changing those.
export function cached( key, fn ) {

	if ( ! once.has( key ) ) {

		const file = path.join( out, 'flat', `${ key }-${ crypto.createHash( 'sha256' ).update( source ).update( String( fn ) ).digest( 'hex' ).slice( 0, 12 ) }.bin` );

		if ( fs.existsSync( file ) ) {

			once.set( key, v8.deserialize( fs.readFileSync( file ) ) );

		} else {

			once.set( key, fn() );
			fs.mkdirSync( path.dirname( file ), { recursive: true } );
			fs.writeFileSync( file + process.pid, v8.serialize( once.get( key ) ) );
			fs.renameSync( file + process.pid, file );

		}

	}

	return once.get( key );

}

/**
 * A picture as an <image>, in the rectangle [ x, y, w, h ] of the frame, with its pixels visible. The shapes are drawn as they
 * are: a light in its colour, the others in grey. `exposure` scales the light before a filmic curve.
 */
export function picture( data, [ x, y, w, h ], { scene = SCENE, exposure = 1.6, id = '' } = {} ) {

	const png = new PNG( { width: W, height: H } ), solid = scene ? solids( scene ) : [];

	for ( let k = 0; k < W * H; k ++ ) for ( let c = 0; c < 4; c ++ ) {

		const shape = solid[ k ];
		const v = c === 3 ? 255 : shape && ! shape.light ? [ 92, 100, 112 ][ c ] : 255 * ( 1 - Math.exp( - ( shape ? shape.light[ c ] * 0.45 : data[ k * 3 + c ] * exposure ) ) ) ** ( 1 / 2.2 );
		png.data[ k * 4 + c ] = Math.round( v );

	}

	return `<image${ id && ` id="${ id }"` } x="${ x }" y="${ y }" width="${ w }" height="${ h }" preserveAspectRatio="none" style="image-rendering: pixelated" href="data:image/png;base64,${ PNG.sync.write( png ).toString( 'base64' ) }" />`;

}

// The pictures of the video, all of the one scene.
export const pictures = {
	reference: () => cached( 'reference', () => traced( SCENE, 512 ) ),
	noisy: () => cached( 'noisy', () => traced( SCENE, 8, random( 7 ) ) ),
	coarse: () => cached( 'coarse', () => cascades( SCENE, { spacing: 20, directions: 256, reach: Infinity, count: 1 } ) ),
	streaks: () => cached( 'streaks', () => cascades( SCENE, { spacing: 1, directions: 12, reach: Infinity, count: 1 } ) ),
	cascades: () => cached( 'cascades', () => cascades( SCENE ) ),
	sweep: ( slopes ) => cached( 'sweep' + slopes, () => sweeps( SCENE, slopes ) ),
	beam: () => cached( 'beam', () => swept( SCENE, { side: 0, sign: 1, slope: 0.38 } ) ),
};

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const reference = pictures.reference(), error = ( data ) => rmse( data, reference );
	const table = { noisy: error( pictures.noisy() ), coarse: error( pictures.coarse() ), streaks: error( pictures.streaks() ), cascades: error( pictures.cascades() ), sweep1: error( pictures.sweep( 1 ) ), sweep8: error( pictures.sweep( 8 ) ) };
	console.table( table );

	if ( ! ( table.cascades < table.noisy && table.cascades < table.streaks && table.sweep8 < table.sweep1 && table.sweep8 < table.noisy ) ) throw new Error( 'A method is worse than what the video says it improves on.' );

}
