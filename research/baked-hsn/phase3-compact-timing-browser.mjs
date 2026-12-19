/* global navigator, performance */
import { measureFixedWork } from './phase3-compact-timing-contract.mjs';
import { runCompactScheduleOptimizer } from './phase3-compact-optimizer.mjs';
import { runColorScheduleOptimizer } from './phase3-color-optimizer.mjs';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';
import { GOLDEN_STEP } from './steps.js';

export async function runTimingPilot( size, seed, expectedAdapter ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new Error( 'Development case required.' );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 for ( const key of [ 'vendor', 'architecture', 'device', 'description', 'isFallbackAdapter' ] ) if ( info[ key ] !== expectedAdapter?.[ key ] ) throw new Error( 'Adapter metadata differs from correctness run.' );
 const real = await adapter.requestDevice(), errors = []; let active = true, requests = 0, destroys = 0, lost = null;
 const handle = new Proxy( real, { get( target, key ) { if ( key === 'destroy' ) return () => { destroys ++; }; const value = Reflect.get( target, key, target ); return typeof value === 'function' ? value.bind( target ) : value; } } );
 const acquire = async () => { requests ++; return { device: handle, adapter: info }; }, verifyDevice = async device => { if ( device !== handle ) throw new Error( 'Wrong device.' ); };
 const uncaptured = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 let samples;
 try {
  real.addEventListener( 'uncapturederror', uncaptured ); real.lost.then( value => { if ( active ) lost = new Error( `GPU lost: ${value?.message || value?.reason}` ); }, error => { if ( active ) lost = error; } );
  const options = { acquire, verifyDevice, size, seed, epsilon: Math.fround( 2e-6 ), passes: 1, step: GOLDEN_STEP };
  samples = await measureFixedWork( { drain: () => real.queue.onSubmittedWorkDone(), now: () => performance.now(), run: async arm => { const result = await ( arm === 'color' ? runColorScheduleOptimizer : runCompactScheduleOptimizer )( options ); if ( result.config.size !== size || result.config.seed !== seed || result.config.passes !== 1 || result.trace.length !== result.config.pairs.length ) throw new Error( 'Fixed work changed.' ); if ( lost ) throw lost; if ( errors.length ) throw new AggregateError( errors ); } } );
  if ( requests !== 6 || destroys !== 6 ) throw new Error( 'Device facade lifecycle mismatch.' );
 } finally { try { await real.queue.onSubmittedWorkDone(); } finally { real.removeEventListener( 'uncapturederror', uncaptured ); active = false; real.destroy(); } }
 return { adapter: info, samples, requests, destroys };
}
export async function runTimingPilotSafe( size, seed, adapter ) {
 try { return { ok: true, value: await runTimingPilot( size, seed, adapter ) }; } catch ( error ) { return { ok: false, error: serializeGpuError( error ) }; }
}
