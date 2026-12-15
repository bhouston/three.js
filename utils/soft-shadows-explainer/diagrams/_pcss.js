// The scene, the layout and the formula that pcss-1, pcss-2 and pcss-3 share. Run `node diagrams/_pcss.js` to check it.

import { C, SAFE, esc, group, line, path, rect, text } from '../shared/draw.js';
import { lightPoint, makeMap, pcss, view } from '../shared/shadow2d.js';

export const v = view( 1060, 770, 96 );
export const FLOOR = 770;

export const scene = { light: { x: 0, y: 5.6, r: 1 }, boxes: [ { x0: - 2.2, y0: 2.3, x1: 1.2, y1: 2.6 } ], floor: [ - 10, 7.9 ] };

// the shadow map is drawn on the plane NEAR below the light, which is also the near plane of the blocker search
export const NEAR = 2.3;
export const map = makeMap( scene, 24, 1 );

// the edge of the occluder, the two ends of the light, and where their rays past the edge reach the floor
export const corner = { x: scene.boxes[ 0 ].x1, y: scene.boxes[ 0 ].y1 }, left = lightPoint( scene, - 1 ), right = lightPoint( scene, 1 );
const past = ( from ) => ( { x: corner.x + ( corner.x - from.x ) * corner.y / ( from.y - corner.y ), y: 0 } );
export const A = past( right ), B = past( left );

// a point in the middle of the penumbra, and one in the open
export const P1 = { x: ( A.x + B.x ) / 2, y: 0 }, P2 = { x: 4.2, y: 0 };

export const head = ( id, label ) => text( SAFE.x, 230, label, { id, size: 52, weight: 900 } );

export const figure = () => [ v.scene( scene, { light: false } ), v.light( scene, { id: 'bar' } ) ];

// the two similar triangles and the rays that bound them
export const triangles = () => [
	group( 'tri-up', v.region( [ left, right, corner ], { fill: C.sun, 'fill-opacity': 0.4 } ) ),
	group( 'tri-down', v.region( [ corner, A, B ], { fill: C.bounce, 'fill-opacity': 0.4 } ) ),
	group( 'rays', [ v.ray( left, B, { cls: 'ray', draw: true, sw: 2.5 } ), v.ray( right, A, { cls: 'ray', draw: true, sw: 2.5 } ) ] ),
];

// A bracket between two x of the frame, with ticks of `tick` pixels (negative: upwards).
export const bracket = ( x0, x1, y, { tick = - 12, ...opts } = {} ) => path( `M ${ x0 } ${ y + tick } L ${ x0 } ${ y } L ${ x1 } ${ y } L ${ x1 } ${ y + tick }`, { stroke: C.sun, sw: 3, ...opts } );

const subSize = ( size ) => Math.max( 22, Math.round( size * 0.6 ) );

/**
 * A row of symbols in the code font. A part is a string (an operator) or [ letter, subscript, id, fill ].
 * Returns { svg, w }: text is not measured, so the width is that of the monospaced font.
 */
export function expr( x, y, parts, { size = 40, id, anchor = 'start', gap = size * 0.4 } = {} ) {

	const small = subSize( size ), widths = parts.map( ( part ) => Array.isArray( part ) ? 0.6 * ( size + small * part[ 1 ].length ) : 0.6 * size * part.length );
	const w = widths.reduce( ( sum, width ) => sum + width, 0 ) + gap * ( parts.length - 1 );
	let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;

	const items = parts.map( ( part, i ) => {

		const at = cx;
		cx += widths[ i ] + gap;

		if ( ! Array.isArray( part ) ) return text( at, y, part, { size, mono: true, fill: C.dim } );

		const [ letter, sub, partId, fill = C.ink ] = part;
		return `<text x="${ at.toFixed( 1 ) }" y="${ y }" class="mono" font-size="${ size }" font-weight="700" fill="${ fill }"${ partId ? ` id="${ partId }"` : '' }>${ esc( letter ) }<tspan font-size="${ small }" font-weight="400" dy="${ Math.round( size * 0.2 ) }">${ esc( sub ) }</tspan></text>`;

	} );

	return { svg: group( id, items ), w };

}

