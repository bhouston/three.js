import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';
const busy = new WeakSet();
/** Own one optimizer's resources while the caller retains its physical GPUDevice. */
export async function openSharedFast( { device, adapter, initializer, root, factory } ) {
 const info = adapter?.info;
 if ( ! device || ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) || ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! [ 1, 2, 3, 4 ].includes( root ) || typeof factory !== 'function' ) throw new Error( 'Invalid shared FAST configuration.' );
 if ( busy.has( device ) ) throw new Error( 'Shared device already in use.' );
 const monitor = makeFastDeviceMonitor( device );
 busy.add( device );
 const resources = []; let closing = false, closePromise, operation;
 const track = object => { if ( ! object || typeof object.destroy !== 'function' ) throw new Error( 'Invalid owned GPU resource.' ); resources.push( object ); return object; };
 const close = () => {
  if ( closePromise ) return closePromise;
  closing = true;
  closePromise = ( async () => {
   if ( operation ) try { await operation; } catch { /* The operation reports its own failure. */ }
   const errors = [];
   try { await monitor.finish(); } catch ( error ) { errors.push( error ); }
   for ( const resource of resources.reverse() ) try { resource.destroy(); } catch ( error ) { errors.push( error ); }
   busy.delete( device );
   if ( errors.length ) throw new AggregateError( errors, 'Shared FAST cleanup failed.' );
  } )();
  return closePromise;
 };
 try {
  monitor.start();
  const generator = await factory( { device, adapter, initializer, root, track } );
  if ( ! generator || generator.device !== device || typeof generator.advance !== 'function' || typeof generator.snapshot !== 'function' ) throw new Error( 'Shared FAST device binding failed.' );
  monitor.check();
  const invoke = method => async () => {
   if ( closing ) throw new Error( 'Shared FAST session closed.' );
   if ( operation ) throw new Error( 'Shared FAST operation already running.' );
   operation = ( async () => { monitor.check(); const value = await generator[ method ](); monitor.check(); return value; } )();
   try { return await operation; } finally { operation = undefined; }
  };
  return { device, advance: invoke( 'advance' ), snapshot: invoke( 'snapshot' ), close };
 } catch ( error ) {
  try { await close(); } catch ( cleanup ) { throw new AggregateError( [ error, cleanup ], 'Shared FAST setup and cleanup failed.' ); }
  throw error;
 }
}
