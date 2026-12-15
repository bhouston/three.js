import { C } from '../shared/draw.js';
import { compare, tokyo } from './_wipe.js';

export default ( d ) => compare( d, tokyo( 'dev', 'pr35987' ), [ 'three.js dev', 'PR #35987' ], [
	{ value: '+0.3 to +0.6 dB', label: 'PSNR, real scenes', cue: 'three to six tenths' },
	{ value: '+1.0 dB', label: 'PSNR on text, up to', cue: 'a full decibel' },
	{ value: '+0.04 ms', label: 'per frame', cue: 'four hundredths', fill: C.sun },
] );
