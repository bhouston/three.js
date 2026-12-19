import { makeFastDeviceMonitor } from './fast-gpu-monitor.mjs';
const busy = new WeakSet();
/** Own one optimizer's resources while the caller retains its physical GPUDevice. */
export async function openSharedFast( { device, adapter, initializer, root, factory } ) {
 const info = adapter?.info;
 if ( ! device || ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) || ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! [ 1, 2, 3, 4 ].includes( root ) || typeof factory !== 'function' ) throw new Error( 'Invalid shared FAST configuration.' );
 if ( busy.has( device ) ) throw new Error( 'Shared device already in use.' );
 const monitor = makeFastDeviceMonitor( device );
 busy.add( device );
 const resources = []; let closed = false;
 const track = object => { if ( ! object || typeof object.destroy !== 'function' ) throw new Error( 'Invalid owned GPU resource.' ); resources.push( object ); return object; };
 const close = async () => {
  if ( closed ) return;
  closed = true; const errors = [];
  try { await monitor.finish(); } catch ( error ) { errors.push( error ); }
  for ( const resource of resources.reverse() ) try { resource.destroy(); } catch ( error ) { errors.push( error ); }
  busy.delete( device );
  if ( errors.length ) throw new AggregateError( errors, 'Shared FAST cleanup failed.' );
 };
 try {
  monitor.start();
  const generator = await factory( { device, adapter, initializer, root, track } );
  if ( ! generator || generator.device !== device || typeof generator.advance !== 'function' || typeof generator.snapshot !== 'function' ) throw new Error( 'Shared FAST device binding failed.' );
  monitor.check();
  const invoke = method => async () => { if ( closed ) throw new Error( 'Shared FAST session closed.' ); monitor.check(); const value = await generator[ method ](); monitor.check(); return value; };
  return { device, advance: invoke( 'advance' ), snapshot: invoke( 'snapshot' ), close };
 } catch ( error ) {
  try { await close(); } catch ( cleanup ) { throw new AggregateError( [ error, cleanup ], 'Shared FAST setup and cleanup failed.' ); }
  throw error;
 }
}
