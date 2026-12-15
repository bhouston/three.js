// Shadows in two dimensions, so that the diagrams are computed and not drawn by hand.
// The world is x to the right and y up, with the floor at y = 0. A scene is
// { light: { x, y, r }, boxes: [ { x0, y0, x1, y1 } ], floor: [ x0, x1 ] }: the light is a horizontal segment
// of half width r that looks straight down, so the depth of a point is light.y - y.
// Run `node shared/shadow2d.js` to check it.

import { C, circle, group, line, polygon, rect } from './draw.js';

const BIAS = 0.02;

// The distance along a ray from `o` in direction `d` to the first box or the floor, or Infinity.
export function castRay( scene, o, d ) {

	let best = Infinity;

	if ( d.y < 0 ) {

		const t = - o.y / d.y, x = o.x + d.x * t;
		if ( t > 1e-6 && x >= scene.floor[ 0 ] && x <= scene.floor[ 1 ] ) best = t;

	}

	for ( const box of scene.boxes ) {

		let t0 = 1e-6, t1 = best;

		for ( const [ origin, direction, min, max ] of [[ o.x, d.x, box.x0, box.x1 ], [ o.y, d.y, box.y0, box.y1 ]] ) {

			if ( Math.abs( direction ) < 1e-12 ) {

				if ( origin < min || origin > max ) t1 = - 1;
				continue;

			}

			const a = ( min - origin ) / direction, b = ( max - origin ) / direction;
			t0 = Math.max( t0, Math.min( a, b ) );
			t1 = Math.min( t1, Math.max( a, b ) );

		}

		if ( t0 <= t1 ) best = Math.min( best, t0 );

	}

	return best;

}

// Whether nothing of the scene is between the points `a` and `b`.
export function visible( scene, a, b ) {

	const d = { x: b.x - a.x, y: b.y - a.y };
	return castRay( scene, a, d ) >= 1 - 1e-4;

}

// The point of the light at `s` in -1..1 along it.
export const lightPoint = ( scene, s ) => ( { x: scene.light.x + s * scene.light.r, y: scene.light.y } );

// The fraction of the light that the point `p` sees: the reference that the filters approximate.
export function truth( scene, p, samples = 96 ) {

	const from = { x: p.x, y: p.y + 1e-3 };
	let lit = 0;

	for ( let i = 0; i < samples; i ++ ) if ( visible( scene, from, lightPoint( scene, ( i + 0.5 ) / samples * 2 - 1 ) ) ) lit ++;

	return lit / samples;

}

/**
 * The shadow map of the light: `n` texels over the tangents -tan..tan around straight down.
 * `depth[ i ]` is the depth of what texel i sees from the center of the light, `hits[ i ]` is that point.
 */
export function makeMap( scene, n = 32, tan = 1.2 ) {

	const depth = new Float64Array( n ), hits = [], origin = { x: scene.light.x, y: scene.light.y };

	for ( let i = 0; i < n; i ++ ) {

		const u = ( ( i + 0.5 ) / n * 2 - 1 ) * tan, t = castRay( scene, origin, { x: u, y: - 1 } );

		depth[ i ] = t; // the direction has a depth of 1, so t is the depth
		hits.push( { x: origin.x + u * t, y: origin.y - t } );

	}

	return { n, tan, depth, hits };

}

// Where the point `p` lands in the map: its tangent u, its depth z, and its texel i (which can be outside 0..n-1).
export function project( scene, map, p ) {

	const z = scene.light.y - p.y, u = ( p.x - scene.light.x ) / z;

	return { u, z, i: Math.floor( ( u / map.tan + 1 ) / 2 * map.n ) };

}

export const texelU = ( map, i ) => ( ( i + 0.5 ) / map.n * 2 - 1 ) * map.tan;

const stored = ( map, i ) => map.depth[ Math.min( map.n - 1, Math.max( 0, i ) ) ];

// The basic shadow map: one read and one comparison. 1 is lit.
export function hard( scene, map, p ) {

	const { z, i } = project( scene, map, p );
	return z > stored( map, i ) + BIAS ? 0 : 1;

}

// PCF: the comparison at the texels within `radius` texels, averaged.
export function pcf( scene, map, p, radius = 2 ) {

	const { z, i } = project( scene, map, p ), taps = [];

	for ( let k = - radius; k <= radius; k ++ ) taps.push( { i: i + k, lit: z <= stored( map, i + k ) + BIAS } );

	return { visibility: taps.filter( ( tap ) => tap.lit ).length / taps.length, taps };

}