// w penumbra = w light × ( d receiver − d blocker ) / d blocker, in parts: #f-lhs, #f-wl, #f-times, #f-num (#f-dr, #f-db1), #f-bar, #f-den (#f-db2).
export function formula( x = SAFE.x, y = 650, size = 44 ) {

	const lhs = expr( x, y, [[ 'w', 'penumbra', 'f-wp' ], '=' ], { id: 'f-lhs', size } );
	const wl = expr( x + lhs.w + 16, y, [[ 'w', 'light', 'f-wl' ]], { size } );
	const times = expr( x + lhs.w + wl.w + 32, y, [ '×' ], { id: 'f-times', size } );
	const nx = x + lhs.w + wl.w + times.w + 48;
	const num = expr( nx, y - 32, [[ 'd', 'receiver', 'f-dr' ], '−', [ 'd', 'blocker', 'f-db1' ]], { id: 'f-num', size } );
	const den = expr( nx + num.w / 2, y + 40, [[ 'd', 'blocker', 'f-db2' ]], { id: 'f-den', size, anchor: 'middle' } );

	return {
		svg: [ lhs.svg, wl.svg, times.svg, num.svg, line( nx, y - 10, nx + num.w, y - 10, { id: 'f-bar', sw: 3 } ), den.svg ],
		// where a mark over a term goes
		wl: x + lhs.w + 16 + wl.w / 2, dr: nx + 75, den: nx + num.w / 2 + den.w / 2, right: nx + num.w, y,
	};

}

// A check mark centered at ( x, y ).
export const check = ( x, y, opts = {} ) => path( `M ${ x - 13 } ${ y } L ${ x - 4 } ${ y + 10 } L ${ x + 14 } ${ y - 12 }`, { stroke: C.good, sw: 5, ...opts } );

// Texels of a map row marked as read: `paint( tap )` is the color of one.
export const taps = ( row, list, paint, id ) => group( id, list.map( ( tap ) => rect( row.x( tap.i ) + 2, row.y - row.h / 2 + 2, row.w - 4, row.h - 4, { fill: paint( tap ), 'fill-opacity': 0.6, stroke: paint( tap ), sw: 3, cls: 'tap' } ) ) );

// A frame around the texels that a list of taps spans.
export const span = ( row, list, opts = {} ) => rect( row.x( list[ 0 ].i ) - 4, row.y - row.h / 2 - 6, row.w * list.length + 8, row.h + 12, { stroke: C.sun, sw: 3, rx: 4, ...opts } );

// The shadow map of the scene as a flat row `w` wide, centered at ( cx, y ), away from the picture of the scene.
export function flatRow( cx, y, w, opts = {} ) {

	const distance = w / ( 2 * map.tan );
	return view( cx, y + scene.light.y - distance, 1 ).mapRow( scene, map, { distance, ...opts } );

}

// the check

if ( import.meta.url === `file://${ process.argv[ 1 ] }` ) {

	const assert = ( await import( 'assert' ) ).default;
	const { light } = scene, blocker = light.y - corner.y, width = 2 * light.r * ( light.y - blocker ) / blocker;
	const near = pcss( scene, map, P1, { near: NEAR } ), open = pcss( scene, map, P2, { near: NEAR } );

	// the penumbra that is drawn is that of the formula, and that of the filter
	assert.ok( Math.abs( B.x - A.x - width ) < 1e-9 );
	assert.ok( Math.abs( near.penumbra - width ) < 1e-6 && Math.abs( near.blocker - blocker ) < 1e-6 );
	assert.ok( near.search.some( ( tap ) => tap.blocked ) && near.search.some( ( tap ) => ! tap.blocked ) );
	assert.equal( open.blocker, null );

	console.log( '_pcss: ok, penumbra', width.toFixed( 2 ), 'search', near.search.length, 'filter', near.filter.taps.length, 'visibility', near.visibility );

}
