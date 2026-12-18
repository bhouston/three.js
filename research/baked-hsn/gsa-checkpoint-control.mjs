import { captureBudgets } from './budget-checkpoints.mjs';
import { nextFastBatch } from './fast-batch-schedule.mjs';

/**
 * Generic research control, not a GSA implementation. open(register) must register
 * the owned backend immediately after acquisition, including before any later failure.
 * submit({step,count,suppression}) returns completed accepted swaps and GPU ms/null.
 */
export async function runGsaCheckpoints( { open, budgetsMs, totalValues, batchSize = 100, maxBatches = 100000, now } ) {
 if ( typeof open !== 'function' || ! Number.isSafeInteger( totalValues ) || totalValues < 1 ) throw new RangeError( 'Invalid backend or volume size.' );
 // Validate the requested batch even when initialization crosses all budgets.
 nextFastBatch( 0, batchSize );
 let backend, step = 0, suppression = 8, intervalSwaps = 0, activeError, failed = false, checkpoints;
 const register = value => {
  if ( backend || ! value || typeof value.close !== 'function' || typeof value.queue?.onSubmittedWorkDone !== 'function' ) throw new Error( 'Invalid or repeated backend registration.' );
  backend = value;
 };
 const queue = { onSubmittedWorkDone: async () => { if ( backend ) await backend.queue.onSubmittedWorkDone(); } };
 try {
  checkpoints = await captureBudgets( { budgetsMs, maxBatches, queue, ...( now ? { now } : {} ),
   initialize: async () => {
    const opened = await open( register );
    if ( ! backend || opened !== backend || typeof backend.submit !== 'function' || typeof backend.snapshot !== 'function' ) throw new Error( 'Backend not registered or incomplete.' );
   },
   isGpuTimingAvailable: () => backend.gpuTimingAvailable === true,
   advance: async () => {
    const count = nextFastBatch( step, batchSize );
    const result = await backend.submit( { step, count, suppression } );
    if ( ! Number.isSafeInteger( result?.swaps ) || result.swaps < 0 ) throw new Error( 'Invalid completed swap count.' );
    intervalSwaps += result.swaps;
    if ( ! Number.isSafeInteger( intervalSwaps ) ) throw new Error( 'Swap count overflow.' );
    step += count;
    if ( step % 100 === 0 ) {
     if ( suppression > 1 && 8 * ( intervalSwaps / 100 ) * suppression < totalValues ) suppression /= 2;
     intervalSwaps = 0;
    }
    return result.gpuMs;
   },
   snapshot: async () => ( { values: await backend.snapshot(), step, suppression, intervalSwaps } )
  } );
 } catch ( error ) {
  activeError = error;
  failed = true;
 }
 {
  if ( backend ) {
   // Cleanup failures fail successful runs; on a primary failure preserve that error.
   let cleanupError, cleanupFailed = false;
   try { await backend.queue.onSubmittedWorkDone(); } catch ( error ) { cleanupError = error; cleanupFailed = true; }
   try { await backend.close(); } catch ( error ) { if ( ! cleanupFailed ) cleanupError = error; cleanupFailed = true; }
   if ( cleanupFailed && ! failed ) { activeError = cleanupError; failed = true; }
  }
 }
 if ( failed ) throw activeError;
 return checkpoints;
}
