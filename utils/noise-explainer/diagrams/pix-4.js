import { LATTICE, compare, reflections } from './_wipe.js';

export default ( d ) => compare( d, reflections, LATTICE, [
	{ value: '−80%', label: 'correlation between neighbors', cue: 'more than eighty percent' },
	{ value: '−25%', label: 'error after 16 frames', cue: 'a quarter less' },
] );
