// Pictograms shared by the diagrams: the four lighting layers and the devices. Each is centred on ( cx, cy ), `s` across.

import { C, circle, group, line, path, polygon, rect } from '../shared/draw.js';

// a sun with a ray: direct light
export function sunIcon( cx, cy, s, color = C.sun ) {

	const r = s * 0.2, rays = [];

	for ( let i = 0; i < 8; i ++ ) {

		const a = i * Math.PI / 4, c = Math.cos( a ), n = Math.sin( a );
		rays.push( line( cx + c * r * 1.5, cy + n * r * 1.5, cx + c * s * 0.5, cy + n * s * 0.5, { stroke: color, sw: 4 } ) );

	}

	return group( undefined, [ circle( cx, cy, r, { fill: color } ), rays ] );

}

// a square of texels: a light map
export function textureIcon( cx, cy, s, color = C.sun ) {

	const n = 4, cell = s / n, shades = [ 0.9, 0.6, 0.35, 0.2, 0.6, 0.45, 0.25, 0.15, 0.4, 0.25, 0.15, 0.1, 0.2, 0.15, 0.1, 0.06 ];

	return group( undefined, [
		shades.map( ( shade, i ) => rect( cx - s / 2 + ( i % n ) * cell, cy - s / 2 + Math.floor( i / n ) * cell, cell, cell, { fill: color, 'fill-opacity': shade } ) ),
		rect( cx - s / 2, cy - s / 2, s, s, { stroke: color, sw: 3, rx: 4 } ),
	] );

}

// a grid of dots: light probes
export function dotsIcon( cx, cy, s, color = C.sun ) {

	const dots = [];

	for ( let i = 0; i < 9; i ++ ) dots.push( circle( cx + ( i % 3 - 1 ) * s * 0.36, cy + ( Math.floor( i / 3 ) - 1 ) * s * 0.36, s * 0.085, { fill: color } ) );

	return group( undefined, dots );

}

// a cube: a reflection probe and its cube map
export function cubeIcon( cx, cy, s, color = C.sun ) {

	const h = s / 2, w = h * 0.87, q = h / 2;

	return group( undefined, [
		polygon( [[ cx, cy - h ], [ cx + w, cy - q ], [ cx, cy ], [ cx - w, cy - q ]], { fill: color, 'fill-opacity': 0.3, stroke: color, 'stroke-width': 3, 'stroke-linejoin': 'round' } ),
		path( `M ${ cx - w } ${ cy - q } L ${ cx - w } ${ cy + q } L ${ cx } ${ cy + h } L ${ cx + w } ${ cy + q } L ${ cx + w } ${ cy - q } M ${ cx } ${ cy } L ${ cx } ${ cy + h }`, { stroke: color } ),
	] );

}

// a phone, `h` tall, standing on ( cx, bottom )
export function phone( cx, bottom, h, color = C.ink ) {

	const w = h * 0.5;

	return group( undefined, [
		rect( cx - w / 2, bottom - h, w, h, { stroke: color, sw: 4, rx: w * 0.16 } ),
		line( cx - w * 0.14, bottom - h * 0.06, cx + w * 0.14, bottom - h * 0.06, { stroke: color, sw: 4 } ),
	] );

}

// a laptop, `w` wide, standing on ( cx, bottom )
export function laptop( cx, bottom, w, color = C.ink ) {

	const sw = w * 0.74, sh = sw * 0.64;

	return group( undefined, [
		rect( cx - sw / 2, bottom - sh - 8, sw, sh, { stroke: color, sw: 4, rx: 8 } ),
		line( cx - w / 2, bottom, cx + w / 2, bottom, { stroke: color, sw: 6 } ),
	] );

}

// a desktop monitor, `w` wide, standing on ( cx, bottom )
export function desktop( cx, bottom, w, color = C.ink ) {

	const h = w * 0.6, foot = w * 0.16;

	return group( undefined, [
		rect( cx - w / 2, bottom - foot - h, w, h, { stroke: color, sw: 4, rx: 8 } ),
		line( cx, bottom - foot, cx, bottom, { stroke: color, sw: 4 } ),
		line( cx - w * 0.2, bottom, cx + w * 0.2, bottom, { stroke: color, sw: 6 } ),
	] );

}
