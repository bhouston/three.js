// The tables: a wheel of six slice rotations and a wheel of four step offsets, both turned by the frame number.
// The grid is the 24 pairs; the frames light the ones that occur, twelve of them, and then walk the same twelve again.

import { C, circle, group, line, polygon, rect, text } from '../shared/draw.js';
import { OFFSETS, ROTATIONS } from '../shared/noise.js';

export default function ( d ) {

	const { tl } = d;
	const WX = 290, WY = [ 370, 710 ], RADIUS = 118; // the wheels
	const GX = 880, GY = 300, CW = 150, CH = 112; // the grid: a column per rotation, a row per offset
	const FRAMES = 24;

	// a slice direction: a line through the pixel, turned
	const slice = ( x, y, degrees, r, fill = C.ink ) => {

		const a = degrees * Math.PI / 180, dx = Math.cos( a ) * r, dy = - Math.sin( a ) * r;
		return [ line( x - dx, y - dy, x + dx, y + dy, { stroke: C.faint, sw: 3 } ), line( x, y, x + dx, y + dy, { stroke: fill, sw: 5 } ), circle( x, y, 5, { fill } ) ];

	};

	// a step offset: where along the step the sample is taken
	const offset = ( x, y, value, w, fill = C.ink ) => [ line( x - w / 2, y, x + w / 2, y, { stroke: C.faint, sw: 3 } ), line( x - w / 2, y - 9, x - w / 2, y + 9, { stroke: C.faint, sw: 3 } ), line( x + w / 2, y - 9, x + w / 2, y + 9, { stroke: C.faint, sw: 3 } ), circle( x - w / 2 + value * w, y, 8, { fill } ) ];

	// a wheel of `count` slots, slot 0 at the top, with a hand that the frame turns
	const wheel = ( id, y, count, glyph, fill ) => group( id, [
		circle( WX, y, RADIUS, { fill: C.panel, stroke: C.edge, sw: 2 } ),
		Array.from( { length: count }, ( _, k ) => {

			const a = k / count * Math.PI * 2, x = WX + Math.sin( a ) * RADIUS * 0.68, sy = y - Math.cos( a ) * RADIUS * 0.68;
			return glyph( x, sy, k );

		} ),
		group( `${ id }-hand`, [
			polygon( [ [ WX, y - RADIUS + 6 ], [ WX - 16, y - RADIUS - 26 ], [ WX + 16, y - RADIUS - 26 ] ], { fill } ),
			circle( WX, y - RADIUS * 0.68, 31, { fill: 'none', stroke: fill, sw: 5 } ),
		] ),
	] );

	const cell = ( i, j ) => [ GX + i * CW, GY + j * CH ];
	const visited = new Set( Array.from( { length: FRAMES }, ( _, f ) => `${ f % 6 }-${ f % 4 }` ) );
	const cells = [];

	for ( let j = 0; j < 4; j ++ ) for ( let i = 0; i < 6; i ++ ) {

		const [ x, y ] = cell( i, j );

		cells.push(
			rect( x + 5, y + 5, CW - 10, CH - 10, { fill: C.panel, stroke: C.edge, sw: 2, rx: 10 } ),
			visited.has( `${ i }-${ j }` ) ? rect( x + 5, y + 5, CW - 10, CH - 10, { id: `c-${ i }-${ j }`, fill: C.sun, rx: 10 } ) : rect( x + 5, y + 5, CW - 10, CH - 10, { cls: 'never', stroke: C.warn, sw: 4, rx: 10, dash: '12 9' } ),
		);

	}

	d.add(
		group( 'six', [
			text( WX + RADIUS + 50, WY[ 0 ] - 8, 'six rotations', { size: 34, weight: 700, fill: C.sun } ),
			text( WX + RADIUS + 50, WY[ 0 ] + 34, 'slice direction', { size: 28, fill: C.dim } ),
			wheel( 'w6', WY[ 0 ], 6, ( x, y, k ) => slice( x, y, ROTATIONS[ k ], 22 ), C.sun ),
		] ),
		group( 'four', [
			text( WX + RADIUS + 50, WY[ 1 ] - 8, 'four offsets', { size: 34, weight: 700, fill: C.bounce } ),
			text( WX + RADIUS + 50, WY[ 1 ] + 34, 'along the step', { size: 28, fill: C.dim } ),
			wheel( 'w4', WY[ 1 ], 4, ( x, y, k ) => offset( x, y, OFFSETS[ k ], 48 ), C.bounce ),
		] ),
		group( 'frame', [
			text( WX + RADIUS + 50, 548, 'frame', { size: 30, fill: C.dim } ),
			text( WX + RADIUS + 150, 552, '0', { id: 'f', size: 52, weight: 900, mono: true } ),
		] ),

		group( 'grid', [
			text( GX + 5, 212, '6 × 4 = 24 pairs', { id: 'all', size: 40, weight: 700 } ),
			ROTATIONS.map( ( degrees, i ) => slice( GX + i * CW + CW / 2, GY - 34, degrees, 20, C.sun ) ),
			OFFSETS.map( ( value, j ) => offset( GX - 44, GY + j * CH + CH / 2, value, 44, C.bounce ) ),
			cells,
			rect( GX + 5, GY + 5, CW - 10, CH - 10, { id: 'cursor', stroke: C.ink, sw: 6, rx: 10 } ),
		] ),
		group( 'count', [
			text( GX + 96, 838, '0', { id: 'n', size: 76, weight: 900, mono: true, fill: C.sun, anchor: 'end' } ),
			text( GX + 112, 838, 'of 24', { size: 52, weight: 900 } ),
		] ),
		group( 'new', [
			text( GX + 5, 470, 'A new sample', { size: 64, weight: 900 } ),
			text( GX + 5, 548, 'every frame', { size: 64, weight: 900, fill: C.sun } ),
		] ),
		text( GX + 6 * CW - 5, 836, 'then it repeats', { id: 'repeats', size: 40, weight: 700, fill: C.warn, anchor: 'end' } ),
	);

	tl.show( '#new', d.cue( 'Temporal accumulation' ), { y: 12 } );
	tl.hide( '#new', d.cue( 'Six times four' ) - 0.4 );
	tl.show( '#six', d.cue( 'six rotations' ), { y: 12 } );
	tl.show( '#four', d.cue( 'four offsets' ), { y: 12 } );
	tl.show( '#frame', d.cue( 'Temporal accumulation' ) + 0.4 );
	tl.show( '#grid', d.cue( 'Six times four' ), { y: 12 } );
	tl.show( '#cursor, #count', d.cue( 'But both tables' ) );
	tl.show( '.never', d.cue( 'half of the combinations' ) );
	tl.show( '#repeats', d.cue( 'repeat after twelve' ) + 0.4 );

	// the first twelve frames until "repeat after twelve" is said, the next twelve after it
	const start = d.cue( 'But both tables' ) + 0.3, again = d.cue( 'repeat after twelve' ) + 0.4, end = d.duration - 0.4;
	const time = ( f ) => f < 12 ? start + ( again - start ) * f / 12 : again + ( end - again ) * ( f - 12 ) / 12;
	const seen = new Set();

	tl.set( '#w6-hand', { rotation: 0, svgOrigin: `${ WX } ${ WY[ 0 ] }` }, 0 );
	tl.set( '#w4-hand', { rotation: 0, svgOrigin: `${ WX } ${ WY[ 1 ] }` }, 0 );

	for ( let f = 0; f < FRAMES; f ++ ) {

		const at = time( f ), i = f % 6, j = f % 4, key = `#c-${ i }-${ j }`;

		if ( f > 0 ) {

			tl.to( '#w6-hand', { rotation: f * 60, svgOrigin: `${ WX } ${ WY[ 0 ] }`, duration: 0.12, ease: 'power2.out' }, at );
			tl.to( '#w4-hand', { rotation: f * 90, svgOrigin: `${ WX } ${ WY[ 1 ] }`, duration: 0.12, ease: 'power2.out' }, at );
			tl.set( '#f', { textContent: String( f ) }, at );
			tl.set( '#cursor', { x: i * CW, y: j * CH }, at );

		}

		if ( ! seen.has( key ) ) {

			seen.add( key );
			tl.show( key, at, { duration: 0.15 } );
			tl.set( '#n', { textContent: String( seen.size ) }, at );

		}

	}

}
