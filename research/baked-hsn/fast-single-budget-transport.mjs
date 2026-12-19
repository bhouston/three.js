import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';

export const SINGLE_BUDGET_APPROVED = false;
export const PINNED_SOURCES = Object.freeze( {
 'fast-checkpoint-adapter.html': '4f29e9ff7f4284504aa2110a9beb3e42f1398ef4fca065401b9a38f791508a09',
 'budget-checkpoints.mjs': 'c733fe8cc4377c811fe989a717903a379d6c907776ecdac984149e0af99c4897',
 'fast-batch-schedule.mjs': '7b8a4ca218a2ce3a1aec9c5330cd8ed3d05c20da90cc970d9a4d32488dc51c36',
 'volume-initializers.js': '649047b0189bdc9522a726fe179f5eb9080a86c046c9b84e83a6fbedf8552508',
 'hsn.js': 'c66152c28f2f8b60eaf44bed2b25182f7529cca7992d95d95eeacb85f41530c1',
 'steps.js': '5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29',
 'single-budget-control.mjs': 'ab1d6b520fab8693a4c524396976d367959a18c5dd101670a9fde2aeca645e67',
 'fast-gpu-monitor.mjs': 'bc2372660dd7c338c04dba4046c49cef30393bbd42d23f74302fdc3f2a4e7415',
 'fast-single-budget-bridge.mjs': '980945b022d6bd285f691a425ab00dcf16e3433da43ec86373448d94e3ef12cd',
 'fast-single-budget-instrument.mjs': '2822ac353521544078d0b4e697fc003fa170cc972bf6d7b7b7633f4c96a21677',
 'fast-optimizer-seeds.mjs': '591e5e81aa0570b78f5145870621efd0cabf08adb891831468a41d75b898c851'
} );
export const hash = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' );
export function checkSource( name, text ) {
 const normalized = text.replace( /\r\n/g, '\n' );
 if ( ! Object.hasOwn( PINNED_SOURCES, name ) || hash( normalized ) !== PINNED_SOURCES[ name ] ) throw new Error( `Unreviewed source: ${ name }` );
 return normalized;
}
export function checkRequest( initializer, seed, budget ) {
 if ( ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! [ 1, 2, 3, 4 ].includes( seed ) || ! [ 10, 30, 100, 1000 ].includes( budget ) ) throw new Error( 'Invalid development request.' );
}
export function checkResult( data, budget, seed ) {
 if ( data?.optimizerSeed !== optimizerSeedForRoot( seed ) ) throw new Error( 'Optimizer seed mismatch.' );
 const adapter = data?.adapter;
 if ( ! adapter || adapter.isFallbackAdapter !== false || typeof adapter.vendor !== 'string' || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || typeof adapter.architecture !== 'string' || /swiftshader|llvmpipe|lavapipe/i.test( `${ adapter.vendor } ${ adapter.architecture }` ) ) throw new Error( 'Physical adapter metadata required.' );
 const run = data;
 if ( ! run || run.budgetMs !== budget || run.thresholdMs !== budget * 0.8 || ! Number.isFinite( run.acceptedMs ) || run.acceptedMs < 0 || ! Array.isArray( run.checkpoints ) || ! run.checkpoints.length || run.late !== ( run.acceptedMs > budget ) ) throw new Error( 'Invalid acceptance record.' );
 for ( let i = 0; i < run.checkpoints.length; i ++ ) {
  const entry = run.checkpoints[ i ];
  if ( entry.step !== i || ! Number.isFinite( entry.completedMs ) || entry.completedMs < 0 || entry.completedMs > run.acceptedMs || ( i > 0 && ( entry.completedMs < run.checkpoints[ i - 1 ].completedMs || run.checkpoints[ i - 1 ].completedMs >= run.thresholdMs ) ) ) throw new Error( 'Invalid checkpoint sequence.' );
 }
 const last = run.checkpoints.at( - 1 );
 if ( last.completedMs < run.thresholdMs ) throw new Error( 'Missing threshold crossing.' );
 if ( run.late ) { if ( run.result !== null ) throw new Error( 'Late result must be null.' ); return { bytes: null, metadata: run }; }
 if ( ! run.result || run.result.step !== last.step || run.result.completedMs !== last.completedMs || typeof run.result.base64 !== 'string' ) throw new Error( 'Invalid accepted snapshot.' );
 const bytes = Buffer.from( run.result.base64, 'base64' );
 if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== run.result.base64 ) throw new Error( 'Invalid volume encoding.' );
 for ( let i = 0; i < bytes.length; i += 4 ) { const n = bytes.readFloatLE( i ); if ( ! Number.isFinite( n ) || n < 0 || n >= 1 ) throw new Error( 'Invalid snapshot value.' ); }
 const metadata = { ...run, result: { ...run.result } }; delete metadata.result.base64;
 return { bytes, metadata, sha256: hash( bytes ) };
}
