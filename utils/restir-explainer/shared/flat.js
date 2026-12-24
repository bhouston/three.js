// ReSTIR GI in two dimensions, so the diagrams draw computed rays, reservoirs and pixels instead of sketched ones.
// The camera sees a row of points on the floor of a room. A low sun shines through a window onto a small patch of the
// opposite wall, and nearly all of the bounced light on the floor comes from that patch. Units are pixels of the frame.
// `node shared/flat.js` checks the estimators against the integral, and `node shared/flat.js --curves` writes curves.json: the light
// along the floor, averaged over many runs, that diagrams/jac-1.js and vis-1.js plot.

import { execFile } from 'child_process';
import fs from 'fs';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

export const ROOM = { left: 150, right: 1770, top: 190, floor: 680 };
export const PATCH = { x: ROOM.right, y0: 330, y1: 420 };
export const WINDOW = { x: ROOM.left, y0: 222, y1: 312 };
export const BLOCK = { x0: 960, x1: 1040, y: 590 };

const LIT = 12, DIM = 0.35; // the light that leaves the patch, and the rest of the room

const { left, right, top, floor } = ROOM;

// a wall: two ends and the normal into the room
const WALLS = [
	[ left, floor, right, floor, 0, - 1 ], [ left, top, right, top, 0, 1 ], [ left, top, left, floor, 1, 0 ], [ right, top, right, floor, - 1, 0 ],
	[ BLOCK.x0, BLOCK.y, BLOCK.x0, floor, - 1, 0 ], [ BLOCK.x1, BLOCK.y, BLOCK.x1, floor, 1, 0 ], [ BLOCK.x0, BLOCK.y, BLOCK.x1, BLOCK.y, 0, - 1 ],
];

