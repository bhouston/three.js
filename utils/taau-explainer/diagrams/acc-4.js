import { C } from '../shared/draw.js';
import { bars, compare } from './_wipe.js';

export default ( d ) => compare( d, bars( 'pr35989-before', 'pr35989' ), [ 'Before', 'PR #35989' ], [
	{ value: '−60 to −80%', label: 'flicker at rest', cue: 'sixty to eighty' },
	{ value: '+1 dB', label: 'PSNR, still or moving', cue: 'about a decibel' },
	{ value: '+0.28 ms', label: 'per frame', cue: 'three tenths', fill: C.sun },
] );
