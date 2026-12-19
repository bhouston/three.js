import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { makeSyntheticClock } from './fast-preflight-clock.mjs';

/** Add an isolated fixed-work-only API; normal study entry remains locked. */
export function makeFastCorrectnessPage( source ) {
 const page = instrumentFastSingleBudget( source );
 const marker = 'window.__ready = true;';
 if ( page.split( marker ).length !== 2 ) throw new Error( 'Unexpected preflight insertion point.' );
 return page.replace( marker, `window.runFASTCorrectness = async ( mode, steps ) => {
 if ( ! [ 2, 100, 107 ].includes( steps ) ) throw new Error( 'Invalid correctness step count.' );
 if ( used || ! [ 'initial', 'direct', 'controller' ].includes( mode ) ) throw new Error( 'Invalid correctness invocation.' );
 used = true;
 const q = new URLSearchParams( location.search );
 if ( q.get( 'size' ) !== '128' || q.get( 'depth' ) !== '32' || q.get( 'batch' ) !== '1' || ! [ '1', '2', '3', '4' ].includes( q.get( 'seed' ) ) || ! [ 'stratified', 'white', 'hsn' ].includes( q.get( 'initializer' ) ) ) throw new Error( 'Invalid development case.' );
 const gpu = navigator.gpu, original = gpu.requestAdapter.bind( gpu );
 const descriptor = Object.getOwnPropertyDescriptor( gpu, 'requestAdapter' );
 let adapterCalls = 0, deviceCalls = 0, actualDevice, info, closed = false;
 Object.defineProperty( gpu, 'requestAdapter', { configurable: true, value: async options => {
  adapterCalls ++;
  const adapter = await original( options ); const a = adapter?.info;
  info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
  if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
  const requestDevice = adapter.requestDevice.bind( adapter );
  Object.defineProperty( adapter, 'requestDevice', { configurable: true, value: async ( ...args ) => { deviceCalls ++; actualDevice = await requestDevice( ...args ); return actualDevice; } } );
  return adapter;
 } } );
 const init = async acquired => { registerSingleDevice = acquired; try { generator = await initialize(); return generator; } finally { registerSingleDevice = undefined; } };
 const cleanup = async () => { await cleanupDevice(); closed = true; };
 try {
  let output, controllerState;
  if ( mode === 'controller' ) {
   const baseOpen = makeFastBudgetOpen( { initialize: init, verify: verifyDevice, cleanup } );
   const open = async register => {
    const backend = await baseOpen( register ), snapshot = backend.snapshot;
    backend.snapshot = async () => { const state = await snapshot(); controllerState = { step: state.step, suppression: state.suppression, intervalSwaps: state.intervalSwaps }; return state; };
    return backend;
   };
   const now = ( ${ makeSyntheticClock.toString() } )( steps );
   output = await runSingleBudget( { budgetMs: 10, open, now } );
  } else {
   try {
    generator = await init( () => {} );
    if ( generator.device !== actualDevice ) throw new Error( 'Direct device binding mismatch.' );
    if ( mode === 'direct' ) for ( let i = 0; i < steps; i ++ ) await generator.advance();
    await actualDevice.queue.onSubmittedWorkDone(); output = await generator.snapshot();
    await actualDevice.queue.onSubmittedWorkDone(); await verifyDevice();
   } finally { await cleanup(); }
  }
  if ( ! closed || adapterCalls !== 1 || deviceCalls !== 1 || generator.device !== actualDevice ) throw new Error( 'Device lifecycle or binding mismatch.' );
  return { output, controllerState, adapter: info, optimizerSeed: optimizerSeedForRoot( Number( q.get( 'seed' ) ) ), closed, adapterCalls, deviceCalls };
 } finally { if ( descriptor ) Object.defineProperty( gpu, 'requestAdapter', descriptor ); else delete gpu.requestAdapter; }
};
${ marker }` );
}
