// The true coverage changes continuously. A single centre sample changes only once.

import { C, group, rect, text } from '../shared/draw.js';
import { edge, head, pixel } from './_alias.js';

export default function ( d ) {

	const { tl } = d, size = 460;
	const p = pixel( 'edge', 200, 320, size );
	const flip = d.cue( 'flips to white' ), start = d.cue( 'The area' );
	const half = Math.min( flip - start, d.cue( 'those sudden jumps' ) - flip );

	d.add( head( 'head', 'Why a moving edge flickers' ) );
	d.add( p.square(), p.shapes( edge( 0 ) ), p.frame() );
	d.add( p.dots( [[ 0.5, 0.5 ]], { r: 14, fill: C.sun, stroke: C.ground, sw: 3 } ) );
	d.add( text( 430, 840, 'one pixel', { size: 34, anchor: 'middle' } ) );

	for ( const [ id, x, label ] of [[ 'area', 840, 'area covered' ], [ 'sample', 1360, 'one sample' ]] ) {

		d.add( group( id, [
			rect( x, 370, 360, 360, { fill: '#000', stroke: C.dim, sw: 3 } ),
			rect( x, 370, 360, 360, { id: id + '-white', fill: '#fff', opacity: 0 } ),
			text( x + 180, 840, label, { size: 34, anchor: 'middle' } )
		] ) );

	}

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#area, #sample', start - 0.4 );
	tl.to( '#edge-shapes', { x: size, duration: 2 * half, ease: 'none' }, flip - half );
	tl.to( '#area-white', { opacity: 1, duration: 2 * half, ease: 'none' }, flip - half );
	tl.set( '#sample-white', { opacity: 1 }, flip );

}
