// SVG for the diagrams, as strings. A diagram is drawn in a 1920 by 1080 frame.
// Every helper takes its geometry first and then `opts`: id, fill, stroke, sw (stroke width), opacity, dash, rx, cls.

// The look is the blueprint theme of `utils/rendering-shorts`. The stylesheet gets these as custom properties: see tools/edit.js.
export const C = {
	ground: '#0c2d52',
	panel: '#123a66',
	edge: '#2f5f93',
	ink: '#eef6ff',
	dim: '#9dc0e6',
	faint: '#4f7fb3',
	solid: '#4f7299', // walls and objects, outlined in ink
	sun: '#ffd84d', // emphasis, and the thing being explained
	bounce: '#7fe7ff', // the ray, and the second thing
	warn: '#ff8a7a', // a cost, a miss, the old way
	good: '#8df0a0', // a saving, a hit, the new way
	violet: '#c9a4ff',
};

export const FONTS = { font: '\'JetBrains Mono\', Menlo, monospace', head: '\'DIN Condensed\', \'DIN Alternate\', sans-serif' };

// The ground of a frame with nothing under it: a sheet of blueprint paper.
export const BACKDROP = `<rect width="1920" height="1080" fill="${ C.ground }" />` + Array.from( { length: 32 }, ( _, i ) => `<path d="M ${ i * 60 } 0 V 1080${ i < 18 ? ` M 0 ${ i * 60 } H 1920` : '' }" stroke="${ C.panel }" stroke-width="${ i % 3 === 0 ? 3 : 1.5 }" />` ).join( '' );

// What the edit leaves free for a diagram: the section is at the top left, the cost at the top right,
// the captions and the mark are at the bottom.
export const SAFE = { x: 96, y: 160, w: 1728, h: 730, right: 1824, bottom: 890, cx: 960, cy: 525 };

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
 * and never below 22. `anchor` is start, middle or end. `head` sets it in the heading font, which is narrow: 56 and up. `weight` is 400 or 700.
 * Parts of a line are colored by passing an array of strings and [ text, fill ] pairs.
 */
export function text( x, y, content, { size = 30, fill = C.ink, weight = 400, anchor = 'start', head = false, cls, ...opts } = {} ) {

	const inner = [ content ].flat().map( ( part ) => Array.isArray( part ) ? `<tspan fill="${ part[ 1 ] }">${ esc( part[ 0 ] ) }</tspan>` : esc( part ) ).join( '' );

	return `<text x="${ n( x ) }" y="${ n( y ) }"${ attrs( { fill, cls: [ head ? 'head' : '', cls ?? '' ].join( ' ' ).trim() || undefined, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor, 'xml:space': 'preserve', ...opts } ) }>${ inner }</text>`;

}

// The width of a line of text, estimated: there is no font to measure with here.
export const textWidth = ( content, size = 30 ) => String( content ).length * size * 0.6;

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
		rect( x, y, w, h, { fill: C.panel, stroke: C.edge, sw: 3, ...opts } ),
		accent ? rect( x, y, 9, h, { fill: accent } ) : '',
		title ? text( x + 28, y + 44, title, { size: 24, fill: C.dim, weight: 700 } ) : '',
	].join( '' );

}

const WGSL = /(\/\/.*$)|\b(let|var|const|if|else|return|fn|for|loop|continue|break|struct)\b|\b(vec[234][fui]?|u32|f32|i32|bool|array|bitcast|select|min|max|clamp|any|all|dot|cross|abs|normalize)\b|\b(0x[0-9a-fA-F]+u?|\d+\.?\d*(?:e-?\d+)?[uf]?)\b/gm;
const CODE_FILL = [ C.faint, C.violet, C.bounce, C.sun ];

/**
 * A block of code in a panel, one <text id="<id>-l<i>"> per line, colored as WGSL.
 * `#<id>-hl` is a bar behind a line, hidden until Timeline.highlight moves it to one.
 *
 * @returns {{svg: string, w: number, h: number, lineY: function(number): number, lineH: number, id: string}}
 */
export function code( x, y, lines, { id, size = 26, w, title, accent } = {} ) {

	const lineH = size * 1.55, top = y + ( title ? 70 : 26 );
	const width = w ?? Math.max( ...lines.map( ( line ) => line.length ) ) * size * 0.6 + 56;
	const height = top - y + lines.length * lineH + 18;
	const lineY = ( i ) => top + i * lineH;

	const rows = lines.map( ( source, i ) => {

		const parts = [];
		let last = 0;

		for ( const match of source.matchAll( WGSL ) ) {

			if ( match.index > last ) parts.push( source.slice( last, match.index ) );
			parts.push( [ match[ 0 ], CODE_FILL[ match.slice( 1 ).findIndex( ( part ) => part !== undefined ) ] ] );
			last = match.index + match[ 0 ].length;

		}

		parts.push( source.slice( last ) );

		return text( x + 28, lineY( i ) + size, parts, { id: `${ id }-l${ i }`, size } );

	} );

	const svg = group( id, [
		panel( x, y, width, height, { title, accent } ),
		rect( x + 10, lineY( 0 ) - 2, width - 20, lineH, { id: `${ id }-hl`, fill: C.sun, opacity: 0, rx: 6, 'fill-opacity': 0.16 } ),
		rows,
	] );

	return { svg, w: width, h: height, lineY, lineH, id };

}

