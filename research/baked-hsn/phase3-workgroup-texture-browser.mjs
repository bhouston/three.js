/* global navigator */
import { runWorkgroupTextureOptimizer } from './phase3-workgroup-texture-optimizer.mjs';
import { runWorkgroupScheduleOptimizer } from './phase3-workgroup-optimizer.mjs';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Both optimizer wrappers share one physical GPUDevice; intercepted destroy defers teardown. */
export async function runWorkgroupTextureComparison( size, seed ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new Error( 'Development case required.' );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const real = await adapter.requestDevice(); let destroys = 0, requests = 0, active = true, lost = null; const errors = [];
 const handle = new Proxy( real, { get( target, key ) { if ( key === 'destroy' ) return () => { destroys ++; }; const value = Reflect.get( target, key, target ); return typeof value === 'function' ? value.bind( target ) : value; } } );
 const acquire = async () => { requests ++; return { device: handle, adapter: info }; }, verifyDevice = async device => { if ( device !== handle ) throw new Error( 'Unexpected device.' ); };
 const uncaptured = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 let textured, workgroup;
 try {
  real.addEventListener( 'uncapturederror', uncaptured ); real.lost.then( value => { if ( active ) lost = new Error( `GPU lost: ${value?.message || value?.reason}` ); }, error => { if ( active ) lost = error; } );
  const options = { acquire, verifyDevice, size, seed, epsilon: Math.fround( 2e-6 ), passes: 1, step: GOLDEN_STEP };
  textured = await runWorkgroupTextureOptimizer( options ); workgroup = await runWorkgroupScheduleOptimizer( options );
  await real.queue.onSubmittedWorkDone(); await Promise.resolve(); if ( lost ) throw lost; if ( errors.length ) throw new AggregateError( errors );
  if ( requests !== 2 || destroys !== 2 ) throw new Error( 'Optimizer device lifecycle mismatch.' );
 } finally { try { await real.queue.onSubmittedWorkDone(); } finally { real.removeEventListener( 'uncapturederror', uncaptured ); active = false; real.destroy(); } }
 return { adapter: info, requests, destroys, textured: { config: textured.config, trace: textured.trace, finalPhases: Array.from( textured.finalPhases ), textureWords: textured.textureWords }, workgroup: { config: workgroup.config, trace: workgroup.trace, finalPhases: Array.from( workgroup.finalPhases ) } };
}

export async function runWorkgroupTextureComparisonSafe( size, seed ) {
 try { return { ok: true, value: await runWorkgroupTextureComparison( size, seed ) }; }
 catch ( error ) { return { ok: false, error: serializeGpuError( error ) }; }
}
