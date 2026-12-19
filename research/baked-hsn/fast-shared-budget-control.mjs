/* global performance */
import { runSingleBudget } from './single-budget-control.mjs';
import { openSharedFast } from './fast-shared-adapter.mjs';
import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';
import { proposedSharedDeviceSchedule, assertSharedDeviceStudyEnabled } from './fast-shared-device-proposal.mjs';

/** One arm; called only after acquiring and checking a shared device. */
export async function runSharedArm( { device, adapter, factory, initializer, root, budgetMs, now = () => performance.now(), openSession = openSharedFast } ) {
 let last = -Infinity;
 const clock = () => { const value = now(); if ( ! Number.isFinite( value ) || value < last ) throw new Error( 'Invalid monotonic clock.' ); last = value; return value; };
 const timings = { setupMs: null, firstSnapshotMs: null, cleanupMs: null };
 const result = await runSingleBudget( { budgetMs, now: clock, open: async register => {
  const start = clock(), session = await openSession( { device, adapter, initializer, root, factory } );
  if ( session.device !== device ) { await session.close(); throw new Error( 'Shared device binding mismatch.' ); }
  let first = true;
  const backend = {
   queue: device.queue,
   advance: () => session.advance(),
   snapshot: async () => { const before = clock(), value = await session.snapshot(); if ( first ) { timings.firstSnapshotMs = clock() - before; first = false; } return value; },
   close: async () => { const before = clock(); try { await session.close(); } finally { timings.cleanupMs = clock() - before; } }
  };
  try { register( backend ); } catch ( error ) { try { await session.close(); } catch ( cleanup ) { throw new AggregateError( [ error, cleanup ], 'Registration and cleanup failed.' ); } throw error; }
  timings.setupMs = clock() - start; return backend;
 } } );
 return { ...result, timings };
}

export function validateSharedArmResult( result, budgetMs ) {
 if ( ! result || result.budgetMs !== budgetMs || result.thresholdMs !== budgetMs * 0.8 || ! Number.isFinite( result.acceptedMs ) || result.acceptedMs < 0 || typeof result.late !== 'boolean' || result.late !== ( result.acceptedMs > budgetMs ) || ! Array.isArray( result.checkpoints ) || ! result.checkpoints.length ) throw new Error( 'Invalid arm result.' );
 for ( let i = 0; i < result.checkpoints.length; i ++ ) {
  const row = result.checkpoints[ i ];
  if ( row.step !== i || ! Number.isFinite( row.completedMs ) || row.completedMs < 0 || row.completedMs > result.acceptedMs || ( i && ( row.completedMs < result.checkpoints[ i - 1 ].completedMs || result.checkpoints[ i - 1 ].completedMs >= result.thresholdMs ) ) ) throw new Error( 'Invalid checkpoint sequence.' );
 }
 const last = result.checkpoints.at( - 1 );
 if ( last.completedMs < result.thresholdMs ) throw new Error( 'Missing threshold crossing.' );
 if ( result.late ) { if ( result.result !== null ) throw new Error( 'Late arm retains a result.' ); }
 else {
  const value = result.result;
  if ( ! value || value.step !== last.step || value.completedMs !== last.completedMs || ! ( value.values instanceof Float32Array ) || value.values.length !== 128 * 128 * 32 || ( typeof SharedArrayBuffer !== 'undefined' && value.values.buffer instanceof SharedArrayBuffer ) ) throw new Error( 'Invalid accepted snapshot.' );
  for ( const sample of value.values ) if ( ! Number.isFinite( sample ) || sample < 0 || sample >= 1 ) throw new Error( 'Invalid accepted sample.' );
 }
 if ( ! result.timings || Object.values( result.timings ).length !== 3 || [ result.timings.setupMs, result.timings.firstSnapshotMs, result.timings.cleanupMs ].some( n => ! Number.isFinite( n ) || n < 0 || n > result.acceptedMs ) ) throw new Error( 'Invalid arm timing breakdown.' );
 return true;
}

