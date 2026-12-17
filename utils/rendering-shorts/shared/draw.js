// SVG for the diagrams, as strings. A diagram is drawn in a 1080 by 1920 frame.
// Every helper takes its geometry first and then `opts`: id, fill, stroke, sw (stroke width), opacity, dash, rx, cls.

import { THEMES } from './themes.js';

// The colors of the current theme: ground, panel, edge, ink, dim, faint, and sun (emphasis, the thing being explained),
// bounce (the second thing), warn (a flaw, a miss) and good (the fix, a hit). A diagram reads them when it draws.
export const C = { ...THEMES.ink };

export function setTheme( name ) {

	if ( THEMES[ name ] === undefined ) throw new Error( `No theme "${ name }".` );
	for ( const key of Object.keys( C ) ) delete C[ key ]; // a theme has keys that another has not
	return Object.assign( C, THEMES[ name ] );

}

// What the edit and the apps leave free for a diagram: the title is above it, the captions are below it,
// and the buttons of the apps cover the right edge and the bottom fifth. The cover hides it down to y = 540 for the first seconds.
export const AREA = { x: 90, y: 420, w: 900, h: 780, right: 990, bottom: 1200, cx: 540, cy: 810 };

export const esc = ( text ) => String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
const n = ( value ) => typeof value === 'number' ? + value.toFixed( 2 ) : value;

function attrs( { id, fill, stroke, sw, opacity, dash, rx, cls, style, draw, ...rest } = {} ) {

	const all = { id, class: cls, fill, stroke, 'stroke-width': sw, opacity, 'stroke-dasharray': dash, rx, style, ...rest };

	// a stroke that a timeline draws: see Timeline.draw
	if ( draw ) Object.assign( all, { pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 } );

	return Object.entries( all ).filter( ( [ , value ] ) => value !== undefined && value !== null ).map( ( [ key, value ] ) => ` ${ key }="${ n( value ) }"` ).join( '' );

}

export const group = ( id, children, opts = {} ) => `<g${ attrs( { id, ...opts } ) }>${ [ children ].flat( Infinity ).join( '' ) }</g>`;

export const rect = ( x, y, w, h, opts = {} ) => `<rect x="${ n( x ) }" y="${ n( y ) }" width="${ n( w ) }" height="${ n( h ) }"${ attrs( { fill: 'none', ...opts } ) } />`;

export const circle = ( cx, cy, r, opts = {} ) => `<circle cx="${ n( cx ) }" cy="${ n( cy ) }" r="${ n( r ) }"${ attrs( { fill: C.ink, ...opts } ) } />`;

export const path = ( d, opts = {} ) => `<path d="${ d }"${ attrs( { fill: 'none', stroke: C.ink, sw: 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...opts } ) } />`;

export const line = ( x1, y1, x2, y2, opts = {} ) => path( `M ${ n( x1 ) } ${ n( y1 ) } L ${ n( x2 ) } ${ n( y2 ) }`, opts );

export const polygon = ( points, opts = {} ) => `<polygon points="${ points.map( ( [ x, y ] ) => `${ n( x ) },${ n( y ) }` ).join( ' ' ) }"${ attrs( { fill: C.ink, ...opts } ) } />`;

/**
 * A line of text. `size` is its height in pixels at 1080p: 44 for a heading, 30 for a label, 24 for a note,
 * and never below 28. `anchor` is start, middle or end. `mono` sets it in the code font and `head` in the heading font, `weight` is 400, 700 or 900.
 * Parts of a line are colored by passing an array of strings and [ text, fill ] pairs.
 */
export function text( x, y, content, { size = 30, fill = C.ink, weight = 400, anchor = 'start', mono = false, head = false, cls, ...opts } = {} ) {

	const inner = [ content ].flat().map( ( part ) => Array.isArray( part ) ? `<tspan fill="${ part[ 1 ] }">${ esc( part[ 0 ] ) }</tspan>` : esc( part ) ).join( '' );

	return `<text x="${ n( x ) }" y="${ n( y ) }"${ attrs( { fill, cls: [ mono ? 'mono' : head ? 'head' : '', cls ?? '' ].join( ' ' ).trim() || undefined, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor, 'xml:space': 'preserve', ...opts } ) }>${ inner }</text>`;

}

// The width of a line of text, estimated: there is no font to measure with here.
export const textWidth = ( content, size = 30, mono = false ) => String( content ).length * size * ( mono ? 0.6 : 0.53 );

// A line with an arrow head at its end.
export function arrow( x1, y1, x2, y2, { id, head = 14, stroke = C.ink, sw = 3, ...opts } = {} ) {

	const angle = Math.atan2( y2 - y1, x2 - x1 ), cos = Math.cos( angle ), sin = Math.sin( angle );
	const bx = x2 - cos * head, by = y2 - sin * head;
	const tip = polygon( [[ x2, y2 ], [ bx - sin * head * 0.5, by + cos * head * 0.5 ], [ bx + sin * head * 0.5, by - cos * head * 0.5 ]], { fill: stroke } );

	return group( id, [ line( x1, y1, bx, by, { stroke, sw, ...opts } ), tip ] );

}

// A rounded panel, the ground of a block of code, a table or a card. `title` is a small line above its content.
export function panel( x, y, w, h, { title, accent, ...opts } = {} ) {

	return [
		rect( x, y, w, h, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14, ...opts } ),
		accent ? rect( x, y + 14, 6, h - 28, { fill: accent, rx: 3 } ) : '',
		title ? text( x + 28, y + 44, title, { size: 24, fill: C.dim, weight: 700 } ) : '',
	].join( '' );

}

// A label on a dark plate, to name a captured clip. `anchor` is start, middle or end of the plate at `x`.
export function tag( x, y, label, { id, anchor = 'start', fill = C.ink } = {} ) {

	const w = textWidth( label, 30 ) + 56, left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;

	return group( id, [
		rect( left, y, w, 56, { fill: C.ground, 'fill-opacity': 0.82, rx: 10 } ),
		text( left + w / 2, y + 39, label, { size: 30, weight: 700, anchor: 'middle', fill } ),
	] );

}
