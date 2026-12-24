// A bar chart of milliseconds per frame, to scale, with slots for three filters. Shared by pcss-7 and rtss-8.

import { C, group, line, path, rect, text } from '../shared/draw.js';

/**
 * Draws the chart and times it. A row is { label, ms, color, at }: `at` is when its bar grows, `opts.at` when not given.
 * The scale and the slots are fixed, so a chart of two rows and one of three line up: pass the same `max` and `slots`.
 * A row is <g id="<id>-r<i>">. Returns { x( ms ), y( i ), h, bottom }: the x of a time, the top of a bar, its height, and the y under the last slot.
 *
 * @param {Object} d - The diagram.
 * @param {Array<{label: string, ms: number, color: string, at: number}>} rows - The bars, from the top.
 * @param {Object} [opts] - x, y, w (the box of the chart), id, max (the ms at full width), slots, title, note, at (when the chart appears).
 * @returns {{x: function(number): number, y: function(number): number, h: number, bottom: number}}
 */
export function speedChart( d, rows, { x = 900, y = 300, w = 924, id = 'speed', max = 0.8, slots = 3, title = 'milliseconds per frame', note, at = 0.3 } = {} ) {

	const h = 56, pitch = 124, x0 = x + 130, full = w - 130 - 150;
	const px = ( ms ) => x0 + ms / max * full, top = ( i ) => y + 40 + i * pitch, bottom = top( slots - 1 ) + h + 68;

	d.add( group( id, [
		text( x, y, title, { size: 30, fill: C.dim } ),
		line( x0, top( 0 ) - 14, x0, bottom - 54, { stroke: C.edge, sw: 3 } ),
		note ? text( x, bottom + 40, note, { size: 24, fill: C.dim } ) : '',
		rows.map( ( row, i ) => group( `${ id }-r${ i }`, [
			text( x, top( i ) + h / 2 + 11, row.label, { size: 30, weight: 700 } ),
			rect( x0, top( i ), px( row.ms ) - x0, h, { id: `${ id }-b${ i }`, fill: row.color ?? C.dim, rx: 4 } ),
			text( px( row.ms ) + 16, top( i ) + h / 2 + 11, `${ row.ms.toFixed( 2 ) } ms`, { id: `${ id }-v${ i }`, size: 30, weight: 700, mono: true, fill: row.color ?? C.dim } ),
		] ) ),
	] ) );

	d.tl.show( `#${ id }`, at );

	rows.forEach( ( row, i ) => {

		const time = row.at ?? at;

		d.tl.show( `#${ id }-r${ i }`, time );
		d.tl.fromTo( `#${ id }-b${ i }`, { attr: { width: 0 } }, { attr: { width: px( row.ms ) - x0 }, duration: 0.7, ease: 'power2.out' }, time );
		d.tl.show( `#${ id }-v${ i }`, time + 0.5 );

	} );

	return { x: px, y: top, h, bottom };

}

/**
 * Calls out the difference between two times under the bar of row `i`: a bracket from `from` to `to` ms and a label.
 *
 * @param {Object} d - The diagram.
 * @param {Object} chart - What speedChart returned.
 * @param {number} i - The row the bracket is under.
 * @param {number} from - The smaller time in ms.
 * @param {number} to - The larger time in ms.
 * @param {string} label - What it says.
 * @param {Object} [opts] - id, color, at (when it appears).
 */
export function speedDelta( d, chart, i, from, to, label, { id = 'delta', color = C.warn, at = 0 } = {} ) {

	const x0 = chart.x( from ), x1 = chart.x( to ), y = chart.y( i ) + chart.h + 20;

	d.add( group( id, [
		line( x0, chart.y( 0 ), x0, y, { stroke: color, sw: 2.5, dash: '6 8' } ),
		path( `M ${ x0 } ${ y - 10 } L ${ x0 } ${ y } L ${ x1 } ${ y } L ${ x1 } ${ y - 10 }`, { stroke: color, sw: 3 } ),
		text( ( x0 + x1 ) / 2, y + 42, label, { size: 36, weight: 900, mono: true, anchor: 'middle', fill: color } ),
	] ) );

	d.tl.show( `#${ id }`, at, { y: - 10 } );

}
