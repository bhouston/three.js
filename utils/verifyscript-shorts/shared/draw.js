// SVG for the diagrams, as strings. A diagram is drawn in a 1080 by 1920 frame.
// Every helper takes its geometry first and then `opts`: id, fill, stroke, sw (stroke width), opacity, dash, rx, cls.

// The colors of verifyscript.org and of its code blocks.
export const C = {
	yellow: '#ffce36', ink: '#201b19', paper: '#fff3cf', red: '#b62319', midnight: '#111928',
	comment: '#d7c9ae', fn: '#ff9081', good: '#bde4ad', edge: '#473a34',
};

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
