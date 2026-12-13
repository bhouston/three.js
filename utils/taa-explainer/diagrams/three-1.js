// The two nodes of three.js: TRAA on the aliasing scene with what it takes and does, then TAAU against a plain upscale.

import { C, arrow, group, tag, textWidth } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d, taau = d.cue( 'And TAAU' );

	// each comparison shows its first clip alone, is wiped across the whole frame, and ends on the second
	const first = [ d.cue( 'TRAA is a node' ), d.cue( 'It takes' ) ], second = [ taau + 0.4, taau + 3.4 ];

	d.strips( [ 'alias-off', 'alias-on' ], { duration: taau, wipe: [ 1, 0 ], span: first } );
	d.strips( [ 'tokyo-bilinear', 'tokyo-taau' ], { at: taau, in: 4, wipe: [ 1, 0 ], span: second } );

	d.add( tag( 96, 176, 'no anti-aliasing', { id: 'traa-before', fill: C.warn } ), tag( 1824, 176, 'TRAA', { id: 'traa-after', anchor: 'end', fill: C.good } ) );
	d.add( tag( 96, 176, 'Bilinear · ½ scale', { id: 'taau-before', fill: C.warn } ), tag( 1824, 176, 'TAAU · ½ scale', { id: 'taau-after', anchor: 'end', fill: C.good } ) );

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

	tl.show( '#traa-before', 0.3 ).show( '#traa-after', first[ 0 ] + 0.3 ).hide( '#traa-before', first[ 1 ] - 1 );
	tl.set( '#divider, #divider2', { opacity: 0 }, 0 ).set( '#divider', { opacity: 1 }, first[ 0 ] ).hide( '#divider', first[ 1 ] - 0.2, { duration: 0.2 } );
	tl.hide( '#traa-after, .step', taau - 0.2, { duration: 0.2 } );
	tl.show( '#taau-before', taau, { duration: 0.2 } ).show( '#taau-after', second[ 0 ] + 0.3 ).hide( '#taau-before', second[ 1 ] - 1 );
	tl.set( '#divider2', { opacity: 1 }, second[ 0 ] ).hide( '#divider2', second[ 1 ] - 0.2, { duration: 0.2 } );

}
