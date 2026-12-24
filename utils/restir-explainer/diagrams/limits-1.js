// The limits, each over footage that shows it.

import { C, tag } from '../shared/draw.js';

const PARTS = [
	[ 0, 's-pan', 'New pixels have no history', { in: 0.5 } ],
	[ 'When the light changes', 's-cap', 'Reuse lags behind the light', { in: 1 } ],
	[ 'Pixels that share', 's-both', 'Shared samples: correlated noise', {} ],
	[ 'And on shiny', 'tunnel', 'Shiny surfaces share less', {} ],
];

export default function ( d ) {

	const starts = PARTS.map( ( [ cue ] ) => cue === 0 ? 0 : d.cue( cue ) );

	PARTS.forEach( ( [ , shot, label, options ], i ) => {

		const at = starts[ i ], end = starts[ i + 1 ] ?? d.duration;

		d.video( shot, { at, duration: end - at, ...options } );
		d.add( tag( 96, 176, label, { id: `t${ i }`, fill: C.warn } ) );
		d.tl.show( `#t${ i }`, at + 0.1 );
		if ( i + 1 < PARTS.length ) d.tl.hide( `#t${ i }`, end - 0.1, { duration: 0.1 } );

	} );

}
