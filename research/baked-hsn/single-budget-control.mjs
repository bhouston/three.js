/* global performance */
/** Prepared single-budget controller. Backends must register ownership before setup can fail. */
export async function runSingleBudget( { budgetMs, open, now = () => performance.now(), maxSteps = 100000 } ) {

 if ( ! [ 10, 30, 100, 1000 ].includes( budgetMs ) || typeof open !== 'function' || typeof now !== 'function' || ! Number.isSafeInteger( maxSteps ) || maxSteps < 1 ) throw new RangeError( 'Invalid single-budget request.' );
 let previous = now();
 if ( ! Number.isFinite( previous ) ) throw new Error( 'Invalid monotonic clock.' );
 const started = previous;
 const elapsed = () => {
  const current = now();
  if ( ! Number.isFinite( current ) || current < previous ) throw new Error( 'Invalid monotonic clock.' );
  previous = current;
  return current - started;
 };
 const threshold = budgetMs * 0.8;
 let backend, candidate = null, error, cleanupError, step = 0;
 const checkpoints = [];
 const register = value => {
  if ( backend || ! value || typeof value.close !== 'function' || typeof value.queue?.onSubmittedWorkDone !== 'function' ) throw new Error( 'Invalid or repeated backend registration.' );
  backend = value;
 };
 try {
  const opened = await open( register );
  if ( opened !== backend || ! backend || typeof backend.advance !== 'function' || typeof backend.snapshot !== 'function' ) throw new Error( 'Backend must be registered and complete.' );
  const capture = async () => {
   await backend.queue.onSubmittedWorkDone();
   const state = await backend.snapshot();
   await backend.queue.onSubmittedWorkDone();
   if ( ! state || state.step !== step || ! ( state.values instanceof Float32Array ) || state.values.length !== 128 * 128 * 32 || ( typeof SharedArrayBuffer !== 'undefined' && state.values.buffer instanceof SharedArrayBuffer ) ) throw new Error( 'Invalid snapshot shape, step or backing store.' );
   const values = state.values.slice();
   for ( const value of values ) if ( ! Number.isFinite( value ) || value < 0 || value >= 1 ) throw new Error( 'Invalid snapshot value.' );
   const completedMs = elapsed();
   checkpoints.push( { step, completedMs } );
   candidate = { step, completedMs, values };
  };
  await capture();
  while ( candidate.completedMs < threshold ) {
   if ( step >= maxSteps ) throw new Error( 'Step limit reached before stop threshold.' );
   await backend.advance();
   step ++;
   await capture();
  }
 } catch ( caught ) { error = caught; }
 if ( backend ) {
  try { await backend.queue.onSubmittedWorkDone(); } catch ( caught ) { cleanupError = caught; }
  try { await backend.close(); } catch ( caught ) { cleanupError ||= caught; }
 }
 if ( error && cleanupError ) throw new AggregateError( [ error, cleanupError ], 'Run and cleanup both failed.' );
 if ( error || cleanupError ) throw error || cleanupError;
 const acceptedMs = elapsed();
 return { budgetMs, thresholdMs: threshold, checkpoints, acceptedMs, result: acceptedMs <= budgetMs ? candidate : null, late: acceptedMs > budgetMs };

}
