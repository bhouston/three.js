import { createGsaCheckpointAdapter } from './gsa-checkpoint-adapter.mjs';

/** Prepare one fresh controller backend; acquire must clean up if it throws before returning. */
export function gsaSingleBudgetOpen( { acquire, verifyDevice, createKernel, createShader, seed, makeAdapter = createGsaCheckpointAdapter } ) {
 if ( typeof acquire !== 'function' || typeof verifyDevice !== 'function' || typeof createKernel !== 'function' || typeof createShader !== 'function' || typeof makeAdapter !== 'function' ) throw new TypeError( 'GSA backend requires acquisition, device verification and pinned factories.' );
 if ( ! Number.isInteger( seed ) || seed < 0 || seed > 0xffffffff ) throw new RangeError( 'GSA seed must be a uint32.' );
 return async register => {
  const device = await acquire();
  // Ownership is registered before any adapter setup or verification may fail.
  if ( ! device || ! device.queue || typeof device.queue.onSubmittedWorkDone !== 'function' || typeof device.destroy !== 'function' ) {
   device?.destroy?.();
   throw new TypeError( 'Acquisition must return an owned GPU device.' );
  }
  let adapter = null, closed = false, failure = null;
  const check = () => { if ( failure ) throw failure; if ( closed ) throw new Error( 'GSA backend is closed.' ); };
  const uncaptured = event => { failure ||= new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown error'}` ); };
  const backend = {
   queue: device.queue,
   async advance() { check(); await adapter.advance(); check(); },
   async snapshot() { check(); const result = await adapter.snapshot(); check(); return { step: result.iteration, values: result.values }; },
   async close() {
    if ( closed ) return;
    const errors = []; if ( failure ) errors.push( failure );
    try { if ( adapter ) await adapter.destroy(); } catch ( e ) { errors.push( e ); }
    if ( failure && ! errors.includes( failure ) ) errors.push( failure );
    try { device.removeEventListener?.( 'uncapturederror', uncaptured ); } catch ( e ) { errors.push( e ); }
    closed = true;
    try { device.destroy(); } catch ( e ) { errors.push( e ); }
    if ( errors.length === 1 ) throw errors[ 0 ];
    if ( errors.length ) throw new AggregateError( errors, 'GSA cleanup failed.' );
   }
  };
  try { register( backend ); } catch ( error ) { await backend.close(); throw error; }
  if ( typeof device.addEventListener !== 'function' || typeof device.removeEventListener !== 'function' || ! device.lost || typeof device.lost.then !== 'function' ) throw new TypeError( 'Device error and loss monitoring required.' );
  device.addEventListener( 'uncapturederror', uncaptured );
  device.lost.then( info => { if ( ! closed ) failure ||= new Error( `GPU device lost: ${info?.message || info?.reason || 'unknown'}` ); }, error => { if ( ! closed ) failure ||= error; } );
  await verifyDevice( device ); check();
  adapter = makeAdapter( { device, createKernel, createShader, seed, size: 128, depth: 32, maxBatch: 1 } );
  if ( ! adapter || typeof adapter.initialize !== 'function' || typeof adapter.advance !== 'function' || typeof adapter.snapshot !== 'function' || typeof adapter.destroy !== 'function' ) throw new TypeError( 'Invalid GSA adapter.' );
  await adapter.initialize(); check();
  return backend;
 };
}