export function randomizer( seed ) {

	let a = seed >>> 0;

	return () => {

		a = ( a + 0x6D2B79F5 ) | 0;
		let t = Math.imul( a ^ ( a >>> 15 ), 1 | a );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

export const isPatch = ( { x, y }, patch = PATCH ) => Math.abs( x - patch.x ) < 0.5 && y > patch.y0 && y < patch.y1;

// The first surface along a ray from a point of the floor. `angle` is from the normal, positive to the right.
export function trace( x, angle, patch = PATCH ) {

	const dx = Math.sin( angle ), dy = - Math.cos( angle ), oy = floor - 1e-3;
	let best = Infinity, hit = null;

	for ( const [ x0, y0, x1, y1, nx, ny ] of WALLS ) {

		const facing = dx * nx + dy * ny;
		if ( facing >= - 1e-9 ) continue;

		const t = ( ( x0 - x ) * nx + ( y0 - oy ) * ny ) / facing;
		const px = x + dx * t, py = oy + dy * t;

		if ( t > 1e-3 && t < best && px >= Math.min( x0, x1 ) - 1e-6 && px <= Math.max( x0, x1 ) + 1e-6 && py >= Math.min( y0, y1 ) - 1e-6 && py <= Math.max( y0, y1 ) + 1e-6 ) {

			best = t;
			hit = { x: px, y: py, nx, ny };

		}

	}

	hit.light = isPatch( hit, patch ) ? LIT : DIM;
	return hit;

}

// How a point of the scene sits as seen from a point of the floor: the cosine there, and the angle that a unit of its surface covers.
function view( x, point ) {

	const dx = point.x - x, dy = point.y - floor, r = Math.hypot( dx, dy );
	return { cos: Math.max( 0, - dy / r ), angle: Math.max( 0, - ( dx * point.nx + dy * point.ny ) / r ) / r, theta: Math.atan2( dx, - dy ), r };

}

export function visible( x, point ) {

	// merging asks for the same pairs again and again
	const known = point.seen ??= new Map();
	if ( known.has( x ) ) return known.get( x );

	const { theta, r } = view( x, point ), hit = trace( x, theta ), result = Math.hypot( hit.x - x, hit.y - floor ) > r - 0.5;
	known.set( x, result );
	return result;

}

// The bounced light at a point of the floor, integrated.
export function reference( x, patch = PATCH, steps = 4000 ) {

	let sum = 0;

	for ( let i = 0; i < steps; i ++ ) {

		const u = ( i + 0.5 ) / steps * 2 - 1; // cosine-weighted
		sum += trace( x, Math.asin( u ), patch ).light * 2;

	}

	return sum / steps;

}

export const PIXELS = 60;

// the floor point of a pixel, with the pixels under the block left out
export const pixelX = ( i ) => left + ( right - left ) * ( i + 0.5 ) / PIXELS;
export const covered = ( i ) => pixelX( i ) > BLOCK.x0 - 2 && pixelX( i ) < BLOCK.x1 + 2;

// A reservoir is { point, W, count }: the sample point it kept, its contribution weight per unit of surface, and how many samples it stands for.
// The target is the light a sample brings to a pixel. With `fair` it knows about shadows, as the unbiased version does.
const target = ( x, point, fair ) => {

	const { cos, angle } = view( x, point );
	return fair && ! visible( x, point ) ? 0 : point.light * cos * angle;

};

function initial( x, random, patch ) {

	const u = random() * 2 - 1, point = trace( x, Math.asin( u ), patch ), { cos, angle } = view( x, point );
	return { x, point, W: 1 / Math.max( 1e-9, cos / 2 * angle ), count: 1 }; // 1 over the density per unit of surface

}

// The light that a reservoir gives a point of the floor, without a shadow ray.
export const light = ( x, { point, W } ) => W * target( x, point, false );

// Merges reservoirs at `x`, with the balance heuristic. `jacobian` false forgets that the patch looks different from another pixel.
function merge( x, inputs, random, { fair, jacobian = true } ) {

	let sum = 0, chosen = null, count = 0;

	for ( const input of inputs ) {

		count += input.count;
		if ( input.W === 0 ) continue;

		const own = target( x, input.point, fair );
		if ( own === 0 ) continue;

		let total = 0;
		for ( const other of inputs ) total += other.count * target( other.x, input.point, fair );
		if ( total === 0 ) continue;

		const scale = jacobian ? 1 : view( input.x, input.point ).angle / view( x, input.point ).angle;
		const weight = input.count * target( input.x, input.point, fair ) / total * own * input.W * scale;

		sum += weight;
		if ( random() * sum < weight ) chosen = input.point;

	}

	return { x, point: chosen ?? inputs[ 0 ].point, W: chosen === null ? 0 : sum / target( x, chosen, fair ), count };

}

/**
 * The state of all pixels over a number of frames.
 *
 * @param {Object} options - `temporal`, `spatial`, `fair`, `jacobian`, `shadowRay`, the `cap` of the count, `radius` in pixels, `neighbors`, a `seed`,
 * and `patchAt( frame )`, where the lit patch is.
 * @return {Array<Array<Object>>} Per frame and pixel { x, fresh, kept, final, value }: the point on the floor, the new sample, the reservoir after each step, and the light.
 */
export function run( { frames = 1, temporal = false, spatial = false, fair = true, jacobian = true, shadowRay = true, cap = 20, radius = 8, neighbors = 3, seed = 1, patchAt = () => PATCH } = {} ) {

	const random = randomizer( seed ), result = [];
	let history = null;

	for ( let frame = 0; frame < frames; frame ++ ) {

		const patch = patchAt( frame );
		const fresh = Array.from( { length: PIXELS }, ( _, i ) => covered( i ) ? null : initial( pixelX( i ), random, patch ) );
		const kept = fresh.map( ( item, i ) => item === null || ! temporal || history === null ? item : merge( item.x, [ item, { ...history[ i ], count: Math.min( cap, history[ i ].count ) } ], random, { fair, jacobian } ) );
		const from = kept.map( () => [] );

		const final = kept.map( ( item, i ) => {

			if ( item === null || ! spatial ) return item;

			for ( let n = 0; n < neighbors; n ++ ) {

				const j = i + Math.round( ( random() * 2 - 1 ) * radius );
				if ( j !== i && kept[ j ] && ! from[ i ].includes( j ) ) from[ i ].push( j );

			}

			return merge( item.x, [ item, ...from[ i ].map( ( j ) => kept[ j ] ) ], random, { fair, jacobian } );

		} );

		result.push( final.map( ( item, i ) => item === null ? null : {
			x: item.x, fresh: fresh[ i ], kept: kept[ i ], final: item, from: from[ i ],
			value: light( item.x, item ) * ( shadowRay && ! visible( item.x, item.point ) ? 0 : 1 ),
		} ) );

		history = kept;

	}

	return result;

}

// The mean of the last frame over many runs, per pixel.
export function average( options, runs ) {

	const sums = new Array( PIXELS ).fill( 0 );
	for ( let i = 0; i < runs; i ++ ) run( { ...options, seed: 1000 + i } ).at( - 1 ).forEach( ( pixel, j ) => sums[ j ] += ( pixel?.value ?? 0 ) / runs );
	return sums;

}

// The relative root mean square error of one run against the integral.
export function error( options, runs = 40 ) {

	let sum = 0, scale = 0;
	const truth = Array.from( { length: PIXELS }, ( _, i ) => covered( i ) ? null : reference( pixelX( i ) ) );

	for ( let i = 0; i < runs; i ++ ) run( { ...options, seed: 5000 + i } ).at( - 1 ).forEach( ( pixel, j ) => {

		if ( pixel === null ) return;
		sum += ( pixel.value - truth[ j ] ) ** 2;
		scale += truth[ j ] ** 2;

	} );

	return Math.sqrt( sum / scale );

}

const isMain = process.argv[ 1 ] === fileURLToPath( import.meta.url );

if ( isMain && process.argv.includes( '--curves' ) ) {

	const reuse = { temporal: true, spatial: true, frames: 4, radius: 10, neighbors: 4 }, wide = { ...reuse, radius: 14, neighbors: 5, fair: false };
	const all = { right: [ reuse, 1200 ], noJacobian: [ { ...reuse, jacobian: false }, 1200 ], leak: [ { ...wide, shadowRay: false }, 2400 ], checked: [ wide, 2400 ] };

	if ( process.argv[ 3 ] !== undefined ) {

		console.log( JSON.stringify( average( ...all[ process.argv[ 3 ] ] ).map( ( value ) => + value.toFixed( 3 ) ) ) );

	} else {

		// a process for each curve

		const jobs = Object.keys( all ).map( ( name ) => promisify( execFile )( process.execPath, [ fileURLToPath( import.meta.url ), '--curves', name ] ).then( ( { stdout } ) => [ name, JSON.parse( stdout ) ] ) );
		fs.writeFileSync( new URL( 'curves.json', import.meta.url ), JSON.stringify( Object.fromEntries( await Promise.all( jobs ) ) ) + '\n' );

	}

} else if ( isMain ) {

	const truth = Array.from( { length: PIXELS }, ( _, i ) => covered( i ) ? 0 : reference( pixelX( i ) ) );
	const total = ( list ) => list.reduce( ( a, b ) => a + b, 0 );
	const ratio = ( options, runs ) => total( average( options, runs ) ) / total( truth );
	const cases = { 'one ray': [ {}, 6000 ], temporal: [ { temporal: true, frames: 12 }, 1200 ], spatial: [ { spatial: true }, 3000 ], both: [ { temporal: true, spatial: true, frames: 12 }, 1200 ] };

	for ( const [ name, [ options, runs ]] of Object.entries( cases ) ) {

		const value = ratio( options, runs );
		console.log( `${ name }: mean / integral ${ value.toFixed( 3 ) }, error ${ error( options ).toFixed( 2 ) }` );
		if ( Math.abs( value - 1 ) > 0.03 ) throw new Error( `${ name } is biased.` );

	}

	for ( const [ name, options ] of Object.entries( { 'no jacobian': { jacobian: false }, 'no shadows in the weights': { fair: false }, 'no shadow ray either': { fair: false, shadowRay: false } } ) ) {

		const list = average( { temporal: true, spatial: true, frames: 12, ...options }, 800 );
		console.log( `${ name }: mean / integral ${ ( total( list ) / total( truth ) ).toFixed( 3 ) }; per pixel ${ list.map( ( v, i ) => truth[ i ] ? ( v / truth[ i ] ).toFixed( 1 ) : '-' ).join( ' ' ) }` );

	}

	console.log( 'integral', truth.map( ( v ) => v.toFixed( 1 ) ).join( ' ' ) );

}
