/* global navigator */
import { runWorkgroupScheduleOptimizer } from './phase3-workgroup-optimizer.mjs';
import { bakeExperimentalScalarHSN } from './phase3-experimental-scalar-baker.mjs';
import { sampleLiveTexture, checkDeviceAfterDispose } from './phase3-live-baker-readback.mjs';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Try every teardown step, retaining both work and cleanup failures. */
export async function cleanupLiveBakerPreflight( { real, bake, scopes, uncaptured, deactivate } ) {
 const failures = [];
 if ( bake ) try { bake.dispose(); } catch ( error ) { failures.push( error ); }
 try { await real.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
 while ( scopes.length ) { scopes.pop(); try { const error = await real.popErrorScope(); if ( error ) failures.push( error ); } catch ( error ) { failures.push( error ); } }
 await Promise.resolve();
 try { deactivate(); } catch ( error ) { failures.push( error ); }
 try { real.removeEventListener( 'uncapturederror', uncaptured ); } catch ( error ) { failures.push( error ); }
 try { real.destroy(); } catch ( error ) { failures.push( error ); }
 return failures;
}

export async function runLiveBakerPreflight( size, seed ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new Error( 'Development case required.' );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const real = await adapter.requestDevice(), errors = [], scopes = []; let active = true, lost = null, destroyed = 0, acquired = 0, bake, data, failure;
 const handle = new Proxy( real, { get( target, key ) { if ( key === 'destroy' ) return () => { destroyed ++; }; const value = Reflect.get( target, key, target ); return typeof value === 'function' ? value.bind( target ) : value; } } );
 const verifyDevice = async value => { if ( value !== handle ) throw new Error( 'Unexpected device.' ); };
 const acquire = async () => { acquired ++; return { device: handle, adapter: info }; };
 const uncaptured = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 try {
  real.addEventListener( 'uncapturederror', uncaptured ); real.lost.then( value => { if ( active ) lost = new Error( `GPU lost: ${value?.message || value?.reason}` ); }, error => { if ( active ) lost = error; } );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { real.pushErrorScope( type ); scopes.push( type ); }
  const baseline = await runWorkgroupScheduleOptimizer( { acquire, verifyDevice, size, seed, epsilon: Math.fround( 2e-6 ), passes: 1, step: GOLDEN_STEP } );
  bake = await bakeExperimentalScalarHSN( { device: handle, adapter: info, verifyDevice, size, seed } );
  const first = await sampleLiveTexture( handle, bake.texture, size ), second = await sampleLiveTexture( handle, bake.texture, size );
  bake.dispose(); bake.dispose(); bake = null;
  const deviceReused = await checkDeviceAfterDispose( handle );
  await real.queue.onSubmittedWorkDone();
  while ( scopes.length ) { const type = scopes.pop(), error = await real.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU ${type}: ${error.message}` ) ); }
  await Promise.resolve(); if ( lost ) throw lost; if ( errors.length ) throw new AggregateError( errors );
  if ( acquired !== 1 || destroyed !== 1 || ! deviceReused ) throw new Error( 'Borrowed device lifecycle mismatch.' );
  data = { adapter: info, acquired, destroyed, deviceReused, baseline: { config: baseline.config, trace: baseline.trace, finalPhases: Array.from( baseline.finalPhases ) }, first, second };
 } catch ( error ) { failure = error; }
 const previouslyObserved = errors.length;
 const cleanup = await cleanupLiveBakerPreflight( { real, bake, scopes, uncaptured, deactivate: () => { active = false; } } );
 if ( lost && lost !== failure ) cleanup.push( lost );
 cleanup.push( ...errors.slice( previouslyObserved ) );
 if ( failure || cleanup.length ) throw new AggregateError( [ ...( failure ? [ failure ] : [] ), ...cleanup ], 'Live baker preflight failed.' );
 return data;
}
export async function runLiveBakerPreflightSafe( size, seed ) {
 try { return { ok: true, value: await runLiveBakerPreflight( size, seed ) }; } catch ( error ) { return { ok: false, error: serializeGpuError( error ) }; }
}
