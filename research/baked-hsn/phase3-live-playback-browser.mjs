/* global navigator */
import { runWorkgroupScheduleOptimizer } from './phase3-workgroup-optimizer.mjs';
import { bakeExperimentalScalarHSN } from './phase3-experimental-scalar-baker.mjs';
import { checkDeviceAfterDispose } from './phase3-live-baker-readback.mjs';
import { samplePlayback } from './phase3-live-playback.mjs';
import { PLAYBACK_FRAMES } from './phase3-live-playback-checks.mjs';
import { serializeGpuError } from './phase3-gpu-error-serialization.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Best-effort cleanup; every teardown step runs even when earlier steps fail. */
export async function cleanupPlaybackDevice( real, bake, scopes, listening, uncaptured, beforeDestroy = () => {} ) {
 const failures = [];
 if ( bake ) try { bake.dispose(); } catch ( error ) { failures.push( error ); }
 try { await real.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
 while ( scopes.length ) {
  const type = scopes.pop();
  try { const error = await real.popErrorScope(); if ( error ) failures.push( new Error( `WebGPU ${type}: ${error.message}` ) ); } catch ( error ) { failures.push( error ); }
 }
 if ( listening ) try { real.removeEventListener( 'uncapturederror', uncaptured ); } catch ( error ) { failures.push( error ); }
 await Promise.resolve(); try { beforeDestroy(); } catch ( error ) { failures.push( error ); }
 try { real.destroy(); } catch ( error ) { failures.push( error ); }
 return failures;
}
export async function runLivePlayback( size, seed ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new Error( 'Development case required.' );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const real = await adapter.requestDevice(), errors = [], scopes = []; let active = true, lost = null, destroyed = 0, acquired = 0, bake, data, listening = false;
 const handle = new Proxy( real, { get( target, key ) { if ( key === 'destroy' ) return () => { destroyed ++; }; const value = Reflect.get( target, key, target ); return typeof value === 'function' ? value.bind( target ) : value; } } );
 const verifyDevice = async value => { if ( value !== handle ) throw new Error( 'Unexpected device.' ); };
 const acquire = async () => { acquired ++; return { device: handle, adapter: info }; };
 const uncaptured = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 try {
  real.addEventListener( 'uncapturederror', uncaptured ); listening = true; real.lost.then( value => { if ( active ) lost = new Error( `GPU lost: ${value?.message || value?.reason}` ); }, error => { if ( active ) lost = error; } );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { real.pushErrorScope( type ); scopes.push( type ); }
  const baseline = await runWorkgroupScheduleOptimizer( { acquire, verifyDevice, size, seed, epsilon: Math.fround( 2e-6 ), passes: 1, step: GOLDEN_STEP } );
  bake = await bakeExperimentalScalarHSN( { device: handle, adapter: info, verifyDevice, size, seed } );
  const frames = []; for ( const frame of PLAYBACK_FRAMES ) frames.push( { frame, words: await samplePlayback( handle, bake.texture, size, frame, GOLDEN_STEP ) } );
  bake.dispose(); bake.dispose(); bake = null;
  const deviceReused = await checkDeviceAfterDispose( handle );
  await real.queue.onSubmittedWorkDone();
  while ( scopes.length ) { const type = scopes.pop(), error = await real.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU ${type}: ${error.message}` ) ); }
  await Promise.resolve(); if ( lost ) throw lost; if ( errors.length ) throw new AggregateError( errors.splice( 0 ) );
  if ( acquired !== 1 || destroyed !== 1 || ! deviceReused ) throw new Error( 'Borrowed device lifecycle mismatch.' );
  data = { adapter: info, acquired, destroyed, deviceReused, baseline: { config: baseline.config, trace: baseline.trace, finalPhases: Array.from( baseline.finalPhases ) }, frames };
 } catch ( error ) { errors.push( error ); }
 finally {
  errors.push( ...await cleanupPlaybackDevice( real, bake, scopes, listening, uncaptured, () => { if ( lost && ! errors.includes( lost ) ) errors.push( lost ); active = false; } ) );
 }
 if ( errors.length ) throw new AggregateError( errors, 'Live playback preflight failed.' );
 return data;
}
export async function runLivePlaybackSafe( size, seed ) {
 try { return { ok: true, value: await runLivePlayback( size, seed ) }; } catch ( error ) { return { ok: false, error: serializeGpuError( error ) }; }
}
