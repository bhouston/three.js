/* global btoa, structuredClone */
/** Browser wire format; accepted values are serialized once, summaries omit them. */
export function encodeSharedEvent( event ) {
 if ( ! event || typeof event !== 'object' ) throw new Error( 'Invalid event.' );
 const copy = structuredClone( event );
 if ( copy.type === 'arm-result' && copy.outcome?.result?.result ) {
  const result = copy.outcome.result.result, values = result.values;
  if ( ! ( values instanceof Float32Array ) || values.length !== 128 * 128 * 32 || new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Invalid snapshot transport.' );
  const bytes = new Uint8Array( values.buffer, values.byteOffset, values.byteLength ); let base64 = '';
  for ( let i = 0; i < bytes.length; i += 24576 ) base64 += btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
  delete result.values; result.float32Base64 = base64;
 }
 if ( copy.type === 'block-end' ) for ( const outcome of copy.summary?.outcomes || [] ) if ( outcome.result?.result ) delete outcome.result.result.values;
 return copy;
}
/** Guard is intentionally retained: this cannot start a proposed quality run. */
export async function runGuardedTransport( options, send ) {
 if ( typeof send !== 'function' ) throw new TypeError( 'Transport callback required.' );
 const { runPreparedSharedBlock } = await import( './fast-shared-budget-control.mjs' );
 return runPreparedSharedBlock( { ...options, emit: async event => send( encodeSharedEvent( event ) ) } );
}