/**
 * PCSS. `search` is the blocker search (its texels, and which of them are closer to the light),
 * `blocker` the average depth of those, or null when there are none, `penumbra` the width of the penumbra
 * at the receiver in world units, and `filter` the PCF of that width.
 */
export function pcss( scene, map, p, { near = 0.5 } = {} ) {

	const { u, z, i } = project( scene, map, p ), perTexel = map.n / ( 2 * map.tan );

	// the light seen from the receiver, on the near plane: Fernando's search region
	const searchRadius = Math.max( 1, Math.round( scene.light.r * ( 1 / near - 1 / z ) * perTexel * 0.5 ) );
	const search = [];

	for ( let k = - searchRadius; k <= searchRadius; k ++ ) search.push( { i: i + k, depth: stored( map, i + k ), blocked: stored( map, i + k ) < z - BIAS } );

	const blockers = search.filter( ( tap ) => tap.blocked );

	if ( blockers.length === 0 ) return { u, z, visibility: 1, search, blocker: null, penumbra: 0, filter: { radius: 0, taps: [] } };

	const blocker = blockers.reduce( ( sum, tap ) => sum + tap.depth, 0 ) / blockers.length;

	// similar triangles: the width of the light times ( receiver - blocker ) / blocker
	const penumbra = 2 * scene.light.r * ( z - blocker ) / blocker;
	const radius = Math.max( 0, Math.round( penumbra / 2 / z * perTexel ) );
	const filter = pcf( scene, map, p, radius );

	return { u, z, visibility: filter.visibility, search, blocker, penumbra, filter: { radius, taps: filter.taps } };

}

/**
 * RTSS: one ray from `p` to `target`, a point of the light, marched through the map from the light to the receiver.
 * A sample is { x, y, z, stored, state }: `clear` in front of the stored depth, `hit` when it went under it within
 * the step, or `behind` a nearer occluder, where the map cannot say. The steps are closer together near the receiver.
 */
// ponytail: `behind` samples are let through; the filter in three.js extrapolates the hidden surface there.
export function rtss( scene, map, p, target, steps = 8 ) {

	const samples = [];
	let blocked = false, previous = scene.light.y - target.y;

	for ( let k = 0; k < steps && ! blocked; k ++ ) {

		const f = ( 1 - ( k + 0.5 ) / steps ) ** 2;
		const q = { x: p.x + ( target.x - p.x ) * f, y: p.y + ( target.y - p.y ) * f };
		const { z, i } = project( scene, map, q ), depth = stored( map, i ), gap = z - depth - BIAS;
		const state = gap <= 0 ? 'clear' : gap <= ( z - previous ) * 1.05 ? 'hit' : 'behind';

		samples.push( { ...q, z, stored: depth, state } );
		blocked = state === 'hit';
		previous = z;

	}

	return { blocked, samples };

}

// The visibility of RTSS with `rays` rays spread over the light.
export function rtssVisibility( scene, map, p, rays = 16, steps = 12 ) {

	let lit = 0;

	for ( let k = 0; k < rays; k ++ ) if ( ! rtss( scene, map, p, lightPoint( scene, ( k + 0.5 ) / rays * 2 - 1 ), steps ).blocked ) lit ++;

	return lit / rays;

}

/**
 * Draws a scene into the frame: the world point ( x, y ) is at ( ox + x * scale, oy - y * scale ).
 * Everything returns SVG strings for `d.add()`.
 */
