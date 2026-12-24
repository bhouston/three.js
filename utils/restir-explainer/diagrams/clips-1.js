import { C } from '../shared/draw.js';
import { RAW } from './_clips.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 's-one', label: 'One ray per pixel', fill: C.warn },
		{ shot: 's-time', label: '+ reuse over time', fill: C.sun, at: d.cue( 'The same ray, with reuse' ) },
		{ shot: 's-both', label: '+ reuse across space', fill: C.good, at: d.cue( 'And with reuse across' ) },
	], { note: RAW, sync: false } );

}
