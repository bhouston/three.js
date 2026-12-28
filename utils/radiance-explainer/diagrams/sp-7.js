import { C, tag } from './_flat.js';

export default function ( d ) {

	d.video( 'sponza-gi', { rect: [ 0, 0, 1920, 1080 ], in: 5 } );
	[[ 'Leaks through thin walls', 'Light can leak' ], [ 'Loses the smallest details', 'Details smaller' ], [ 'Shimmers or trails a little', 'it can shimmer' ]].forEach( ( [ words, cue ], i ) => {

		d.add( tag( 96, 176 + i * 72, words, { id: `limit${ i }`, fill: C.warn } ) );
		d.tl.show( `#limit${ i }`, d.cue( cue ), { x: - 24 } );

	} );

}
