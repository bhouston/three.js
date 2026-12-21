// The four layers switched on one at a time over one camera move: a cut to the next clip on the word that names its layer.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	const IN = 4; // the second of the move the segment starts at
	const layers = [
		[ 'k-direct', 'Direct light', 'Direct light' ],
		[ 'k-noprobes', 'Light map', 'The light map' ],
		[ 'k-probes', 'Light probes', 'Light probes' ],
		[ 'k-full', 'Reflection probes', 'Reflection probes' ],
	];
	const at = layers.map( ( layer, i ) => i === 0 ? 0 : d.cue( layer[ 2 ] ) );

	layers.forEach( ( [ shot, label, phrase ], i ) => {

		d.video( shot, { at: at[ i ], duration: ( at[ i + 1 ] ?? d.duration ) - at[ i ], in: + ( IN + at[ i ] ).toFixed( 3 ) } );
		d.add( tag( 96, 176 + i * 68, label, { id: `layer${ i }`, fill: C.sun } ) );

		// a layer is amber while it is the newest
		d.tl.show( `#layer${ i }`, d.cue( phrase ), { duration: 0.2 } );
		if ( i < 3 ) d.tl.to( `#layer${ i } text`, { fill: C.ink, duration: 0.2 }, at[ i + 1 ] );

	} );

}
