// The jitter is two entries of the projection matrix: they change each frame, and the sample moves inside its pixel.

import { C, circle, group, line, path, rect, text } from '../shared/draw.js';
import { JITTER } from './_taa.js';

// a perspective projection, row by row: the offset is in the third column of the first two rows
const MATRIX = [
	[ 'a', '·', 'δx', '·' ],
	[ '·', 'b', 'δy', '·' ],
	[ '·', '·', 'c', 'd' ],
	[ '·', '·', '−1', '·' ],
];

export default function ( d ) {

	const { tl } = d;

	// one pixel, its centre, and the sample that the offset moves away from it

	const size = 500, px = 200, top = 270, cx = px + size / 2, cy = top + size / 2;

	d.add( group( 'pixel', [
		rect( px, top, size, size, { fill: C.panel, stroke: C.dim, sw: 3 } ),
		JITTER.map( ( [ jx, jy ], k ) => circle( px + jx * size, top + jy * size, 7, { id: `trail-${ k }`, fill: C.faint } ) ),
		line( cx - 16, cy, cx + 16, cy, { stroke: C.dim, sw: 2 } ), line( cx, cy - 16, cx, cy + 16, { stroke: C.dim, sw: 2 } ),
		`<line id="offset" x1="${ cx }" y1="${ cy }" x2="${ cx }" y2="${ cy }" stroke="${ C.sun }" stroke-width="3" />`,
		circle( cx, cy, 16, { id: 'sample', fill: C.sun, stroke: C.ground, sw: 3 } ),
		text( cx, top + size + 48, 'one pixel', { size: 30, anchor: 'middle', fill: C.dim } ),
	] ) );

	// the matrix, with a gauge of the offset in each of its two entries

	const cw = 170, ch = 125, mx = 1000, at = ( i, j ) => [ mx + j * cw + cw / 2, top + i * ch + ch / 2 ], reach = 44;
	const bracket = ( x, way ) => path( `M ${ x + way * 26 } ${ top - 16 } L ${ x } ${ top - 16 } L ${ x } ${ top + 4 * ch + 16 } L ${ x + way * 26 } ${ top + 4 * ch + 16 }`, { sw: 4 } );
	const [ xx, xy ] = at( 0, 2 ), [ yx, yy ] = at( 1, 2 );

	d.add( group( 'matrix', [
		bracket( mx - 14, 1 ), bracket( mx + 4 * cw + 14, - 1 ),
		MATRIX.map( ( row, i ) => row.map( ( entry, j ) => text( at( i, j )[ 0 ], at( i, j )[ 1 ] + 16, entry, { size: 46, weight: 700, anchor: 'middle', mono: true, fill: entry === '·' ? C.faint : C.dim, cls: j === 2 && i < 2 ? 'jitter' : 'entry' } ) ) ),
		text( mx + 2 * cw, top + size + 48, 'projection matrix', { size: 30, anchor: 'middle', fill: C.dim } ),
	] ) );

	d.add( group( 'gauges', [
		rect( xx - cw / 2 + 8, xy - ch / 2 + 8, cw - 16, 2 * ch - 16, { fill: C.sun, 'fill-opacity': 0.14, stroke: C.sun, sw: 3, rx: 12 } ),
		text( xx - 22, xy + 16, 'δx', { size: 46, weight: 700, anchor: 'middle', mono: true, fill: C.sun } ),
		text( yx - 22, yy + 16, 'δy', { size: 46, weight: 700, anchor: 'middle', mono: true, fill: C.sun } ),
		// across for x, up and down for y, each with its zero marked
		line( xx - reach, xy + 44, xx + reach, xy + 44, { stroke: C.sun, sw: 3, opacity: 0.5 } ), line( xx, xy + 36, xx, xy + 52, { stroke: C.sun, sw: 3, opacity: 0.5 } ),
		line( yx + 50, yy - reach, yx + 50, yy + reach, { stroke: C.sun, sw: 3, opacity: 0.5 } ), line( yx + 42, yy, yx + 58, yy, { stroke: C.sun, sw: 3, opacity: 0.5 } ),
		circle( xx, xy + 44, 9, { id: 'gx', fill: C.sun } ), circle( yx + 50, yy, 9, { id: 'gy', fill: C.sun } ),
	] ) );

	d.add( text( mx + 2 * cw, top + size + 96, 'camera position unchanged', { id: 'rest', size: 30, weight: 700, anchor: 'middle', fill: C.good } ) );

	// the timeline: a new offset every step, from when it is named to the end

	const start = d.cue( 'a sub-pixel offset' ), step = 0.5, count = Math.floor( ( d.duration - 0.3 - start ) / step );

	tl.show( '#matrix', d.cue( 'added to' ), { x: 24 } );
	tl.show( '#gauges', d.cue( 'projection matrix' ) );
	tl.set( '#matrix .jitter', { opacity: 0 }, d.cue( 'projection matrix' ) );
	tl.show( '#rest', d.cue( 'The camera itself' ) );

	for ( let k = 0; k < JITTER.length; k ++ ) tl.set( `#trail-${ k }`, { opacity: 0 }, 0 );

	for ( let n = 0; n < count; n ++ ) {

		const k = n % JITTER.length, t = start + n * step, dx = JITTER[ k ][ 0 ] - 0.5, dy = JITTER[ k ][ 1 ] - 0.5, move = { duration: 0.25, ease: 'power2.out' };

		tl.to( '#sample', { x: dx * size, y: dy * size, ...move }, t );
		tl.to( '#offset', { attr: { x2: cx + dx * size, y2: cy + dy * size }, ...move }, t );
		tl.to( '#gx', { x: dx * 2 * reach, ...move }, t ).to( '#gy', { y: dy * 2 * reach, ...move }, t );
		tl.to( `#trail-${ k }`, { opacity: 1, duration: 0.2 }, t + step );

	}

}
