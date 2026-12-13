// The two changes of TAAU: a longer jitter sequence, so every output pixel gets samples, and a mip bias toward sharper levels.

import { C, arrow, group, line, panel, rect, text } from '../shared/draw.js';
import { haltonPoints, view } from '../shared/taa2d.js';
import { head } from './_up.js';

// output pixels per render pixel, as in up-2, and the lengths of the two sequences drawn: they are settings, so never written
const RATIO = 1.5, SHORT = 2, LONG = 16;

export default function ( d ) {

	const { tl } = d;

	d.add( head( 'Two more things change' ) );
	d.add( group( 'one', [ panel( 96, 280, 840, 600 ), text( 132, 344, '1', { size: 40, weight: 900, fill: C.sun } ), text( 176, 344, 'A longer jitter sequence', { id: 'title-one', size: 40, weight: 700 } ) ] ) );
	d.add( group( 'two', [ panel( 984, 280, 840, 600 ), text( 1020, 344, '2', { size: 40, weight: 900, fill: C.sun } ), text( 1064, 344, 'A mip bias', { id: 'title-two', size: 40, weight: 700 } ) ] ) );

	// 1: two by two render pixels over three by three output pixels, with the samples of a short and of a long sequence

	const CELL = 108, TOP = 420;

	const block = ( id, x, count, label ) => {

		const out = view( x, TOP, CELL ), low = view( x, TOP, CELL * RATIO ), hits = Array( 9 ).fill( 0 ), dots = [];

		for ( const [ jx, jy ] of haltonPoints( count ) ) for ( let j = 0; j < 2; j ++ ) for ( let i = 0; i < 2; i ++ ) {

			const px = ( i + jx ) * RATIO, py = ( j + jy ) * RATIO;

			hits[ Math.floor( px ) + 3 * Math.floor( py ) ] ++;
			dots.push( out.dot( px, py, { r: 7, fill: C.sun, stroke: C.ground, sw: 2, cls: 'dot' } ) );

		}

		const empty = hits.filter( ( n ) => n === 0 ).length;

		return group( id, [
			group( `${ id }-grid`, [
				rect( low.X( 0 ), low.Y( 0 ), low.cell, low.cell, { fill: C.sun, 'fill-opacity': 0.12 } ),
				out.grid( 3, 3, { stroke: C.bounce, sw: 1.5 } ),
				low.grid( 2, 2, { stroke: C.sun, sw: 4 } ),
			] ),
			hits.map( ( n, k ) => n === 0 ? rect( out.X( k % 3 ) + 5, out.Y( Math.floor( k / 3 ) ) + 5, CELL - 10, CELL - 10, { fill: C.warn, 'fill-opacity': 0.3, stroke: C.warn, sw: 3, cls: 'empty' } ) : '' ),
			dots,
			text( x + 1.5 * CELL, TOP + 3 * CELL + 46, label, { size: 30, weight: 700, anchor: 'middle', cls: 'label' } ),
			text( x + 1.5 * CELL, TOP + 3 * CELL + 84, empty > 0 ? `${ empty } output pixels empty` : 'every pixel gets its share', { size: 26, anchor: 'middle', fill: empty > 0 ? C.warn : C.good, cls: 'note' } ),
		] );

	};

	d.add( block( 'short', 150, SHORT, 'short sequence' ), block( 'long', 558, LONG, 'longer sequence' ) );

	// 2: a mip pyramid, the level picked for the render, and the lookup biased one level sharper

	const sizes = [ 256, 128, 64, 32 ], base = 690, gap = 80, starts = sizes.map( ( _, i ) => 1050 + sizes.slice( 0, i ).reduce( ( sum, size ) => sum + size + gap, 0 ) );
	const centre = ( i ) => starts[ i ] + sizes[ i ] / 2, picked = 2;

	const level = ( i ) => {

		const size = sizes[ i ], x = starts[ i ], y = base - size, n = size / 16, cell = size / n, squares = [];

		// a checker texture: each level has half the texels across of the one before
		for ( let v = 0; v < n; v ++ ) for ( let u = 0; u < n; u ++ ) squares.push( rect( x + u * cell, y + v * cell, cell, cell, { fill: ( u + v ) % 2 === 0 ? C.dim : C.edge, 'shape-rendering': 'crispEdges' } ) );

		return group( `level-${ i }`, [ squares, rect( x, y, size, size, { stroke: C.dim, sw: 2 } ) ] );

	};

	d.add( group( 'pyramid', [
		sizes.map( ( _, i ) => level( i ) ),
		text( starts[ 0 ], base + 44, 'sharp', { size: 26, fill: C.dim } ),
		text( starts[ 3 ] + sizes[ 3 ], base + 44, 'blurry', { size: 26, fill: C.dim, anchor: 'end' } ),
		line( starts[ 0 ] + 90, base + 35, starts[ 3 ] + sizes[ 3 ] - 100, base + 35, { stroke: C.faint, sw: 2 } ),
	] ) );

	// the pointer is drawn at the picked level, and slides to the sharper one
	const slide = centre( picked - 1 ) - centre( picked );

	d.add( group( 'pick', [ arrow( centre( picked ), base + 150, centre( picked ), base + 70, { stroke: C.warn, sw: 5, head: 18 } ) ] ) );
	d.add( text( centre( picked ), base + 150, 'too blurry', { id: 'pick-note', size: 30, weight: 700, anchor: 'middle', fill: C.warn, dy: 34 } ) );
	d.add( group( 'bias', [ arrow( centre( picked ), base + 150, centre( picked ), base + 70, { stroke: C.good, sw: 5, head: 18 } ) ] ) );
	d.add( text( centre( picked - 1 ), base + 150, 'sharper', { id: 'bias-note', size: 30, weight: 700, anchor: 'middle', fill: C.good, dy: 34 } ) );
	d.add( rect( starts[ picked ] - 6, base - sizes[ picked ] - 6, sizes[ picked ] + 12, sizes[ picked ] + 12, { id: 'ring', stroke: C.warn, sw: 4, rx: 4 } ) );
	d.add( rect( starts[ picked - 1 ] - 6, base - sizes[ picked - 1 ] - 6, sizes[ picked - 1 ] + 12, sizes[ picked - 1 ] + 12, { id: 'ring-bias', stroke: C.good, sw: 4, rx: 4 } ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );

	const covers = d.cue( 'Each rendered pixel' ), so = d.cue( 'so the jitter sequence' ), longer = d.cue( 'the jitter sequence gets longer' ), share = d.cue( 'to give every output pixel' );

	tl.show( '#one', covers, { y: 16 } ).show( '#short-grid', covers + 0.2 );
	tl.show( '#title-one', so, { x: - 16 } );
	tl.show( '#short .dot', so, { duration: 0.15, stagger: 0.08 } ).show( '#short .label', so ).show( '#short .empty, #short .note', so + 0.8 );
	tl.show( '#long-grid, #long .label', longer + 0.4 ).show( '#long .dot', longer + 0.5, { duration: 0.15, stagger: ( share - longer ) / ( LONG * 4 ) } );
	tl.show( '#long .note', share + 0.3 );

	const gpu = d.cue( 'And the GPU picks' ), blurry = d.cue( 'too blurry' ), biased = d.cue( 'biased toward sharper' );

	tl.to( '#one', { opacity: 0.4, duration: 0.3 }, gpu ).to( '#short, #long', { opacity: 0.4, duration: 0.3 }, gpu );
	tl.show( '#two', gpu, { y: 16 } ).show( '#pyramid', gpu + 0.2 );
	tl.show( '#pick, #ring', d.cue( 'for the smaller render' ) ).show( '#pick-note', blurry );
	tl.show( '#title-two', d.cue( 'so texture lookups' ), { x: - 16 } );
	tl.show( '#bias, #bias-note, #ring-bias', biased ).to( '#bias', { x: slide, duration: 0.6, ease: 'power2.inOut' }, biased );
	tl.to( '#pick, #pick-note, #ring', { opacity: 0.35, duration: 0.3 }, biased );

}
