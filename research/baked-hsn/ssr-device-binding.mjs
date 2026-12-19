/* global navigator, window */
/** Instrument the prepared scene in memory; never modify its checked source file. */
export function instrumentSsrScene( source ) {
 const marker = '\tawait renderer.init();';
 if ( source.split( marker ).length !== 2 ) throw new Error( 'Expected exactly one renderer initialization marker' );
 return source.replace( marker, `${ marker }\n\twindow.__rendererAdapter = window.__adapterForDevice( renderer.backend.device );` );
}

/** Instrument the 4K page's one initialization without touching the prepared tree. */
export function instrumentNoise4kScene( source ) {
 const marker = 'await renderer.init();';
 if ( source.split( marker ).length !== 2 ) throw new Error( 'Expected exactly one 4K renderer initialization marker' );
 return source.replace( marker, `${ marker } window.__rendererAdapter = window.__adapterForDevice( renderer.backend.device );` );
}

/** Installed before scene scripts run. Bind each returned device to its creating adapter. */
export function trackRendererDevices() {
 const gpu = navigator.gpu;
 const originalRequestAdapter = gpu.requestAdapter.bind( gpu );
 const adapters = new WeakMap();
 Object.defineProperty( gpu, 'requestAdapter', { configurable: true, value: async function ( ...args ) {
  const adapter = await originalRequestAdapter( ...args );
  if ( adapter === null ) return null;
  const originalRequestDevice = adapter.requestDevice.bind( adapter );
  Object.defineProperty( adapter, 'requestDevice', { configurable: true, value: async function ( ...deviceArgs ) {
   const device = await originalRequestDevice( ...deviceArgs );
   const info = adapter.info;
   adapters.set( device, { vendor: info.vendor, architecture: info.architecture, device: info.device,
    description: info.description, isFallbackAdapter: info.isFallbackAdapter ?? null, userAgent: navigator.userAgent,
    binding: 'renderer-device-requested-from-adapter-v1' } );
   return device;
  } } );
  return adapter;
 } } );
 window.__adapterForDevice = device => {
  const result = adapters.get( device );
  if ( ! result ) throw new Error( 'Renderer device was not created by tracked adapter' );
  return result;
 };
}

/** Modes that require provenance from the actual renderer device. */
export function referenceSeed( mode ) {
 if ( typeof mode !== 'string' || ! mode.startsWith( '--reference-4096-seed' ) ) return null;
 const match = /^--reference-4096-seed=([1-4])$/.exec( mode );
 if ( ! match ) throw new Error( 'Expected --reference-4096-seed=1, 2, 3 or 4' );
 return Number( match[ 1 ] );
}

export function requiresRendererDevice( mode ) {
 return referenceSeed( mode ) !== null || [ '--candidate-hsn', '--candidate-fast', '--noise4k', '--noise4k-smoke', '--reference-4096' ].includes( mode );
}

/** Reject missing, unbound, software or unidentified adapters before GPU work. */
export function validateRendererAdapter( adapter ) {
 if ( adapter?.binding !== 'renderer-device-requested-from-adapter-v1' ) throw new Error( 'Renderer device adapter binding missing' );
 if ( adapter.isFallbackAdapter !== false || ! /nvidia|amd|intel|apple/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( JSON.stringify( adapter ) ) ) throw new Error( `Hardware adapter required: ${ JSON.stringify( adapter ) }` );
}

/** Reference jobs are fixed; selecting a seed never changes its query or clock. */
export function referenceJobsForMode( mode ) {
 const jobs = [ 1, 2, 3, 4 ].map( seed => ( { name: `white_4096_s${ seed }`, query: `noise=white&seed=${ seed }`, warmup: 128, frames: 4096 } ) );
 const seed = referenceSeed( mode );
 return seed === null ? jobs : [ jobs[ seed - 1 ] ];
}
