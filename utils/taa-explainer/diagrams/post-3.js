// A wire thinner than a pixel: sampled at pixel centres it is broken dashes, differently in every frame. A filter of one frame cannot bring it back.

import { C, SAFE, group, text } from '../shared/draw.js';
import { DARK, INK, moved, render, view } from '../shared/taa2d.js';

const W = 12, H = 8, MOVE = 0.3; // pixels the wire moves down each frame
const wire = { background: DARK, shapes: [ { points: [[ - 1, 1.6 ], [ 13, 5.4 ], [ 13, 5.76 ], [ - 1, 1.96 ]], color: INK } ] };
const empty = render( { background: DARK, shapes: [] }, W, H );

export default function ( d ) {

	const { tl } = d, cell = 44, top = 280, gap = ( SAFE.w - 3 * W * cell ) / 2;

	for ( const n of [ 0, 1, 2 ] ) {

		const x = SAFE.x + n * ( W * cell + gap ), v = view( x, top, cell ), scene = moved( wire, 0, n * MOVE ), image = render( scene, W, H );
		const hit = image[ 0 ].filter( ( _, i ) => image.some( ( row ) => row[ i ][ 0 ] > 0.5 ) ).length;

		// the outline of the wire is clipped to the frame by a nested svg
		d.add( group( `f${ n }`, [
			group( `f${ n }-grid`, [ v.image( empty ), v.image( image, { id: `f${ n }-px` } ), v.grid( W, H, { stroke: C.edge } ) ] ),
			`<svg x="${ x }" y="${ top }" width="${ W * cell }" height="${ H * cell }">${ view( 0, 0, cell ).shapes( scene, { id: `f${ n }-wire`, stroke: C.sun, sw: 2, fill: C.sun, 'fill-opacity': 0.75 } ) }</svg>`,
			group( `f${ n }-centres`, empty.map( ( row, j ) => row.map( ( _, i ) => v.dot( i + 0.5, j + 0.5, { r: 3.5, fill: image[ j ][ i ][ 0 ] > 0.5 ? C.ground : C.dim } ) ) ) ),
			group( `f${ n }-note`, [
				text( x, top + H * cell + 46, `frame ${ n + 1 }`, { size: 30, weight: 700 } ),
				text( x + W * cell, top + H * cell + 46, `${ hit } of ${ W } columns`, { size: 28, fill: C.warn, anchor: 'end' } ),
			] ),
		] ) );

	}

	d.add( text( SAFE.x, 230, 'Only what was sampled', { id: 'head', size: 52, weight: 900 } ) );
	d.add( text( SAFE.cx, 836, 'flicker', { id: 'flicker', size: 52, weight: 900, fill: C.warn, anchor: 'middle' } ) );

	// the first frame is large and in the middle until the others come

	const big = 1.55, shift = ( SAFE.w - W * cell * big ) / 2;

	tl.set( '#f0', { scale: big, x: shift, svgOrigin: `${ SAFE.x } ${ top }` }, 0 );
	tl.show( '#head', 0.3, { x: - 24 } ).show( '#f0-grid', 0.5 ).show( '#f0-centres', d.cue( 'only see one frame' ), { duration: 0.8 } );
	tl.show( '#f0-wire', d.cue( 'A thin wire' ), { x: - 40, duration: 0.6 } );

	const lost = d.cue( 'simply not in the image' );

	tl.set( '#f0-px', { opacity: 0 }, 0 ).to( '#f0-px', { opacity: 1, duration: 0.5 }, lost ).to( '#f0-wire', { opacity: 0.35, duration: 0.5 }, lost + 0.3 );
	tl.to( '#f0-wire', { opacity: 0, duration: 0.6 }, d.cue( 'no filter can bring it back' ) ).to( '#f0-centres', { opacity: 0.4, duration: 0.6 }, d.cue( 'no filter can bring it back' ) );

	const next = d.cue( 'the guess changes' );

	tl.to( '#f0', { scale: 1, x: 0, duration: 0.7, ease: 'power2.inOut' }, next - 0.8 ).show( '#f0-note', next );
	tl.set( '#f1-centres, #f2-centres', { opacity: 0.4 }, 0 ).set( '#f1-wire, #f2-wire', { opacity: 0 }, 0 );
	tl.show( '#f1', next, { x: - 30 } ).show( '#f2', d.cue( 'from frame to frame' ), { x: - 30 } );
	tl.show( '#flicker', d.cue( 'flicker' ), { scale: 0.7 } );

}
