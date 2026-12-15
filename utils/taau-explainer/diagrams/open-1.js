import { compare, tokyo } from './_wipe.js';

export default ( d ) => compare( d, tokyo( 'dev', 'all' ), [ 'three.js dev', 'Three PRs' ], [], { rest: 2.4 } );
