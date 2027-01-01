// The sphere of metalness.js at metalness zero, then one from SWITCH seconds on. It ends where metalness.js starts, so that the short loops.

import { ball, course } from './metalness.js';

const SWITCH = 2.2;

export default ( context ) => ball( context, course( 0, [[ SWITCH - 0.45, 1 ]], 0.7 ), ( t ) => t - context.duration );
