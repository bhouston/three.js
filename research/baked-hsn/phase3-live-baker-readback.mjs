/* global GPUBufferUsage, GPUMapMode */
export const LIVE_READ_WGSL = /* wgsl */`
@group(0) @binding(0) var source: texture_2d<u32>;
@group(0) @binding(1) var<storage, read_write> resultWords: array<vec4u>;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 let dims = textureDimensions(source);
 if (id.x >= dims.x || id.y >= dims.y) { return; }
 resultWords[id.y * dims.x + id.x] = textureLoad(source, vec2i(id.xy), 0);
}
`;
/** Read via textureLoad, because the live texture deliberately has no COPY_SRC usage. */
export async function sampleLiveTexture( device, texture, size ) {
 const buffers = []; let mapped = false;
 try {
  const create = desc => { const buffer = device.createBuffer( desc ); buffers.push( buffer ); return buffer; };
  const module = device.createShaderModule( { code: LIVE_READ_WGSL } ), info = await module.getCompilationInfo();
  const errors = info.messages.filter( x => x.type === 'error' ); if ( errors.length ) throw new Error( `Texture load shader failed: ${errors.map( x => x.message ).join( '; ' )}` );
  const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } );
  const output = create( { size: size * size * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } );
  const readback = create( { size: size * size * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  const bind = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: texture.createView() }, { binding: 1, resource: { buffer: output } } ] } );
  const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, bind ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end();
  encoder.copyBufferToBuffer( output, 0, readback, 0, size * size * 16 ); device.queue.submit( [ encoder.finish() ] );
  await readback.mapAsync( GPUMapMode.READ ); mapped = true; const bytes = readback.getMappedRange().slice( 0 );
  if ( bytes.byteLength !== size * size * 16 ) throw new Error( 'Texture load readback length differs.' );
  readback.unmap(); mapped = false; await device.queue.onSubmittedWorkDone(); return Array.from( new Uint32Array( bytes ) );
 } finally {
  try { if ( mapped ) buffers.at( -1 ).unmap(); await device.queue.onSubmittedWorkDone(); } finally { for ( const buffer of buffers ) buffer.destroy(); }
 }
}
/** Demonstrate the borrowed device still executes work after texture disposal. */
export async function checkDeviceAfterDispose( device ) {
 const buffers = []; let mapped = false;
 try {
  const src = device.createBuffer( { size: 4, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST } ); buffers.push( src );
  const dst = device.createBuffer( { size: 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ } ); buffers.push( dst );
  device.queue.writeBuffer( src, 0, new Uint32Array( [ 0x12345678 ] ) );
  const encoder = device.createCommandEncoder(); encoder.copyBufferToBuffer( src, 0, dst, 0, 4 ); device.queue.submit( [ encoder.finish() ] );
  await dst.mapAsync( GPUMapMode.READ ); mapped = true; const value = new DataView( dst.getMappedRange() ).getUint32( 0, true ); dst.unmap(); mapped = false;
  await device.queue.onSubmittedWorkDone(); if ( value !== 0x12345678 ) throw new Error( 'Device reuse readback differs.' ); return true;
 } finally { try { if ( mapped ) buffers.at( -1 ).unmap(); await device.queue.onSubmittedWorkDone(); } finally { for ( const buffer of buffers ) buffer.destroy(); } }
}
