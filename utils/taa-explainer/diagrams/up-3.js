// The step TAAU adds: an output pixel gathers the render samples near it, weighted by distance,
// and trusts the new frame by how close they came.

import { C, group, line, rect, text } from '../shared/draw.js';
import { view } from '../shared/taa2d.js';
import { head } from './_up.js';

// the patch in output pixels, output pixels per render pixel as in up-2, and where this frame's sample is in a render pixel
const W = 6, H = 3, CELL = 170, X = 96, Y = 300, RATIO = 1.5, JITTER = 0.4;

// two output pixels: a sample landed on the first, none came close to the second
const NEAR = [ 3, 0 ], FAR = [ 1, 1 ];

export default function ( d ) {

	const { tl } = d, out = view( X, Y, CELL ), low = view( X, Y, CELL * RATIO );

	const samples = [];

	for ( let j = 0; j < H / RATIO; j ++ ) for ( let i = 0; i < W / RATIO; i ++ ) samples.push( [ ( i + JITTER ) * RATIO, ( j + JITTER ) * RATIO ] );

	// how much a sample counts for an output pixel: it falls off with the distance to the centre of the pixel
	const weight = ( [ sx, sy ], [ i, j ] ) => Math.exp( - 2 * ( ( sx - i - 0.5 ) ** 2 + ( sy - j - 0.5 ) ** 2 ) );
	const best = ( pixel ) => Math.max( ...samples.map( ( sample ) => weight( sample, pixel ) ) );

	if ( best( NEAR ) < 0.9 || best( FAR ) > 0.3 ) throw new Error( 'up-3: the two pixels do not differ.' );

	d.add( head( 'One step is new: reconstruction' ) );
	d.add( out.grid( W, H, { id: 'fine', stroke: C.bounce, sw: 1.5 } ) );
	d.add( low.grid( W / RATIO, H / RATIO, { id: 'coarse', stroke: C.sun, sw: 4 } ) );

	// a pixel that gathers: its square, and a line to every sample that counts, as thick as its weight
	const gather = ( id, pixel, color ) => group( id, [
		rect( out.X( pixel[ 0 ] ) + 4, out.Y( pixel[ 1 ] ) + 4, CELL - 8, CELL - 8, { fill: color, 'fill-opacity': 0.22, stroke: color, sw: 5 } ),
		samples.filter( ( sample ) => weight( sample, pixel ) > 0.02 ).map( ( sample ) => line( out.X( sample[ 0 ] ), out.Y( sample[ 1 ] ), out.X( pixel[ 0 ] + 0.5 ), out.Y( pixel[ 1 ] + 0.5 ), { stroke: C.ink, sw: 2 + 12 * weight( sample, pixel ), cls: 'ray' } ) ),
		rect( out.X( pixel[ 0 ] + 0.5 ) - 9, out.Y( pixel[ 1 ] + 0.5 ) - 9, 18, 18, { fill: color, stroke: C.ground, sw: 3 } ),
	] );

	d.add( gather( 'near', NEAR, C.sun ), gather( 'far', FAR, C.bounce ) );
	d.add( group( 'samples', samples.map( ( [ x, y ] ) => out.dot( x, y, { r: 13, fill: C.sun, stroke: C.ground, sw: 3, cls: 'dot' } ) ) ) );

	d.add( group( 'legend', [
		text( X, Y + H * CELL + 50, [[ 'render pixels', C.sun ], ' and this frame\'s samples, over the ', [ 'output pixels', C.bounce ]], { size: 30, weight: 700 } ),
	] ) );

	// what each of the two pixels is blended from: a bar, the new frame in amber and the history in cyan
	const side = X + W * CELL + 70, wide = 1824 - side;

	const verdict = ( id, y, title, color, share ) => group( id, [
		text( side, y, title, { size: 40, weight: 700, fill: color } ),
		rect( side, y + 34, wide * share, 64, { fill: C.sun, cls: 'new' } ),
		rect( side + wide * share + 6, y + 34, wide * ( 1 - share ) - 6, 64, { fill: C.bounce, cls: 'old' } ),
		text( side, y + 140, 'new frame', { size: 26, fill: C.sun } ),
		text( side + wide, y + 140, 'history', { size: 26, fill: C.bounce, anchor: 'end' } ),
	] );

	d.add( verdict( 'near-verdict', 360, 'a sample landed on it', C.sun, 0.7 ), verdict( 'far-verdict', 640, 'none came close', C.bounce, 0.12 ) );

	// the timeline

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#coarse, #legend', d.cue( 'A low resolution sample' ) ).show( '#samples .dot', d.cue( 'A low resolution sample', 0.2 ), { duration: 0.2, stagger: 0.05, scale: 0.2 } );

	const gathers = d.cue( 'So each output pixel' ), landed = d.cue( 'Where a sample landed' ), none = d.cue( 'Where none came close' );

	tl.show( '#near', gathers ).show( '#near .ray', d.cue( 'weighted by how close' ), { duration: 0.3, stagger: 0.08 } );
	tl.show( '#near-verdict', landed, { x: 24 } );
	tl.to( '#near', { opacity: 0.35, duration: 0.3 }, none ).to( '#near-verdict', { opacity: 0.4, duration: 0.3 }, none );
	tl.show( '#far', none ).show( '#far-verdict', d.cue( 'it leans on its history' ), { x: 24 } );

}
