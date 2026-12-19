/** Bridge an instrumented FAST page to the single-budget controller. */
export function makeFastBudgetOpen( { initialize, verify, cleanup } ) {
 if ( [ initialize, verify, cleanup ].some( fn => typeof fn !== 'function' ) ) throw new TypeError( 'FAST lifecycle callbacks are required.' );
 let used = false;
 return async register => {
  if ( used ) throw new Error( 'A fresh FAST page is required.' );
  used = true;
  let generator, device, registered = false;
  const facade = {
   queue: { onSubmittedWorkDone: () => device.queue.onSubmittedWorkDone() },
   advance: () => generator.advance(),
   snapshot: () => generator.snapshot(),
   close: async () => {
    let first;
    try { await verify(); } catch ( error ) { first = error; }
    try { await cleanup(); } catch ( error ) { if ( first ) throw new AggregateError( [ first, error ], 'FAST verification and cleanup failed.' ); throw error; }
    if ( first ) throw first;
   }
  };
  try {
   generator = await initialize( acquired => {
    if ( device || ! acquired?.queue || typeof acquired.queue.onSubmittedWorkDone !== 'function' ) throw new Error( 'Invalid or repeated FAST device.' );
    device = acquired;
    register( facade );
    registered = true;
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