/** Internal testable lifecycle. Caller must provide durable event persistence. */
export async function runBlockCore( { block, acquire, factory, emit, now = () => performance.now(), arm = runSharedArm, monitorFactory = makeFastDeviceMonitor } ) {
 const expected = proposedSharedDeviceSchedule().find( x => x.block === block?.block );
 if ( ! expected || JSON.stringify( block ) !== JSON.stringify( expected ) || typeof acquire !== 'function' || typeof factory !== 'function' || typeof emit !== 'function' || typeof arm !== 'function' || typeof monitorFactory !== 'function' ) throw new Error( 'Invalid registered block or callbacks.' );
 const outcomes = block.arms.map( ( initializer, position ) => ( { initializer, position, status: 'unattempted' } ) );
 let device, adapter, monitor, failure = null, acquiredAt, endedAt;
 try {
  const started = now(); if ( ! Number.isFinite( started ) ) throw new Error( 'Invalid block clock.' );
  ( { device, adapter } = await acquire() ); acquiredAt = now();
  const info = adapter?.info;
  if ( ! Number.isFinite( acquiredAt ) || acquiredAt < started || ! device || ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Invalid acquisition, physical adapter or block clock.' );
  monitor = monitorFactory( device ); monitor.start();
  await emit( { type: 'block-start', block, acquisitionMs: acquiredAt - started, adapter: adapter.info } );
  for ( const [ position, initializer ] of block.arms.entries() ) {
   try {
    monitor.check(); await emit( { type: 'arm-start', block: block.block, initializer, position } );
    const result = await arm( { device, adapter, factory, initializer, root: block.root, budgetMs: block.budgetMs, now } );
    monitor.check();
    validateSharedArmResult( result, block.budgetMs );
    outcomes[ position ] = { initializer, position, status: result.late ? 'late' : 'accepted', result };
    await emit( { type: 'arm-result', block: block.block, outcome: outcomes[ position ] } );
   } catch ( error ) {
    outcomes[ position ] = { initializer, position, status: 'failed', error: String( error?.stack || error ) }; failure = `Arm ${ position } failed.`;
    try { await emit( { type: 'arm-failure', block: block.block, outcome: outcomes[ position ] } ); } catch ( caught ) { failure += ` Persistence: ${ String( caught?.message || caught ) }`; }
    break;
   }
  }
 } catch ( error ) { failure = `Block setup failed: ${ String( error?.stack || error ) }`; }
 finally {
  if ( monitor ) try { await monitor.finish(); } catch ( error ) { failure = `${ failure || 'Block monitor failed.' } ${ String( error?.message || error ) }`; }
  if ( device ) try { device.destroy(); } catch ( error ) { failure = `${ failure || 'Device destruction failed.' } ${ String( error?.message || error ) }`; }
  try { endedAt = now(); if ( ! Number.isFinite( endedAt ) || ( acquiredAt !== undefined && endedAt < acquiredAt ) ) failure = `${ failure || 'Block timing failed.' } Invalid final clock.`; } catch ( error ) { failure = `${ failure || 'Block timing failed.' } ${ String( error?.message || error ) }`; }
 }
 const summary = { block, outcomes, complete: ! failure && outcomes.every( x => x.status === 'accepted' || x.status === 'late' ), failure, deviceLifetimeMs: Number.isFinite( endedAt ) && Number.isFinite( acquiredAt ) && endedAt >= acquiredAt ? endedAt - acquiredAt : null };
 try { await emit( { type: 'block-end', summary } ); } catch ( error ) { summary.complete = false; summary.failure = `${ summary.failure || 'Block result persistence failed.' } ${ String( error?.message || error ) }`; }
 return summary;
}
/** Public study entry remains disabled until a separate review and freeze. */
export async function runPreparedSharedBlock( options ) {
 assertSharedDeviceStudyEnabled();
 return runBlockCore( options );
}
