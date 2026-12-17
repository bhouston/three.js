import { RESTART } from '../shots.js';
import { HOOK, compare, traced } from './_wipe.js';

export default ( d ) => compare( d, traced, HOOK, [], { rest: RESTART / 2 - 1.5, sweep: 1.5 } );
