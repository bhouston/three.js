import { RESTART } from '../shots.js';
import { TABLES, compare, occlusion } from './_wipe.js';

// The means start again every RESTART seconds, and so does the wipe: it goes there and back once while they converge.
const SWEEP = 1.5;

export default ( d ) => compare( d, occlusion, TABLES, [
	{ value: 'less than ½', label: 'error after 64 frames', cue: 'less than half' },
], { rest: RESTART / 2 - SWEEP, sweep: SWEEP } );
