// One noisy sample per pixel, a different one every frame, averaged by the history.

import { C, SAFE, text } from '../shared/draw.js';
import { average, view } from '../shared/taa2d.js';

// A hash of pixel and frame in [ 0, 1 ): the random sample of a frame, the same in every render of the video.
const hash = ( i, j, f ) => {

	const s = Math.sin( i * 127.1 + j * 311.7 + f * 74.7 ) * 43758.5453;
	return s - Math.floor( s );

};

const W = 24, H = 16;

// What converges: a soft gradient, as a penumbra or a glossy reflection is. A sample is lit with that probability.
const signal = ( i, j ) => Math.min( Math.max( 0.5 + ( i - W / 2 ) / 14 - ( j - H / 2 ) / 40, 0 ), 1 );
const frame = ( f ) => Array.from( { length: H }, ( _, j ) => Array.from( { length: W }, ( _, i ) => {

	const v = hash( i, j, f ) < signal( i, j ) ? 1 : 0.06;
	return [ v, v * 0.86, v * 0.6 ];

} ) );

export default function ( d ) {

	const { tl } = d, cell = 22, gap = ( SAFE.w - 3 * W * cell ) / 2;
	const counts = [ 1, 4, 32 ], labels = [ '1 frame', '4 frames', '32 frames' ];

	d.add( text( SAFE.x, 230, 'One noisy ray per pixel', { id: 'head', size: 52, weight: 900 } ) );

	counts.forEach( ( n, k ) => {

		const x = SAFE.x + k * ( W * cell + gap ), v = view( x, 300, cell );

		d.add( v.image( average( Array.from( { length: n }, ( _, f ) => frame( f ) ) ), { id: `image${ k }` } ) );
		d.add( text( x, 300 + H * cell + 50, labels[ k ], { id: `label${ k }`, size: 34, weight: 700, fill: k === 2 ? C.good : C.ink } ) );

	} );

	d.add( text( SAFE.x, 820, [ 'reflections  ·  global illumination  ·  soft shadows', [ '   averaged by the history', C.dim ]], { id: 'uses', size: 34, weight: 700 } ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#image0, #label0', d.cue( 'single noisy ray' ) );
	tl.show( '#uses', d.cue( 'For reflections' ), { x: - 24 } );
	tl.show( '#image1, #label1', d.cue( 'every frame' ) );
	tl.show( '#image2, #label2', d.cue( 'average the noise away' ) );

}
