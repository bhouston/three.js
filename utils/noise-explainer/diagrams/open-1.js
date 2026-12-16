import { LATTICE, compare, reflections } from './_wipe.js';

export default ( d ) => compare( d, reflections, LATTICE, [], { rest: 2.4 } );
