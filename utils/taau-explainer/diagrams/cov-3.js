import { C } from '../shared/draw.js';
import { compare, tokyo } from './_wipe.js';

export default ( d ) => compare( d, tokyo( 'dev', 'pr35986' ), [ 'three.js dev', 'PR #35986' ], [
	{ value: '+1.7 dB', label: 'PSNR, up to', cue: 'one point seven' },
	{ value: '53 → 62%', label: 'sharpness of the reference', cue: 'sharpness rises' },
	{ value: '+0.01 ms', label: 'per frame', cue: 'a hundredth', fill: C.sun },
] );
