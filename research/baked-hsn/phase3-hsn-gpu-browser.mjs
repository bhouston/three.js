/* global navigator, GPUBufferUsage, GPUMapMode, btoa */
import { HSN_WGSL } from './phase3-hsn-gpu-shader.mjs';

/** One fixed-work full-mask readback; no optimization or quality measurement. */
export async function runPhase3HsnGpuCase( { size, seed, frame, step, sourceMap } ) {
 const adapter = await navigator.gpu?.requestAdapter();
 const a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical GPU adapter required.' );
 const device = await adapter.requestDevice();
 const errors = [], buffers = [], scopes = [];
 let mapped = false, read, result, destroyed = false, active = true;
 const uncaptured = event => { errors.push( new Error( `Uncaptured GPU error: ${ event?.error?.message || 'unknown' }` ) ); };
 try {
  device.addEventListener( 'uncapturederror', uncaptured );
  device.lost.then( lost => { if ( active ) errors.push( new Error( `GPU device lost: ${ lost?.message || lost?.reason || 'unknown' }` ) ); }, error => { if ( active ) errors.push( error ); } );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( type ); scopes.push( type ); }
  const module = device.createShaderModule( { code: HSN_WGSL } );
  const compilation = await module.getCompilationInfo();
  const shaderErrors = compilation.messages.filter( message => message.type === 'error' );
  if ( shaderErrors.length ) throw new Error( `WGSL compilation failed: ${ shaderErrors.map( message => message.message ).join( '; ' ) }` );
  const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } );
  const create = desc => { const value = device.createBuffer( desc ); buffers.push( value ); return value; };
  const params = create( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
  const map = create( { size: sourceMap.length * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const output = create( { size: size * size * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } );
  read = create( { size: size * size * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  device.queue.writeBuffer( params, 0, new Uint32Array( [ size, seed, frame >>> 0, step ] ) );
  device.queue.writeBuffer( map, 0, new Uint32Array( sourceMap ) );
  const bind = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer: params } }, { binding: 1, resource: { buffer: map } }, { binding: 2, resource: { buffer: output } } ] } );
  const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
  pass.setPipeline( pipeline ); pass.setBindGroup( 0, bind ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end();
  encoder.copyBufferToBuffer( output, 0, read, 0, size * size * 4 ); device.queue.submit( [ encoder.finish() ] );
  await read.mapAsync( GPUMapMode.READ ); mapped = true;
  const bytes = new Uint8Array( read.getMappedRange().slice( 0 ) );
  read.unmap(); mapped = false;
  await device.queue.onSubmittedWorkDone();
  let base64 = '';
  for ( let i = 0; i < bytes.length; i += 24576 ) base64 += btoa( String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ) );
  result = { adapter: info, base64 };
 } catch ( error ) { errors.push( error ); }
 finally {
  if ( mapped ) try { read.unmap(); } catch ( error ) { errors.push( error ); }
  try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
  while ( scopes.length ) {
   const type = scopes.pop();
   try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU ${ type }: ${ error.message }` ) ); } catch ( error ) { errors.push( error ); }
  }
  for ( const buffer of buffers ) try { buffer.destroy(); } catch ( error ) { errors.push( error ); }
  await Promise.resolve();
  active = false;
  try { device.removeEventListener( 'uncapturederror', uncaptured ); } catch ( error ) { errors.push( error ); }
  try { device.destroy(); destroyed = true; } catch ( error ) { errors.push( error ); }
 }
 if ( errors.length ) throw new AggregateError( errors, 'HSN GPU preflight failed.' );
 return { ...result, destroyed };
}
