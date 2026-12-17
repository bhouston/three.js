// What the opening diagrams share: the three axes of a sampling setup with their icons and colours, pixel images,
// the small ambient occlusion scene of why-1 and why-2, the side views of the three effects, and a blue-noise tile.

import { C, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';
import { hash, rotated } from '../shared/noise.js';

// The three ways a setup has to hold up. The middle of the video is these, in these colours.
export const AXES = [
	{ key: 'dimensions', title: 'Across dimensions', color: C.sun },
	{ key: 'pixels', title: 'Across pixels', color: C.bounce },
	{ key: 'frames', title: 'Across frames', color: C.violet },
];

// The icon of an axis in a square of `s` at ( x, y ): a plot of two numbers, a block of pixels, a stack of frames.
export function icon( key, x, y, s, { id } = {} ) {

	const { color } = AXES.find( ( axis ) => axis.key === key ), sw = Math.max( 3, s / 24 );

	if ( key === 'dimensions' ) {

		const dots = [ 3, 5, 8, 11, 14, 17 ].map( ( k ) => hash( k, 1 ) ).map( ( [ u, v ] ) => circle( x + s * ( 0.2 + u * 0.7 ), y + s * ( 0.1 + v * 0.7 ), s / 22, { fill: color } ) );

		return group( id, [ arrow( x + s * 0.08, y + s * 0.92, x + s * 0.08, y, { stroke: color, sw, head: s / 7 } ), arrow( x + s * 0.08, y + s * 0.92, x + s, y + s * 0.92, { stroke: color, sw, head: s / 7 } ), dots ] );

	}

	if ( key === 'pixels' ) {

		const cells = [], c = s / 3, gap = s / 30;

		for ( let j = 0; j < 3; j ++ ) for ( let i = 0; i < 3; i ++ ) cells.push( rect( x + i * c + gap, y + j * c + gap, c - 2 * gap, c - 2 * gap, { fill: color, 'fill-opacity': i === 1 && j === 1 ? 1 : 0.3, rx: s / 30 } ) );

		return group( id, cells );

	}

	return group( id, [ 0, 1, 2 ].map( ( k ) => rect( x + k * s * 0.16, y + ( 2 - k ) * s * 0.16, s * 0.68, s * 0.68, { fill: C.ground, stroke: color, sw, rx: s / 18, 'stroke-opacity': 0.4 + k * 0.3 } ) ).concat( rect( x + s * 0.32, y, s * 0.68, s * 0.68, { fill: color, 'fill-opacity': 0.25, rx: s / 18 } ) ) );

}

// A number as a plate: one dimension.
export function chip( x, y, w, h, label, color, { id, size = 28, cls } = {} ) {

	return group( id, [
		rect( x, y, w, h, { fill: color, 'fill-opacity': 0.16, stroke: color, sw: 3, rx: 10 } ),
		text( x + w / 2, y + h / 2 + size * 0.36, label, { size, weight: 700, anchor: 'middle' } ),
	], { cls } );

}

const clamp = ( v ) => Math.min( 1, Math.max( 0, v ) );

export const gray = ( v ) => { const c = Math.round( 18 + 226 * clamp( v ) ); return `rgb(${ c },${ c },${ c - 6 })`; };

// A pixel image: w by h cells of `cell`, each filled with fill( i, j ).
export function image( x, y, cell, w, h, fill, { id, cls } = {} ) {

	const cells = [];

	for ( let j = 0; j < h; j ++ ) for ( let i = 0; i < w; i ++ ) cells.push( `<rect x="${ + ( x + i * cell ).toFixed( 2 ) }" y="${ + ( y + j * cell ).toFixed( 2 ) }" width="${ + ( cell + 1 ).toFixed( 2 ) }" height="${ + ( cell + 1 ).toFixed( 2 ) }" fill="${ fill( i, j ) }" />` );

	return group( id, cells, { cls, 'shape-rendering': 'crispEdges' } );

}

// --- The ambient occlusion scene: a box and a cylinder on a floor, seen from above, 40 by 26 pixels. ---

export const AO = { W: 40, H: 26, REACH: 9 };

const BOX = [ 6, 5, 15, 14 ], CYL = [ 28, 15, 5.5 ], TALL = 6;

export const raised = ( x, y ) => ( x >= BOX[ 0 ] && x < BOX[ 2 ] && y >= BOX[ 1 ] && y < BOX[ 3 ] ) || ( x - CYL[ 0 ] ) ** 2 + ( y - CYL[ 1 ] ) ** 2 < CYL[ 2 ] ** 2;

// One ray from pixel ( i, j ) in the direction that two numbers choose, uniform over the hemisphere: 1 when it escapes.
export function trace( i, j, u1, u2 ) {

	const x = i + 0.5, y = j + 0.5, z = raised( x, y ) ? TALL : 0;
	const phi = 2 * Math.PI * u1, cos = u2, sin = Math.sqrt( 1 - cos * cos );

	for ( let t = 0.25; t < AO.REACH; t += 0.25 ) if ( z + t * cos < TALL && raised( x + t * sin * Math.cos( phi ), y + t * sin * Math.sin( phi ) ) ) return 0;

	return 1;

}

// The scene with the directions that directions( i, j ) gives each pixel, as the open share per pixel.
export function render( directions ) {

	const out = new Float64Array( AO.W * AO.H );

	for ( let j = 0; j < AO.H; j ++ ) for ( let i = 0; i < AO.W; i ++ ) {

		const rays = directions( i, j );
		out[ j * AO.W + i ] = rays.reduce( ( sum, [ u1, u2 ] ) => sum + trace( i, j, u1, u2 ), 0 ) / rays.length;

	}

	return out;

}

// Two rays per pixel. The same two for every pixel, and two that the pixel and the frame choose.
export const SAME = [ [ 0.07, 0.42 ], [ 0.36, 0.3 ] ];
export const same = () => SAME;
export const different = ( frame = 0 ) => ( i, j ) => { const r = rotated( i, j, frame ); return [ [ r[ 0 ], r[ 1 ] ], [ r[ 2 ], r[ 3 ] ] ]; };

export function average( images ) {

	const out = new Float64Array( AO.W * AO.H );
	for ( const img of images ) for ( let k = 0; k < out.length; k ++ ) out[ k ] += img[ k ] / images.length;
	return out;

}

// A filter over the 5 by 5 neighbours that are on the same surface.
export function filtered( img ) {

	return img.map( ( _, k ) => {

		const i = k % AO.W, j = Math.floor( k / AO.W ), top = raised( i + 0.5, j + 0.5 );
		let sum = 0, count = 0;

		for ( let b = - 2; b <= 2; b ++ ) for ( let a = - 2; a <= 2; a ++ ) {

			const x = i + a, y = j + b;
			if ( x < 0 || y < 0 || x >= AO.W || y >= AO.H || raised( x + 0.5, y + 0.5 ) !== top ) continue;
			sum += img[ y * AO.W + x ]; count ++;

		}

		return sum / count;

	} );

}

let exact = null;

// The answer: many directions per pixel.
export const reference = () => exact ??= average( Array.from( { length: 256 }, ( _, f ) => render( different( f ) ) ) );

export const rmse = ( img ) => Math.sqrt( img.reduce( ( sum, v, k ) => sum + ( v - reference()[ k ] ) ** 2, 0 ) / img.length );

// The scene as pixels of `cell`, with the outlines of the box and the cylinder.
export function aoImage( id, x, y, cell, img, { cls } = {} ) {

	return group( id, [
		image( x, y, cell, AO.W, AO.H, ( i, j ) => gray( img[ j * AO.W + i ] ) ),
		rect( x + BOX[ 0 ] * cell, y + BOX[ 1 ] * cell, ( BOX[ 2 ] - BOX[ 0 ] ) * cell, ( BOX[ 3 ] - BOX[ 1 ] ) * cell, { stroke: C.bounce, sw: 2.5 } ),
		circle( x + CYL[ 0 ] * cell, y + CYL[ 1 ] * cell, CYL[ 2 ] * cell, { fill: 'none', stroke: C.bounce, sw: 2.5 } ),
		rect( x, y, AO.W * cell, AO.H * cell, { stroke: C.edge, sw: 2 } ),
	], { cls } );

}

// --- Side views of the effects, in a box of 400 by 250 with the surface at its bottom and the pixel at P. ---

export const P = [ 200, 240 ], ARC = 180;

// Where a ray from P at `angle` (radians above the surface, from the right) ends: at the box [ x0, y0, x1, y1 ] or at the arc.
export function cast( angle, box, from = P ) {

	const dx = Math.cos( angle ), dy = - Math.sin( angle );
	let near = - Infinity, far = Infinity;

	if ( box ) for ( const [ o, dir, lo, hi ] of [ [ from[ 0 ], dx, box[ 0 ], box[ 2 ] ], [ from[ 1 ], dy, box[ 1 ], box[ 3 ] ] ] ) {

		const a = ( lo - o ) / dir, b = ( hi - o ) / dir;
		near = Math.max( near, Math.min( a, b ) ); far = Math.min( far, Math.max( a, b ) );

	}

	const hit = box !== undefined && near <= far && near > 0 && near < ARC, t = hit ? near : ARC;

	return { hit, end: [ from[ 0 ] + dx * t, from[ 1 ] + dy * t ] };

}

// A group in the units of the side view, placed at ( x, y ) and scaled.
export const placed = ( id, x, y, scale, children, opts = {} ) => group( id, group( null, children, { transform: `translate(${ x } ${ y }) scale(${ scale })` } ), opts );

export const surface = () => [ line( 10, P[ 1 ], 390, P[ 1 ], { stroke: C.ink, sw: 4 } ), rect( P[ 0 ] - 11, P[ 1 ] - 11, 22, 22, { fill: C.sun, rx: 3 } ) ];
export const dome = ( opts = {} ) => path( `M ${ P[ 0 ] - ARC } ${ P[ 1 ] } A ${ ARC } ${ ARC } 0 0 1 ${ P[ 0 ] + ARC } ${ P[ 1 ] }`, { stroke: C.faint, sw: 3, dash: '8 8', ...opts } );
export const block = ( [ x0, y0, x1, y1 ], fill ) => rect( x0, y0, x1 - x0, y1 - y0, { fill, 'fill-opacity': 0.3, stroke: fill, sw: 3, rx: 4 } );

// A reflection: the view ray, the mirror direction and the lobe around it. `MIRROR` is its angle, `SPREAD` its half width.
export const EYE = [ 30, 90 ], MIRROR = Math.atan2( P[ 1 ] - EYE[ 1 ], P[ 0 ] - EYE[ 0 ] ), SPREAD = 0.42;

export function lobe() {

	const reach = ARC * 0.95, deg = - MIRROR * 180 / Math.PI;

	return [
		arrow( EYE[ 0 ], EYE[ 1 ], P[ 0 ] - 14, P[ 1 ] - 12, { stroke: C.dim, sw: 3 } ),
		`<ellipse cx="${ P[ 0 ] + reach / 2 }" cy="${ P[ 1 ] }" rx="${ reach / 2 }" ry="${ reach * Math.tan( SPREAD ) / 2.2 }" transform="rotate(${ deg.toFixed( 2 ) } ${ P[ 0 ] } ${ P[ 1 ] })" fill="${ C.sun }" fill-opacity="0.12" stroke="${ C.sun }" stroke-width="2.5" stroke-dasharray="7 7" />`,
	];

}

// The direction in the lobe that a number chooses.
export const inLobe = ( u ) => MIRROR + ( u - 0.5 ) * SPREAD;

// --- A blue-noise tile: void and cluster from an empty tile (Ulichney 1993), the rank of each pixel in [0, 1). ---

let tile = null;

export function blueNoise( n = 32, sigma = 1.5 ) {

	if ( tile ) return tile;

	const energy = new Float64Array( n * n ), used = new Uint8Array( n * n ), kernel = new Float64Array( n * n );

	for ( let y = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++ ) {

		const dx = Math.min( x, n - x ), dy = Math.min( y, n - y );
		kernel[ y * n + x ] = Math.exp( - ( dx * dx + dy * dy ) / ( 2 * sigma * sigma ) );

	}

	// a little white noise to start from, or the first picks line up
	for ( let p = 0; p < n * n; p ++ ) energy[ p ] = hash( p % n, Math.floor( p / n ), 7 )[ 0 ] * 0.02;

	tile = new Float64Array( n * n );

	for ( let k = 0; k < n * n; k ++ ) {

		let best = - 1;
		for ( let p = 0; p < n * n; p ++ ) if ( ! used[ p ] && ( best === - 1 || energy[ p ] < energy[ best ] ) ) best = p;

		used[ best ] = 1; tile[ best ] = k / ( n * n );

		const bx = best % n, by = Math.floor( best / n );
		for ( let y = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++ ) energy[ y * n + x ] += kernel[ ( ( y - by + n ) % n ) * n + ( x - bx + n ) % n ];

	}

	return tile;

}

