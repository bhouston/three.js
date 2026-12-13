// MSAA: several coverage samples in a pixel, but one run of the pixel shader. Supersampling shades every sample.

import { C, SAFE, text } from '../shared/draw.js';
import { EDGE, WALL, key, pixel } from './_msaa.js';

export default function ( d ) {

	const { tl } = d, size = 270, cols = [ 440, 1140 ], rows = [ 220, 570 ];

	d.add( text( cols[ 0 ] + size / 2, 195, 'an edge', { id: 'col-edge', size: 26, fill: C.dim, anchor: 'middle' } ) );
	d.add( text( cols[ 1 ] + size / 2, 195, 'a flat wall', { id: 'col-wall', size: 26, fill: C.dim, anchor: 'middle' } ) );

	d.add( text( SAFE.x, rows[ 0 ] + 120, 'Supersampling', { id: 'ss-name', size: 40, weight: 900 } ) );
	d.add( key( 'ss-key', SAFE.x, rows[ 0 ] + 175, 'shade every sample', C.warn ) );

	d.add( text( SAFE.x, rows[ 1 ] + 100, 'MSAA', { id: 'ms-name', size: 40, weight: 900, fill: C.sun } ) );
	d.add( key( 'ms-key-smp', SAFE.x, rows[ 1 ] + 155, 'depth + coverage' ) );
	d.add( key( 'ms-key-shade', SAFE.x, rows[ 1 ] + 200, 'shade once', C.good ) );

	d.add(
		pixel( 'ss-edge', cols[ 0 ], rows[ 0 ], size, EDGE ).svg, pixel( 'ss-wall', cols[ 1 ], rows[ 0 ], size, WALL ).svg,
		pixel( 'ms-edge', cols[ 0 ], rows[ 1 ], size, EDGE, { msaa: true } ).svg, pixel( 'ms-wall', cols[ 1 ], rows[ 1 ], size, WALL, { msaa: true } ).svg,
	);

	// supersampling: every sample is shaded, on the edge and on the wall

	tl.show( '#ss-name, #col-edge, #ss-edge', 0.3 );
	tl.show( '#ss-edge .shade, #ss-edge .fill', 0.7, { stagger: 0.12, scale: 0.4 } ).show( '#ss-key, #ss-edge-out, #ss-edge-n', 1.3 );

	const wall = d.cue( 'even on flat walls' );

	tl.show( '#col-wall, #ss-wall', wall );
	tl.show( '#ss-wall .shade, #ss-wall .fill', wall + 0.3, { stagger: 0.12, scale: 0.4 } ).show( '#ss-wall-out, #ss-wall-n', wall + 0.9 );

	// MSAA: the samples hold coverage, the shader runs once, and its colour goes to the covered samples

	const name = d.cue( 'Multisample anti-aliasing' );

	tl.to( '#ss-name, #ss-key, #ss-edge, #ss-wall', { opacity: 0.5, duration: 0.4 }, name ).show( '#ms-name', name, { x: - 24 } );

	const stores = d.cue( 'several depth and coverage samples' );

	tl.show( '#ms-edge', stores ).show( '#ms-edge .smp', stores + 0.2, { stagger: 0.12, scale: 0.4 } ).show( '#ms-key-smp', stores + 0.2 );

	const once = d.cue( 'only once' );

	tl.show( '#ms-edge .shade', once, { scale: 0.4 } ).show( '#ms-key-shade, #ms-edge-n', once );
	tl.draw( '#ms-edge .link', once + 0.5, { duration: 0.4 } ).show( '#ms-edge .link', once + 0.5, { duration: 0.1 } ).show( '#ms-edge .fill', once + 0.9, { duration: 0.3 } );
	tl.show( '#ms-edge-out', d.cue( 'Edges get smoothed' ) );

	const inner = d.cue( 'interiors cost' );

	tl.show( '#ms-wall', inner ).show( '#ms-wall .shade', inner + 0.3, { scale: 0.4 } );
	tl.draw( '#ms-wall .link', inner + 0.6, { duration: 0.4 } ).show( '#ms-wall .link', inner + 0.6, { duration: 0.1 } ).show( '#ms-wall .fill', inner + 1, { duration: 0.3 } );
	tl.show( '#ms-wall-out, #ms-wall-n', inner + 1.2 ).pulse( '#ms-wall-n', inner + 1.8 );

}
