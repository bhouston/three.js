// The probe grid of the kitchen drawn as spheres, then a complete wipe from the probes off to the probes on.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	const cut = d.cue( 'Turn them on', - 0.6 ), from = cut + 0.5, to = from + 2.2;

	d.video( 'k-grid', { duration: cut } );
	d.strips( [ 'k-noprobes', 'k-probes' ], { at: cut, in: + cut.toFixed( 3 ), wipe: [ 1, 0 ], span: [ from, to ] } );

	d.add(
		tag( 96, 176, 'The probe grid', { id: 'grid', fill: C.sun } ),
		tag( 96, 176, 'Probes off', { id: 'before', fill: C.warn } ),
		tag( 1824, 176, 'Probes on', { id: 'after', anchor: 'end', fill: C.good } )
	);

	d.tl.set( '#divider', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, from ).hide( '#divider', to - 0.2, { duration: 0.2 } );
	d.tl.show( '#grid', 0.3 ).hide( '#grid', cut - 0.3 );
	d.tl.show( '#before', cut ).show( '#after', from + 0.3 ).hide( '#before', to - 1 );

}
