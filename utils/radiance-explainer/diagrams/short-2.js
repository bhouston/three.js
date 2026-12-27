import { C, label } from './_flat.js';

// The probes of a cascade as the example shows them: every patch of color is one probe.
const STEPS = [[ 1, 'Grids of probes', 'Radiance cascades gather', C.ink ], [ 0, 'Fine, for nearby light', 'fine for', C.sun ], [ 3, 'Coarse, for distant light', 'coarse for', C.violet ], [ 1, 'Only near visible surfaces', 'The split version', C.good ]];

export default function ( d ) {

	const starts = STEPS.map( ( step, i ) => i === 0 ? 0 : d.cue( step[ 2 ] ) );

	STEPS.forEach( ( [ cascade, words, , fill ], i ) => {

		d.video( `short-cells-${ cascade }`, { at: starts[ i ], duration: ( starts[ i + 1 ] ?? d.duration ) - starts[ i ], rect: [ 0, 0, 1920, 1080 ] } );
		d.add( label( words, `name${ i }`, { fill } ) );

		if ( i > 0 ) d.tl.show( `#name${ i }`, starts[ i ], { duration: 0.1 } );
		if ( i + 1 < STEPS.length ) d.tl.hide( `#name${ i }`, starts[ i + 1 ], { duration: 0.1 } );

	} );

}
