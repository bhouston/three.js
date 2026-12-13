// A history fetched between pixel centres: the average of four softens it a little every frame, and a Catmull-Rom fetch does not.

import { C, SAFE, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';
import { css, view } from '../shared/taa2d.js';
import { catmullRom, grey, head, linear, refetched, settled } from './_motion.js';

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'head', '2 · Fetching between pixel centres' ) );

	// a corner of the history, and a point that falls between four of its pixel centres

	const patch = settled( 0, 9, 10 ).slice( 1, 5 ).map( ( row ) => row.slice( 1, 5 ) );
	const v = view( SAFE.x + 60, 300, 135 ), fx = 0.4, fy = 0.35, px = v.X( 1.5 + fx ), py = v.Y( 1.5 + fy );
	const taps = [[ 1, 1, ( 1 - fx ) * ( 1 - fy ) ], [ 2, 1, fx * ( 1 - fy ) ], [ 1, 2, ( 1 - fx ) * fy ], [ 2, 2, fx * fy ]];
	const mixed = [ 0, 1, 2 ].map( ( k ) => taps.reduce( ( sum, [ i, j, weight ] ) => sum + patch[ j ][ i ][ k ] * weight, 0 ) );
	const centres = [];

	for ( let j = 0; j < 4; j ++ ) for ( let i = 0; i < 4; i ++ ) centres.push( circle( v.X( i + 0.5 ), v.Y( j + 0.5 ), 5, { fill: C.dim } ) );

	const x0 = v.X( 4 ) + 150, bar = 330;

	d.add( group( 'fetch', [
		v.image( patch ), v.grid( 4, 4, { stroke: C.edge, sw: 2 } ), centres,
		text( v.X( 0 ), v.Y( 4 ) + 40, 'history', { size: 30, weight: 700, fill: C.bounce } ),
		group( 'four', [
			taps.map( ( [ i, j, weight ] ) => line( px, py, v.X( i + 0.5 ), v.Y( j + 0.5 ), { stroke: C.bounce, sw: 3 + weight * 22 } ) ),
			taps.map( ( [ i, j ] ) => circle( v.X( i + 0.5 ), v.Y( j + 0.5 ), 12, { fill: C.bounce, stroke: C.ground, sw: 3 } ) ),
		] ),
		circle( px, py, 14, { id: 'point', fill: C.sun, stroke: C.ground, sw: 4 } ),
		group( 'average', [
			text( x0, 340, 'Four pixels, weighted', { size: 40, weight: 700 } ),
			taps.map( ( [ i, j, weight ], n ) => group( null, [
				rect( x0, 380 + n * 84, 64, 64, { fill: css( patch[ j ][ i ] ), stroke: C.bounce, sw: 3 } ),
				rect( x0 + 90, 380 + n * 84 + 20, bar * weight / taps[ 0 ][ 2 ], 24, { fill: C.bounce, rx: 4 } ),
			], { cls: 'tap' } ) ),
		] ),
		group( 'mixed', [
			arrow( x0 + bar + 130, 536, x0 + bar + 230, 536, { sw: 5, head: 18 } ),
			rect( x0 + bar + 260, 456, 160, 160, { fill: css( mixed ), stroke: C.sun, sw: 4 } ),
			text( x0 + bar + 340, 664, 'a little blurred', { size: 30, weight: 700, fill: C.warn, anchor: 'middle' } ),
		] ),
	] ) );

	// a sharp edge in a row of pixels, fetched a quarter of a pixel off the centres again and again

	const N = 20, OFFSET = 0.25, COUNTS = [ 0, 4, 16, 32 ], cell = 38, pitch = 128, top = 330;
	const step = Array.from( { length: N }, ( _, i ) => i < N / 2 ? 0 : 1 );

	const column = ( id, x, fetch, fill ) => group( id, COUNTS.map( ( count, n ) => {

		const row = refetched( step, fetch, count, OFFSET ), y = top + n * pitch, base = y + 40;
		const profile = row.map( ( value, i ) => `${ i === 0 ? 'M' : 'L' } ${ x + ( i + 0.5 ) * cell } ${ ( base - value * 32 ).toFixed( 1 ) }` ).join( ' ' );

		return group( null, [
			path( profile, { stroke: fill, sw: 4 } ),
			row.map( ( value, i ) => rect( x + i * cell, y + 48, cell, 44, { fill: css( grey( value ) ), stroke: C.edge, sw: 1 } ) ),
		], { cls: 'row' } );

	} ) );

	const xa = SAFE.x, xb = SAFE.right - N * cell, title = ( id, x, label, fill ) => text( x, top - 26, label, { id, size: 34, weight: 700, fill } );
	const note = ( id, x, label, fill ) => text( x + N * cell / 2, top + 3 * pitch + 140, label, { id, size: 30, weight: 700, fill, anchor: 'middle' } );

	d.add( group( 'again', [
		column( 'a', xa, linear, C.warn ), title( 'a-title', xa, 'bilinear', C.warn ), note( 'a-note', xa, 'softer every frame', C.warn ),
		column( 'b', xb, catmullRom, C.good ), title( 'b-title', xb, 'Catmull-Rom bicubic', C.good ), note( 'b-note', xb, 'keeps more contrast', C.good ),
		group( 'counts', COUNTS.map( ( count, n ) => text( SAFE.cx, top + n * pitch + 80, count === 0 ? 'a sharp edge' : `${ count } fetches`, { size: 26, fill: C.dim, anchor: 'middle', cls: 'count' } ) ) ),
	] ) );

	// the timeline

	tl.show( '#head', d.cue( 'Second' ), { x: - 24 } );
	tl.show( '#fetch', d.cue( 'the reprojected point' ) ).show( '#point', d.cue( 'almost never lands' ), { scale: 2.5 } );
	tl.show( '#four', d.cue( 'A plain bilinear' ) ).show( '#average', d.cue( 'A plain bilinear' ) ).show( '#average .tap', d.cue( 'A plain bilinear', 0.2 ), { stagger: 0.12 } );
	tl.show( '#mixed', d.cue( 'blurs a little' ) );

	const again = d.cue( 'compounds every frame' );

	tl.hide( '#fetch', again - 0.35 ).show( '#again', again );
	tl.show( '#a-title', again ).show( '#a .row', again, { stagger: 0.45 } ).show( '#counts .count', again, { stagger: 0.45 } );
	tl.show( '#b .row', d.cue( 'a sharper filter' ), { stagger: 0.3 } ).show( '#b-title', d.cue( 'usually a Catmull-Rom' ) );
	tl.show( '#a-note, #b-note', d.cue( 'careless TAA' ) );

}
