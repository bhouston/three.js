/* global navigator */
import { runBlockCore } from './fast-shared-budget-control.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
import { openSharedFast } from './fast-shared-adapter.mjs';
import { createPinnedFast } from './fast-shared-generated.mjs';
import { encodeSharedEvent } from './fast-shared-block-wire.mjs';

/** Fixed-work, synthetic-clock transport check; it is not a budget/quality run. */
export async function runFixedBlockPreflight( blockId, steps, send ) {
 const block = proposedSharedDeviceSchedule().find( x => x.block === blockId );
 if ( ! block || ! [ 0, block.root < 3 ? 100 : 2 ].includes( steps ) || typeof send !== 'function' ) throw new Error( 'Invalid fixed-work block.' );
 const acquire = async () => {
  const physical = await navigator.gpu?.requestAdapter(), info = physical?.info;
  if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
  const device = await physical.requestDevice();
  return { device, adapter: { info: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter } } };
 };
 const arm = async ( { device, adapter, initializer, root, budgetMs } ) => {
  const session = await openSharedFast( { device, adapter, initializer, root, factory: createPinnedFast } );
  let state, failure;
  try { for ( let i = 0; i < steps; i ++ ) await session.advance(); await device.queue.onSubmittedWorkDone(); state = await session.snapshot(); await device.queue.onSubmittedWorkDone(); }
  catch ( error ) { failure = error; }
  try { await session.close(); } catch ( error ) { failure = failure ? new AggregateError( [ failure, error ], 'Fixed-work and cleanup failed.' ) : error; }
  if ( failure ) throw failure;
  const completedMs = budgetMs * 0.8;
  // Synthetic timing exists only to exercise transport schema and must never be analyzed as a budget result.
  return { budgetMs, thresholdMs: completedMs, acceptedMs: budgetMs, late: false, checkpoints: [ { step: 0, completedMs } ], result: { step: 0, completedMs, values: state.values }, timings: { setupMs: 0, firstSnapshotMs: 0, cleanupMs: 0 }, fixedWorkState: { step: state.step, suppression: state.suppression, intervalSwaps: state.intervalSwaps } };
 };
 return runBlockCore( { block, acquire, factory: createPinnedFast, arm, now: () => 0, emit: async event => send( encodeSharedEvent( event ) ) } );
}
