import { C } from '../shared/draw.js';
import { RAW } from './_clips.js';

export default function ( d ) {

	d.wipes( [
		{ shot: 's-one', label: 'One ray per pixel', fill: C.warn },
		{ shot: 's-mean', label: 'The average of more and more frames', fill: C.good, at: d.cue( 'and then with the average' ) },
		{ shot: 's-one', label: 'What we get in real time', fill: C.warn, at: d.cue( 'We get one' ) },
	], { note: RAW, sync: false } );

}
