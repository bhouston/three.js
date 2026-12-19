/* global navigator, btoa */
import { openSharedFast } from './fast-shared-adapter.mjs';
import { createPinnedFast } from './fast-shared-generated.mjs';
import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';
export async function runSharedFixedWork( initializer, root, steps ) {
 if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian browser required.' );
 if ( ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! [ 1, 2, 3, 4 ].includes( root ) || ! [ 0, 2, 100 ].includes( steps ) ) throw new Error( 'Invalid fixed-work case.' );
 const adapter = await navigator.gpu.requestAdapter(), info = adapter?.info;
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const device = await adapter.requestDevice(), outputs = [], monitor = makeFastDeviceMonitor( device );
 let result, failure;
 try {
  monitor.start();
  for ( let repeat = 0; repeat < 2; repeat ++ ) {
   const session = await openSharedFast( { device, adapter, initializer, root, factory: createPinnedFast } );
   try {
    for ( let i = 0; i < steps; i ++ ) await session.advance();
    await device.queue.onSubmittedWorkDone(); const state = await session.snapshot(); await device.queue.onSubmittedWorkDone();
    const bytes = new Uint8Array( state.values.buffer, state.values.byteOffset, state.values.byteLength ); let base64 = '';
    for ( let i = 0; i < bytes.length; i += 24576 ) base64 += btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
    delete state.values; outputs.push( { ...state, base64 } );
   } finally { await session.close(); }
  }
  result = { adapter: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter }, outputs };
 } catch ( error ) { failure = error; }
 try { await monitor.finish(); } catch ( error ) { failure = failure ? new AggregateError( [ failure, error ], 'Preflight and device monitor failed.' ) : error; }
 try { device.destroy(); } catch ( error ) { failure = failure ? new AggregateError( [ failure, error ], 'Preflight and device destruction failed.' ) : error; }
 if ( failure ) throw failure;
 return result;
}
