import { RESTART } from '../shots.js';
import { SCROLLED, compare, traced } from './_wipe.js';

// The wipe goes there and back once while the means converge, as in time-3.
const SWEEP = 1.5;

export default ( d ) => compare( d, traced, SCROLLED, [
	{ value: '−40%', label: 'error of the average', cue: 'more than forty percent' },
], { rest: RESTART / 2 - SWEEP, sweep: SWEEP } );
