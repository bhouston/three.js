/** Monitor FAST single-budget device errors while leaving the original adapter path untouched. */
export function makeFastDeviceMonitor( device ) {
 if ( ! device || typeof device.pushErrorScope !== 'function' || typeof device.popErrorScope !== 'function' || typeof device.addEventListener !== 'function' || typeof device.removeEventListener !== 'function' || ! device.lost || typeof device.lost.then !== 'function' ) throw new TypeError( 'Device error and loss monitoring required.' );
 const scopes = []; let failure = null, finished = false, listening = false;
 const eventHandler = event => { failure ||= new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ); };
 const check = () => { if ( failure ) throw failure; if ( finished ) throw new Error( 'FAST device monitor closed.' ); };
 return {
  start() {
   device.addEventListener( 'uncapturederror', eventHandler ); listening = true;
   device.lost.then( info => { if ( ! finished ) failure ||= new Error( `GPU device lost: ${info?.message || info?.reason || 'unknown'}` ); }, error => { if ( ! finished ) failure ||= error; } );
   for ( const filter of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( filter ); scopes.push( filter ); }
  },
  check,
  async finish() {
   if ( finished ) return;
   const errors = [];
   try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
   while ( scopes.length ) {
    const filter = scopes.pop();
    try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU ${filter} error: ${error.message}` ) ); }
    catch ( error ) { errors.push( error ); }
   }
   await Promise.resolve();
   if ( failure ) errors.push( failure );
   if ( listening ) { try { device.removeEventListener( 'uncapturederror', eventHandler ); } catch ( error ) { errors.push( error ); } }
   finished = true;
   if ( errors.length === 1 ) throw errors[ 0 ];
   if ( errors.length ) throw new AggregateError( errors, 'FAST device monitoring failed.' );
  }
 };
}