/**
 * A record in memory as a row of fields, to scale: the 64 bytes of a node, the bits of a word.
 * A field is { n, label, sub, color }: `n` units wide, a name inside it and a note below it.
 * Each field is <g id="<id>-f<i>">, so a timeline can show them one at a time.
 *
 * @returns {{svg: string, fieldX: function(number): number, fieldW: function(number): number, unit: number}}
 */
export function strip( x, y, w, fields, { id, h = 96, size = 26, ticks = true, gap = 6 } = {} ) {

	const total = fields.reduce( ( sum, field ) => sum + field.n, 0 ), unit = w / total;
	const starts = fields.map( ( field, i ) => x + unit * fields.slice( 0, i ).reduce( ( sum, field ) => sum + field.n, 0 ) );
	const fieldX = ( i ) => starts[ i ], fieldW = ( i ) => fields[ i ].n * unit;

	const cells = fields.map( ( { n: count, label, sub, color = C.dim }, i ) => {

		const fx = fieldX( i ) + gap / 2, fw = fieldW( i ) - gap, lines = [ label ?? '' ].flat();
		const marks = [];

		if ( ticks ) for ( let j = 1; j < count; j ++ ) marks.push( line( fieldX( i ) + j * unit, y + h - 14, fieldX( i ) + j * unit, y + h, { stroke: color, sw: 2, opacity: 0.6 } ) );

		return group( `${ id }-f${ i }`, [
			rect( fx, y, fw, h, { fill: color, 'fill-opacity': 0.16, stroke: color, sw: 2.5, rx: 8 } ),
			marks,
			lines.map( ( content, j ) => text( fx + fw / 2, y + h / 2 + size * 0.36 + ( j - ( lines.length - 1 ) / 2 ) * size * 1.15, content, { size, weight: 700, anchor: 'middle', fill: C.ink } ) ),
			sub ? text( fx + fw / 2, y + h + 34, sub, { size: 22, anchor: 'middle', fill: color } ) : '',
		] );

	} );

	return { svg: group( id, cells ), fieldX, fieldW, unit };

}

// A value with a name under it, for a count or a rate that a diagram reports. `#<id>-v` holds the value.
export function stat( x, y, value, label, { id, fill = C.ink, size = 64, anchor = 'start' } = {} ) {

	return group( id, [
		text( x, y, value, { id: `${ id }-v`, size, weight: 700, fill, anchor } ),
		text( x, y + 38, label, { size: 24, fill: C.dim, anchor } ),
	] );

}

// A label on a dark plate, to name a captured clip. `anchor` is start, middle or end of the plate at `x`.
export function tag( x, y, label, { id, anchor = 'start', fill = C.ink } = {} ) {

	const w = textWidth( label, 30 ) + 56, left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;

	return group( id, [
		rect( left, y, w, 56, { fill: C.ground, 'fill-opacity': 0.92 } ),
		rect( left, y, 6, 56, { fill } ),
		anchor === 'start' ? text( x + 28, y + 39, label, { size: 30, weight: 700, fill } ) : text( left + w / 2, y + 39, label, { size: 30, weight: 700, anchor: 'middle', fill } ),
	] );

}

/**
 * A row of results on dark plates over a clip, centred at `cx`: each is { value, label, fill }, a number and what it measures.
 * Each plate is <g id="<id>-<i>">, so a timeline can show them as they are said.
 */
export function results( cx, y, items, { id } = {} ) {

	const widths = items.map( ( { value, label } ) => Math.max( textWidth( value, 44 ), textWidth( label, 24 ) ) + 56 );
	let x = cx - ( widths.reduce( ( sum, w ) => sum + w + 20, - 20 ) ) / 2;

	return items.map( ( { value, label, fill = C.good }, i ) => {

		const w = widths[ i ], left = x;
		x += w + 20;

		return group( `${ id }-${ i }`, [
			rect( left, y, w, 112, { fill: C.ground, 'fill-opacity': 0.92, stroke: C.edge, sw: 2 } ),
			text( left + w / 2, y + 54, value, { size: 44, weight: 700, anchor: 'middle', fill } ),
			text( left + w / 2, y + 92, label, { size: 24, anchor: 'middle', fill: C.dim } ),
		] );

	} );

}
