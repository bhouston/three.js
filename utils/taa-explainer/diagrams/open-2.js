// TAA is wiped in over the same frames while the scene rests, and then what it is used for.
// The TAA side is TAAU: the same low resolution render, accumulated at twice the resolution.

import { C, tag, textWidth } from '../shared/draw.js';
import { ALIAS_HOLD } from '../shots.js';

export default function ( d ) {

	const { tl } = d, on = d.cue( 'Turn it on' );

	// the second of the clips at which the segment starts: the wipe falls into the rest of the scene
	const offset = Math.max( 0, ALIAS_HOLD + 0.2 - on ), clip = ( time ) => + ( offset + time ).toFixed( 3 );

	// the clips play on at their own speed through the three pieces: off, the wipe from the left, on
	d.strips( [ 'alias-taau', 'alias-off' ], { at: on - 0.5, duration: 3, in: clip( on - 0.5 ), wipe: [ 0, 1 ] } );
	d.video( 'alias-off', { duration: on - 0.5, in: clip( 0 ) } );
	d.video( 'alias-taau', { at: on + 2.5, in: clip( on + 2.5 ) } );

	tl.fromTo( '#divider', { opacity: 0 }, { opacity: 1, duration: 0.1 }, on - 0.1 );
	tl.to( '#divider', { opacity: 0, duration: 0.2 }, on + 2 );

	d.add( tag( 1824, 176, 'TAA off', { id: 'off', anchor: 'end', fill: C.warn } ), tag( 96, 176, 'TAA on', { id: 'on', fill: C.good } ) );

	tl.show( '#off', 0.3, { x: - 24 } );
	tl.hide( '#off', on + 1.35, { duration: 0.1 } );
	tl.show( '#on', on + 0.55, { duration: 0.1 } );

	// what it makes possible, as it is named
	const uses = [[ 'fewer pixels than the screen', 'fewer pixels' ], [ 'reflections · global illumination', 'screen-space reflections' ], [ 'upscalers', 'upscalers' ]];
	let x = 96;

	uses.forEach( ( [ label, phrase ], i ) => {

		d.add( tag( x, 776, label, { id: `use${ i }` } ) );
		tl.show( `#use${ i }`, d.cue( phrase ), { y: 16 } );
		x += textWidth( label, 30 ) + 56 + 20;

	} );

}
