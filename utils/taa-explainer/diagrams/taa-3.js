// Why the order of the samples matters: after 4, 8 and 16 frames, a Halton sequence against a grid swept row by row.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { gridPoints, render, view } from '../shared/taa2d.js';
import { H, JITTER, W, pixel, scene } from './_taa.js';

const COUNTS = [ 4, 8, 16 ];

// the pixels around the shallow lower edge of the triangle, close up
const CROP = { x: 3, y: 5, w: 6, h: 2 };

export default function ( d ) {

	const { tl } = d;
	const side = 828, size = 300, cell = 75, w = CROP.w * cell, h = CROP.h * cell, tops = [ 250, 450, 650 ];

	// one pattern: its samples in a pixel, in order, and the edge after the first 4, 8 and 16 of them
	const column = ( id, x, name, points, verdict, fill ) => {

		const sx = x + side - w;

		d.add( group( id, [
			text( x + size / 2, 350, name, { id: `${ id }-name`, size: 40, weight: 700, anchor: 'middle' } ),
			pixel( x, 380, size, points, { id: `${ id }-px`, r: 12, centre: false } ),
			COUNTS.map( ( n, i ) => {

				const image = render( scene, W, H, points.slice( 0, n ) ).slice( CROP.y, CROP.y + CROP.h ).map( ( line ) => line.slice( CROP.x, CROP.x + CROP.w ) );
				const v = view( sx, tops[ i ], cell );

				return group( `${ id }-${ n }`, [
					`<clipPath id="${ id }-clip${ n }">${ rect( sx, tops[ i ], w, h ) }</clipPath>`,
					v.image( image ),
					view( sx - CROP.x * cell, tops[ i ] - CROP.y * cell, cell ).shapes( scene, { sw: 3, 'clip-path': `url(#${ id }-clip${ n })` } ),
					rect( sx, tops[ i ], w, h, { stroke: C.edge, sw: 2 } ),
					text( sx, tops[ i ] - 12, `after ${ n } frames`, { size: 26, fill: C.dim } ),
				] );

			} ),
			text( x + size / 2, 380 + size + 56, verdict, { id: `${ id }-verdict`, size: 30, weight: 700, anchor: 'middle', fill } ),
		] ) );

	};

	column( 'halton', SAFE.x, 'Halton', JITTER, 'spread across the pixel', C.good );
	column( 'grid', SAFE.right - side, 'Regular grid', gridPoints( 4 ), 'lopsided until the end', C.warn );

	// the samples of a batch land one by one, the batches before it dim, and its image follows
	const batch = ( id, i, at, shown = at + 0.5 ) => {

		const from = i === 0 ? 0 : COUNTS[ i - 1 ], to = COUNTS[ i ];

		for ( let k = from; k < to; k ++ ) tl.show( `#${ id }-px-d${ k }`, at + ( k - from ) * 0.5 / ( to - from ), { duration: 0.2, scale: 2.5 } );
		for ( let k = 0; k < from; k ++ ) tl.to( `#${ id }-px-d${ k }`, { fill: C.dim, duration: 0.2 }, at );

		tl.show( `#${ id }-${ to }`, shown, { x: - 16 } );

	};

	tl.show( '#halton-name', d.cue( 'The first few', - 0.6 ) );
	tl.show( '#halton-px', d.cue( 'The first few', - 0.2 ) );
	batch( 'halton', 0, d.cue( 'The first few' ), d.cue( 'already spread' ) );
	batch( 'halton', 1, d.cue( 'after a few frames' ) );
	batch( 'halton', 2, d.cue( 'as we add more' ) );
	tl.show( '#halton-verdict', d.cue( 'as we add more', 0.9 ) );

	const grid = d.cue( 'A regular grid' );

	tl.show( '#grid-name, #grid-px', grid );
	batch( 'grid', 0, d.cue( 'sweep across' ) );
	batch( 'grid', 1, d.cue( 'row by row' ) );
	tl.show( '#grid-verdict', d.cue( 'lopsided' ) );
	batch( 'grid', 2, d.cue( 'until we finish' ) );

}
