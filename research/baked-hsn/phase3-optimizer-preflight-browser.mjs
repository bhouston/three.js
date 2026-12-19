/* global navigator */
import { runSerialPhaseOptimizer } from './phase3-serial-optimizer.mjs';

/** A single physical device, witnessed at acquisition and destruction. */
export async function runPhaseOptimizerPreflight( config ) {
 let adapterObject, boundDevice, requestCount = 0, destroyCount = 0;
 const acquire = async () => {
  adapterObject = await navigator.gpu?.requestAdapter();
  const a = adapterObject?.info;
  const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
  if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
  requestCount ++; boundDevice = await adapterObject.requestDevice();
  const original = boundDevice.destroy.bind( boundDevice );
  try { Object.defineProperty( boundDevice, 'destroy', { configurable: true, value: () => { destroyCount ++; return original(); } } ); }
  catch ( error ) { original(); throw error; }
  return { device: boundDevice, adapter: info };
 };
 const verifyDevice = async device => { if ( ! adapterObject || ! boundDevice || device !== boundDevice || requestCount !== 1 ) throw new Error( 'Device binding mismatch.' ); };
 const result = await runSerialPhaseOptimizer( { ...config, acquire, verifyDevice } );
 if ( requestCount !== 1 || destroyCount !== 1 ) throw new Error( 'Device lifecycle mismatch.' );
 return { config: result.config, adapter: result.adapter, trace: result.trace, finalPhases: Array.from( result.finalPhases ), requestCount, destroyCount };
}
