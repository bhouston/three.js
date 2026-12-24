import { C } from '../shared/draw.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 'c-direct', label: 'Direct light only', fill: C.warn },
		{ shot: 'c-lit', label: 'With global illumination', fill: C.good, at: d.cue( 'Add the bounced light' ) },
	] );

}
