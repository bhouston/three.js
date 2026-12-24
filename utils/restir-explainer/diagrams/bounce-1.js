import { C } from '../shared/draw.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 'c-bounce', label: 'One bounce', fill: C.warn },
		{ shot: 'c-lit', label: 'All bounces', fill: C.good, at: d.cue( 'and this is with all of them' ) },
	] );

}
