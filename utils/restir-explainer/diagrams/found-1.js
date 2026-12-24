import { C } from '../shared/draw.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 's-found-time', label: 'Reuse over time', fill: C.sun, at: 0 },
		{ shot: 's-found-both', label: 'Reuse over time and across space', fill: C.good, at: d.cue( 'Now add the neighbors' ) },
	], { note: 'Orange: holds a sample on the sunlit patch', sync: false } );

}
