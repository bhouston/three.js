// The two nodes of three.js: TRAA on the aliasing scene with what it takes and does, then TAAU against a plain upscale.

import { C, arrow, group, tag, textWidth } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, taau = d.cue( 'And TAAU' );

	d.strips( [ 'alias-off', 'alias-on' ], { duration: taau, wipe: [ 0.7, 0.3 ] } );
	d.strips( [ 'tokyo-bilinear', 'tokyo-taau' ], { at: taau, in: 6, wipe: [ 0.7, 0.3 ] } );

	d.add( group( 'traa', [ tag( 96, 176, 'no anti-aliasing', { fill: C.warn } ), tag( 1824, 176, 'TRAANode', { anchor: 'end', fill: C.good } ) ] ) );
	d.add( group( 'taau', [ tag( 96, 176, 'half resolution, bilinear', { fill: C.warn } ), tag( 1824, 176, 'half resolution, TAAU', { anchor: 'end', fill: C.good } ) ] ) );

	// what TRAA takes and does, left to right, as it is named
	const steps = [
		[ 'colour', 'the colour', C.sun ], [ 'depth', 'the depth', C.sun ], [ 'velocity', 'the velocity', C.sun ],
		[ 'Halton jitter', 'jitters', C.ink, true ], [ 'depth tests + variance clipping', 'rejects stale history', C.ink, true ]
	];
	let x = 96;

	steps.forEach( ( [ label, phrase, fill, after ], i ) => {

		const parts = [];

		if ( after ) {

			parts.push( arrow( x + 4, 804, x + 52, 804, { sw: 5, head: 18 } ) );
			x += 68;

		}

		parts.push( tag( x, 776, label, { fill } ) );
		d.add( group( `step${ i }`, parts, { cls: 'step' } ) );
		tl.show( `#step${ i }`, d.cue( phrase ), { x: - 16 } );
		x += textWidth( label, 30 ) + 56 + 12;

	} );

	tl.show( '#traa', 0.3 );
	tl.hide( '#traa, .step', taau - 0.2, { duration: 0.2 } );
	tl.show( '#taau, #divider2', taau, { duration: 0.2 } );
	tl.hide( '#divider', taau - 0.2, { duration: 0.2 } );

}
