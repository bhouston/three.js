import { C, tag } from '../shared/draw.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 's-direct', label: 'Without bounced light' },
		{ shot: 's-one', label: 'One ray per pixel', fill: C.warn, at: d.cue( 'With one ray per pixel' ) },
		{ shot: 's-lit', label: 'Same number of rays, with ReSTIR and a denoiser', fill: C.good, at: d.cue( 'And this is the same room' ) },
	], { sync: false } );

	d.add( tag( 960, 800, 'Remember good rays. Share them.', { id: 'idea', anchor: 'middle', fill: C.sun } ) );
	d.tl.show( '#idea', d.cue( 'it remembers it' ) );

}
