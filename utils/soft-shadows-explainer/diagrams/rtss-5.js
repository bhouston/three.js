// One ray per pixel: noise in a single frame, and a penumbra once TRAA averages the frames.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	const on = d.cue( 'Turn it on' );

	d.video( 'noise-off', { duration: on } );
	d.video( 'noise-on', { at: on } );

	d.add( tag( 96, 176, '1 ray per pixel · TRAA off', { id: 'off', fill: C.warn } ), tag( 96, 176, '1 ray per pixel · TRAA on', { id: 'on', fill: C.good } ) );

	d.tl.show( '#off', 0.3, { x: - 24 } );
	d.tl.hide( '#off', on - 0.1, { duration: 0.1 } );
	d.tl.show( '#on', on, { duration: 0.2 } );

}
