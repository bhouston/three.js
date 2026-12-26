import { C, tag } from './_flat.js';

const STEPS = [[ 'Merge far to near', 'Merge from' ], [ 'A map of light per probe', 'Store the result' ], [ 'Averaged over frames', 'The probes stay put' ], [ 'Second set for the next bounce', 'And a second' ]];

export default function ( d ) {

	d.video( 'sponza-sun', { rect: [ 0, 0, 1920, 1080 ] } );

	STEPS.forEach( ( [ words, cue ], i ) => {

		d.add( tag( 96, 176 + i * 72, `${ i + 1 }  ${ words }`, { id: `step${ i }`, fill: i === 3 ? C.sun : C.ink } ) );
		d.tl.show( `#step${ i }`, d.cue( cue ), { x: - 24 } );

	} );

}
