/** Install a physical-adapter, actual-device and destruction witness for the pilot. */
/* global window, navigator */
export function installPilotWitness( injectQueueFailure ) {
 const gpu = navigator.gpu;
 if ( ! gpu ) throw new Error( 'WebGPU unavailable.' );
 const requestAdapter = gpu.requestAdapter.bind( gpu );
 const trace = window.__pilotTrace = { adapters: 0, devices: 0, destroyed: 0, injected: false, info: null };
 Object.defineProperty( gpu, 'requestAdapter', { configurable: true, value: async options => {
  trace.adapters ++;
  const adapter = await requestAdapter( options ), info = adapter?.info;
  if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
  trace.info = { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter };
  const requestDevice = adapter.requestDevice.bind( adapter );
  Object.defineProperty( adapter, 'requestDevice', { configurable: true, value: async ( ...args ) => {
   trace.devices ++; const device = await requestDevice( ...args );
   const destroy = device.destroy.bind( device );
   try {
    Object.defineProperty( device, 'destroy', { configurable: true, value: () => { trace.destroyed ++; return destroy(); } } );
    if ( injectQueueFailure ) Object.defineProperty( device.queue, 'onSubmittedWorkDone', { configurable: true, value: async () => { trace.injected = true; throw new Error( 'synthetic pilot queue failure' ); } } );
    return device;
   } catch ( error ) { trace.destroyed ++; destroy(); throw error; }
  } } );
  return adapter;
 } } );
}
