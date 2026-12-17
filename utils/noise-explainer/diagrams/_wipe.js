// The frame in two halves, each wiped between an incorrect and a correct noise setup, with the results of the
// comparison on plates that appear as they are said. The wipe segments of the video are all this.

import { results } from '../shared/draw.js';

// Ray traced global illumination, raw: one frame, and the running mean from the first frame.
export const traced = [
	{ title: 'One frame', before: 'rtgi-raw-before', after: 'rtgi-raw-after' },
	{ title: 'Frames averaged', before: 'rtgi-mean-before', after: 'rtgi-mean-after' },
];

export const HOOK = [ 'Poor random numbers', 'Good random numbers' ];
export const SCROLLED = [ 'One scrolled noise for everything', 'A shifted R3 point per ray' ];

// The running mean of raw ambient occlusion and of raw global illumination, from the first frame.
export const occlusion = [
	{ title: 'Ambient occlusion', before: 'gtao-before', after: 'gtao-after' },
	{ title: 'Global illumination', before: 'ssgi-before', after: 'ssgi-after' },
];

export const TABLES = [ 'Tables: repeat every 12 frames', 'A sequence that never repeats' ];

/**
 * @param {Object} d - The diagram.
 * @param {Array<Object>} halves - `traced` or `occlusion`.
 * @param {Array<string>} labels - What is left and right of the lines.
 * @param {Array<Object>} [stats] - { value, label, fill, cue }: `cue` is the phrase of the voiceover at which it appears.
 * @param {Object} [options] - Of d.split().
 */
export function compare( d, halves, labels, stats = [], options = {} ) {

	d.split( halves, { labels, ...options } );
	d.add( results( 960, 748, stats, { id: 'stat' } ) );

	stats.forEach( ( { cue }, i ) => d.tl.show( `#stat-${ i }`, d.cue( cue ), { y: 16 } ) );

}
