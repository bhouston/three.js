import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';

/** Bridge an instrumented FAST page to the single-budget controller. */
export function makeFastBudgetOpen( { initialize, verify, cleanup } ) {
 if ( [ initialize, verify, cleanup ].some( fn => typeof fn !== 'function' ) ) throw new TypeError( 'FAST lifecycle callbacks are required.' );
 let used = false;
 return async register => {
  if ( used ) throw new Error( 'A fresh FAST page is required.' );
  used = true;
  let generator, device, monitor, registered = false;
  const facade = {
   queue: { onSubmittedWorkDone: () => device.queue.onSubmittedWorkDone() },
   advance: async () => { monitor.check(); await generator.advance(); monitor.check(); },
   snapshot: async () => { monitor.check(); const result = await generator.snapshot(); monitor.check(); return result; },
   close: async () => {
    const errors = [];
    try { if ( monitor ) await monitor.finish(); } catch ( error ) { errors.push( error ); }
    try { await verify(); } catch ( error ) { errors.push( error ); }
    try { await cleanup(); } catch ( error ) { errors.push( error ); }
    if ( errors.length === 1 ) throw errors[ 0 ];
    if ( errors.length ) throw new AggregateError( errors, 'FAST verification and cleanup failed.' );
   }
  };
  try {
   generator = await initialize( acquired => {
    if ( device || ! acquired?.queue || typeof acquired.queue.onSubmittedWorkDone !== 'function' ) throw new Error( 'Invalid or repeated FAST device.' );
    device = acquired;
    register( facade );
    registered = true;
    monitor = makeFastDeviceMonitor( device );
    monitor.start();
   } );
   if ( ! registered || ! generator || generator.device !== device || typeof generator.advance !== 'function' || typeof generator.snapshot !== 'function' ) throw new Error( 'FAST generator device binding failed.' );
   return facade;
  } catch ( error ) {
   if ( ! registered ) {
    try { await cleanup(); } catch ( cleanupError ) { throw new AggregateError( [ error, cleanupError ], 'FAST initialization and cleanup failed.' ); }
   }
   throw error;
  }
 };
}
