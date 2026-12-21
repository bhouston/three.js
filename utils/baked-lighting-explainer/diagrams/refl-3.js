// Three rooms in turn, each wiped from no reflections to its reflection probes.

import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	const parts = [
		{ shots: [ 'k-probes', 'k-full' ], in: 2, at: 0, wipe: d.cue( 'The floor in the stainless steel' ) },
		{ shots: [ 'b-norefl', 'b-on' ], in: 3, at: d.cue( 'The mirror and the shower glass' ) },
		{ shots: [ 'l-night-norefl', 'l-night' ], in: 6, at: d.cue( 'And the TV' ) }
	];

	d.add( tag( 96, 176, 'No reflections', { id: 'before', fill: C.warn } ), tag( 1824, 176, 'With reflections', { id: 'after', anchor: 'end', fill: C.good } ) );

	parts.forEach( ( part, i ) => {

		const end = parts[ i + 1 ]?.at ?? d.duration, from = part.wipe ?? part.at + 0.5, to = from + 1.3;
		const divider = i === 0 ? '#divider' : `#divider${ i + 1 }`;

		d.strips( part.shots, { at: part.at, duration: end - part.at, in: part.in, wipe: [ 1, 0 ], span: [ from, to ] } );

		d.tl.set( divider, { opacity: 0 }, 0 ).set( divider, { opacity: 1 }, from ).hide( divider, to - 0.2, { duration: 0.2 } );
		d.tl.show( '#after', from + 0.3 ).hide( '#before', to - 0.6 );

		// the next room starts without its reflections
		if ( i < parts.length - 1 ) d.tl.hide( '#after', end - 0.15, { duration: 0.15 } ).to( '#before', { opacity: 1, duration: 0.15 }, end );

	} );

}
