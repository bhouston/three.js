// The frame in two halves, a still camera and a pan, each wiped between two builds, with the results of the
// comparison on plates that appear as they are said. The wipe segments of the video are all this.

import { results } from '../shared/draw.js';

// The clips of the two halves: Littlest Tokyo at rest and under a pan, or the challenge scene in place of the first.
export const tokyo = ( before, after ) => [
	{ title: 'Still camera', before: `still-${ before }`, after: `still-${ after }` },
	{ title: 'Camera pan', before: `pan-${ before }`, after: `pan-${ after }` },
];

export const bars = ( before, after ) => [
	{ title: 'Still camera', before: `bars-${ before }`, after: `bars-${ after }` },
	{ title: 'Camera pan', before: `pan-${ before }`, after: `pan-${ after }` },
];

/**
 * @param {Object} d - The diagram.
 * @param {Array<Object>} halves - Of tokyo() or bars().
 * @param {Array<string>} labels - What is left and right of the lines.
 * @param {Array<Object>} [stats] - { value, label, fill, cue }: `cue` is the phrase of the voiceover at which it appears.
 * @param {Object} [options] - Of d.split().
 */
export function compare( d, halves, labels, stats = [], options = {} ) {

	d.split( halves, { labels, ...options } );
	d.add( results( 960, 748, stats, { id: 'stat' } ) );

	stats.forEach( ( { cue }, i ) => d.tl.show( `#stat-${ i }`, d.cue( cue ), { y: 16 } ) );

}
