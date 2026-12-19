/* global navigator */
import { runFullScheduleOptimizer } from './phase3-full-schedule-optimizer.mjs';

export async function runFullSchedulePreflight( config ) {
 let adapterObject, boundDevice, requestCount = 0, destroyCount = 0, limits;
 const acquire = async () => {
  adapterObject = await navigator.gpu?.requestAdapter(); const a = adapterObject?.info;
  const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
  if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
  requestCount ++; boundDevice = await adapterObject.requestDevice();
  const destroy = boundDevice.destroy.bind( boundDevice );
  try {
   const l = boundDevice.limits;
   limits = { maxBufferSize: l.maxBufferSize, maxStorageBufferBindingSize: l.maxStorageBufferBindingSize, maxUniformBufferBindingSize: l.maxUniformBufferBindingSize, maxDynamicUniformBuffersPerPipelineLayout: l.maxDynamicUniformBuffersPerPipelineLayout, minUniformBufferOffsetAlignment: l.minUniformBufferOffsetAlignment };
   Object.defineProperty( boundDevice, 'destroy', { configurable: true, value: () => { destroyCount ++; return destroy(); } } );
  } catch ( error ) { destroy(); throw error; }
  return { device: boundDevice, adapter: info };
 };
 const verifyDevice = async device => { if ( ! adapterObject || ! boundDevice || device !== boundDevice || requestCount !== 1 ) throw new Error( 'Device binding mismatch.' ); };
 const result = await runFullScheduleOptimizer( { ...config, acquire, verifyDevice } );
 if ( requestCount !== 1 || destroyCount !== 1 ) throw new Error( 'Device lifecycle mismatch.' );
 return { config: result.config, adapter: result.adapter, limits, trace: result.trace, finalPhases: Array.from( result.finalPhases ), requestCount, destroyCount };
}
