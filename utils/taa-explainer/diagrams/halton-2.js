// The Halton sequence: its first 4, 8 and 16 points each cover the pixel, and 16 of them against the 64 of the grid on the edge of halton-1.

import { C, circle, group, text } from '../shared/draw.js';
import { gridPoints, haltonPoints } from '../shared/taa2d.js';
import { edge, head, pixel, sweep } from './_alias.js';

export default function ( d ) {

	const { tl } = d, points = haltonPoints( 16 );

	d.add( head( 'head', 'The Halton sequence' ), head( 'keep', 'Every prefix is well spread', { fill: C.sun } ) );

	// three pixels: the first 4, 8 and 16 points. Those a pixel has in common with the one before it are dim.

	const size = 520, top = 290, counts = [ 4, 8, 16 ];

	d.add( group( 'prefixes', counts.map( ( count, a ) => {

		const p = pixel( `h${ count }`, 96 + a * 604, top, size ), before = counts[ a - 1 ] ?? 0;

		return group( `h${ count }`, [
			p.square(), p.frame(),
			points.slice( 0, count ).map( ( [ x, y ], k ) => group( undefined, [
				circle( p.v.X( x ), p.v.Y( y ), 19, { fill: C.sun, 'fill-opacity': k < before ? 0.3 : 1 } ),
				text( p.v.X( x ), p.v.Y( y ) + 8, k + 1, { size: 22, weight: 700, mono: true, anchor: 'middle', fill: k < before ? C.dim : C.ground } ),
			], { cls: k < before ? 'old' : 'new' } ) ),
			text( p.x + size / 2, top + size + 56, `first ${ count }`, { size: 40, weight: 900, anchor: 'middle', cls: 'name' } ),
		] );

	} ) ) );

	// the grid and the sequence on the same edge: what each measures as it sweeps, and where it stops here

	const stop = 0.4, side = 460, lead = 0.02;

	const versus = ( id, x, offsets, label ) => {

		const p = pixel( id, x, 300, side ), measured = sweep( offsets );

		return [
			p.square(), p.shapes( edge( - lead ) ), p.frame(),
			p.dots( offsets, { id: `${ id }-dots`, r: 11, mark: ( k ) => `k${ k }` } ),
			text( x + side / 2, 282, label, { size: 30, weight: 700, anchor: 'middle' } ),
			text( x + side / 2, 300 + side + 52, `${ measured.levels } levels`, { size: 40, weight: 900, anchor: 'middle', cls: 'levels' } ),
			text( x + side / 2, 300 + side + 100, [ 'average error ', [ `${ measured.error }%`, C.sun ]], { size: 30, weight: 700, anchor: 'middle', cls: 'error' } ),
		];

	};

	const grid = gridPoints( 8 );

	d.add( group( 'versus', [ versus( 'g', 400, grid, `${ grid.length } on a grid` ), versus( 'h', 1060, points, `${ points.length } Halton` ) ] ) );

	// the timeline

	tl.show( '#head', d.cue( 'Halton sequence' ), { x: - 24 } );
	tl.show( '#h4 .new', d.cue( 'Each new point' ), { stagger: ( d.cue( 'So any prefix' ) - d.cue( 'Each new point' ) ) / 4, duration: 0.25, scale: 0.2 } );
	tl.show( '#h4 .name', d.cue( 'the first four' ) ).pulse( '#h4 .new', d.cue( 'the first four' ), { amount: 1.25 } );

	for ( const [ count, phrase, stagger ] of [[ 8, 'the first eight', 0.12 ], [ 16, 'the first sixteen', 0.08 ]] ) {

		tl.show( `#h${ count } .old, #h${ count } .name`, d.cue( phrase ), { duration: 0.2 } );
		tl.show( `#h${ count } .new`, d.cue( phrase, 0.2 ), { stagger, duration: 0.25, scale: 0.2 } );

	}

	const versusAt = d.cue( 'Sixteen Halton' ), start = versusAt + 0.5, length = d.cue( 'full grid' ) - start;

	tl.hide( '#prefixes', versusAt - 0.3 ).show( '#versus', versusAt );

	// the edge sweeps into both pixels and stops; a sample lights up as it is passed
	const when = ( x ) => start + length * ( x + lead ) / ( stop + lead );

	tl.fromTo( '#g-shapes, #h-shapes', { x: 0 }, { x: side * ( stop + lead ), duration: length, ease: 'none' }, start );
	grid.forEach( ( [ x ], k ) => x < stop && tl.to( `#g-dots .k${ k }`, { fill: C.sun, duration: 0.1 }, when( x ) ) );
	points.forEach( ( [ x ], k ) => x < stop && tl.to( `#h-dots .k${ k }`, { fill: C.sun, duration: 0.1 }, when( x ) ) );

	tl.show( '#versus .levels', d.cue( 'most of the quality' ) ).show( '#versus .error', d.cue( 'of the full grid' ) );

	const keep = d.cue( 'Remember' );

	tl.hide( '#head', keep - 0.3 ).show( '#keep', keep, { x: - 24 } );

}
