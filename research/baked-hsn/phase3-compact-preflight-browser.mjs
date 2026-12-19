/* global navigator */
import { runFullScheduleOptimizer } from './phase3-full-schedule-optimizer.mjs';
import { runCompactScheduleOptimizer } from './phase3-compact-optimizer.mjs';
import { runColorScheduleOptimizer } from './phase3-color-optimizer.mjs';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Both optimizer wrappers share one physical GPUDevice; intercepted destroy defers teardown. */
export async function runCompactComparison( size, seed ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new Error( 'Development case required.' );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const real = await adapter.requestDevice(); let destroys = 0, requests = 0, active = true, lost = null; const errors = [];
 const handle = new Proxy( real, { get( target, key ) { if ( key === 'destroy' ) return () => { destroys ++; }; const value = Reflect.get( target, key, target ); return typeof value === 'function' ? value.bind( target ) : value; } } );
 const acquire = async () => { requests ++; return { device: handle, adapter: info }; }, verifyDevice = async device => { if ( device !== handle ) throw new Error( 'Unexpected device.' ); };
 const uncaptured = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 let serial, color, compact;
 try {
  real.addEventListener( 'uncapturederror', uncaptured ); real.lost.then( value => { if ( active ) lost = new Error( `GPU lost: ${value?.message || value?.reason}` ); }, error => { if ( active ) lost = error; } );
  const options = { acquire, verifyDevice, size, seed, epsilon: Math.fround( 2e-6 ), passes: 1, step: GOLDEN_STEP };
  serial = await runFullScheduleOptimizer( options ); color = await runColorScheduleOptimizer( options ); compact = await runCompactScheduleOptimizer( options );
  await real.queue.onSubmittedWorkDone(); await Promise.resolve(); if ( lost ) throw lost; if ( errors.length ) throw new AggregateError( errors );
  if ( requests !== 3 || destroys !== 3 ) throw new Error( 'Optimizer device lifecycle mismatch.' );
 } finally { try { await real.queue.onSubmittedWorkDone(); } finally { real.removeEventListener( 'uncapturederror', uncaptured ); active = false; real.destroy(); } }
 return { adapter: info, requests, destroys, serial: { config: serial.config, trace: serial.trace, finalPhases: Array.from( serial.finalPhases ) }, color: { config: color.config, trace: color.trace, finalPhases: Array.from( color.finalPhases ) }, compact: { config: compact.config, trace: compact.trace, finalPhases: Array.from( compact.finalPhases ) } };
}

export async function runCompactComparisonSafe( size, seed ) {
 try { return { ok: true, value: await runCompactComparison( size, seed ) }; }
 catch ( error ) { return { ok: false, error: serializeGpuError( error ) }; }
}
