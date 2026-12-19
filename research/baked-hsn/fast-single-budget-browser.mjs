/** Shared browser-side FAST snapshot transport, callable through Puppeteer. */
/* global window */
export async function captureFastSingleBudgetTransport( budgetMs ) {
 const result = await window.runFASTSingleBudget( budgetMs );
 if ( result.result ) {
  if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian snapshot platform required.' );
  const state = result.result;
  const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength );
  let encoded = '';
  for ( let i = 0; i < bytes.length; i += 24576 ) encoded += window.btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
  delete state.values; state.base64 = encoded;
 }
 return result;
}
