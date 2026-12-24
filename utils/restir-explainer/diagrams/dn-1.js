import { C } from '../shared/draw.js';
import { SAME } from './_clips.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 's-lit-one', label: 'One ray per pixel, denoised', fill: C.warn },
		{ shot: 's-lit', label: 'ReSTIR, denoised', fill: C.good, at: d.cue( 'This is the same denoiser' ) },
	], { note: SAME } );

}
