import { createHash } from 'node:crypto';

export const FAST_SOURCE_SHA256 = '4f29e9ff7f4284504aa2110a9beb3e42f1398ef4fca065401b9a38f791508a09';
const replaceOne = ( source, before, after ) => {
 if ( source.split( before ).length !== 2 ) throw new Error( 'FAST instrumentation point changed.' );
 return source.replace( before, after );
};

/** Return an in-memory instrumented page only from the independently pinned LF-normalized source. */
export function instrumentFastSingleBudget( source ) {
 source = source.replace( /\r\n/g, '\n' );
 if ( createHash( 'sha256' ).update( source ).digest( 'hex' ) !== FAST_SOURCE_SHA256 ) throw new Error( 'Unreviewed FAST source.' );
 source = replaceOne( source, "import { captureBudgets } from './budget-checkpoints.mjs';", `import { captureBudgets } from './budget-checkpoints.mjs';
import { runSingleBudget } from './single-budget-control.mjs';
import { makeFastBudgetOpen } from './fast-single-budget-bridge.mjs';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
let registerSingleDevice;` );
 source = replaceOne( source, 'const adapter = await navigator.gpu.requestAdapter();', 'seed = optimizerSeedForRoot( rootSeed );\nconst adapter = await navigator.gpu.requestAdapter();' );
 source = replaceOne( source, "device.pushErrorScope( 'validation' ); scopeOpen = true;", "device.pushErrorScope( 'validation' ); scopeOpen = true;\nif ( registerSingleDevice ) registerSingleDevice( device );" );
 source = replaceOne( source, 'window.__ready = true;', `window.runFASTSingleBudget = async budgetMs => {
 // This page is intentionally locked pending the reviewed Phase 2 freeze.
 const approved = false;
 if ( ! approved ) throw new Error( 'Phase 2 protocol is not frozen; single-budget execution disabled.' );
 if ( used ) throw new Error( 'Create a new page per run.' );
 const q = new URLSearchParams( location.search );
 const permitted = [ 'size', 'depth', 'seed', 'initializer', 'batch' ];
 for ( const key of q.keys() ) if ( ! permitted.includes( key ) || q.getAll( key ).length !== 1 ) throw new Error( 'Unexpected or duplicate FAST parameter.' );
 if ( q.get( 'size' ) !== '128' || q.get( 'depth' ) !== '32' || q.get( 'batch' ) !== '1' || ! [ '1', '2', '3', '4' ].includes( q.get( 'seed' ) ) || ! [ 'stratified', 'white', 'hsn' ].includes( q.get( 'initializer' ) ) ) throw new Error( 'Invalid development FAST configuration.' );
 used = true;
 const open = makeFastBudgetOpen( {
  initialize: async acquired => {
   registerSingleDevice = acquired;
   try { generator = await initialize(); return generator; } finally { registerSingleDevice = undefined; }
  },
  verify: verifyDevice,
  cleanup: cleanupDevice
 } );
 const result = await runSingleBudget( { budgetMs, open } );
 return { ...result, optimizerSeed: optimizerSeedForRoot( Number( q.get( 'seed' ) ) ), adapter: generator.adapter };
};
window.__ready = true;` );
 return source;
}
