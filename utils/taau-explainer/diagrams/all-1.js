import { compare, tokyo } from './_wipe.js';

export default ( d ) => compare( d, tokyo( 'dev', 'all' ), [ 'three.js dev', 'All PRs' ], [
	{ value: '+2.5 dB', label: 'PSNR, mean of 26 scenarios', cue: 'two and a half' },
	{ value: '+4.6 dB', label: 'PSNR, Littlest Tokyo at rest', cue: 'four and a half' },
	{ value: '53 → 74%', label: 'sharpness of the reference', cue: 'Sharpness goes' },
	{ value: '−40%', label: 'flicker at rest', cue: 'forty percent' },
] );