export function view( ox, oy, scale ) {

	const pt = ( p ) => [ ox + p.x * scale, oy - p.y * scale ];

	return {

		pt, scale,

		// the floor, the boxes and the light. `light: false` leaves the light out, to draw it another way.
		scene( scene, { light = true, boxFill = C.bounce } = {} ) {

			const [ fx0, fy ] = pt( { x: scene.floor[ 0 ], y: 0 } ), [ fx1 ] = pt( { x: scene.floor[ 1 ], y: 0 } );

			return [
				line( fx0, fy, fx1, fy, { stroke: C.ink, sw: 5, cls: 'floor' } ),
				group( null, scene.boxes.map( ( box ) => rect( ...pt( { x: box.x0, y: box.y1 } ), ( box.x1 - box.x0 ) * scale, ( box.y1 - box.y0 ) * scale, { fill: boxFill, 'fill-opacity': 0.25, stroke: boxFill, sw: 3, rx: 4, cls: 'box' } ) ), { cls: 'boxes' } ),
				light ? this.light( scene ) : '',
			];

		},

		// the light: a bar as wide as it is, or a dot when it has no size
		light( scene, opts = {} ) {

			const [ x, y ] = pt( scene.light );

			return scene.light.r > 0 ? rect( x - scene.light.r * scale, y - 9, scene.light.r * 2 * scale, 18, { fill: C.sun, rx: 9, cls: 'light', ...opts } ) : circle( x, y, 13, { fill: C.sun, cls: 'light', ...opts } );

		},

		// a segment between two world points
		ray( a, b, opts = {} ) {

			return line( ...pt( a ), ...pt( b ), { stroke: C.sun, sw: 3, ...opts } );

		},

		dot( p, r = 8, opts = {} ) {

			return circle( ...pt( p ), r, { fill: C.ink, ...opts } );

		},

		// a filled region between world points, for a cone of light or a wedge of shadow
		region( points, opts = {} ) {

			return polygon( points.map( pt ), { fill: C.sun, 'fill-opacity': 0.12, ...opts } );

		},

		/**
		 * A band under the floor that shows a visibility along it: `fn( p )` is 1 for lit and 0 for shadow,
		 * at `count` points of the floor. `offset` is its distance below the floor in pixels, `h` its height.
		 * Each cell has the class `cell`.
		 */
		band( scene, fn, { count = 96, offset = 16, h = 44, lit = C.ink, id } = {} ) {

			const [ x0, x1 ] = scene.floor, w = ( x1 - x0 ) / count * scale, cells = [];

			for ( let k = 0; k < count; k ++ ) {

				const x = x0 + ( k + 0.5 ) / count * ( x1 - x0 ), value = fn( { x, y: 0 } );
				const [ sx, sy ] = pt( { x, y: 0 } );

				cells.push( rect( sx - w / 2, sy + offset, w, h, { fill: lit, 'fill-opacity': 0.08 + 0.92 * value, cls: 'cell' } ) );

			}

			// crisp edges: antialiased cells show as seams in a gradient
			return group( id, cells, { 'shape-rendering': 'crispEdges' } );

		},

		/**
		 * The shadow map as a row of texels at the light, each as wide as it is on a plane `distance` below the light.
		 * Texel i is <rect class="texel" data-i="i">, brighter the nearer its depth. Returns { svg, x( i ), y, w, h }.
		 */
		mapRow( scene, map, { distance = 0.5, h = 26, id } = {} ) {

			const y = oy - ( scene.light.y - distance ) * scale, w = 2 * map.tan * distance * scale / map.n;
			const x = ( i ) => ox + ( scene.light.x + ( ( i / map.n ) * 2 - 1 ) * map.tan * distance ) * scale;
			const far = Math.max( ...map.depth );

			const cells = Array.from( map.depth, ( depth, i ) => rect( x( i ), y - h / 2, w, h, { fill: C.ink, 'fill-opacity': 0.15 + 0.8 * ( 1 - depth / far ), stroke: C.ground, sw: 1.5, cls: 'texel', 'data-i': i } ) );

			return { svg: group( id, cells ), x, y, w, h };

		},

	};

}

// the check

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( await import( 'assert' ) ).default;
	const scene = { light: { x: 0, y: 6, r: 0.6 }, boxes: [ { x0: - 1, y0: 2.5, x1: 1, y1: 2.8 } ], floor: [ - 6, 6 ] };
	const map = makeMap( scene, 64 );

	assert.equal( truth( scene, { x: 0, y: 0 } ), 0 );
	assert.equal( truth( scene, { x: 4, y: 0 } ), 1 );
	assert.equal( hard( scene, map, { x: 0, y: 0 } ), 0 );
	assert.equal( hard( scene, map, { x: 4, y: 0 } ), 1 );

	// in the penumbra every filter is strictly between lit and shadow, and the basic map is not
	const edge = { x: 1.88, y: 0 }, soft = [ truth( scene, edge ), pcss( scene, map, edge ).visibility, rtssVisibility( scene, map, edge ) ];
	for ( const value of soft ) assert.ok( value > 0.1 && value < 0.9, `penumbra: ${ soft }` );

	// the penumbra of PCSS is that of the similar triangles
	assert.ok( Math.abs( pcss( scene, map, { x: 1.5, y: 0 } ).penumbra - 2 * 0.6 * 2.8 / 3.2 ) < 0.15 );

	// RTSS agrees with the truth along the floor
	let error = 0;
	for ( let x = - 5; x <= 5; x += 0.1 ) error = Math.max( error, Math.abs( truth( scene, { x, y: 0 } ) - rtssVisibility( scene, map, { x, y: 0 }, 32, 16 ) ) );
	assert.ok( error < 0.3, `RTSS is off by ${ error }` );

	console.log( 'shadow2d: ok', soft.map( ( value ) => value.toFixed( 2 ) ).join( ' ' ), 'max RTSS error', error.toFixed( 2 ) );

}
