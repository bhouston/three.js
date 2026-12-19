/* global GPUBufferUsage, GPUMapMode */
// Experimental scalar playback: four periods, 24-bit output, u32 frame arithmetic.
export const PLAYBACK_WGSL = /* wgsl */`
struct Params { size: u32, frame: u32, step: u32, outputSize: u32 }
@group(0) @binding(0) var source: texture_2d<u32>;
@group(0) @binding(1) var<storage, read_write> resultWords: array<u32>;
@group(0) @binding(2) var<uniform> params: Params;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (id.x >= params.outputSize || id.y >= params.outputSize) { return; }
 let p = vec2u(id.x % params.size, id.y % params.size);
 let value = textureLoad(source, vec2i(p), 0).x;
 resultWords[id.y * params.outputSize + id.x] = (value + params.frame * params.step) >> 8u;
}
`;
export async function samplePlayback( device, texture, size, frame, step ) {
 if ( ! [ 64, 128 ].includes( size ) || ! Number.isSafeInteger( frame ) || frame < 0 || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid playback case.' );
 const outputSize = size * 2, bytes = outputSize * outputSize * 4, buffers = [], failures = []; let mapped = false, result;
 try {
  const create = desc => { const buffer = device.createBuffer( desc ); buffers.push( buffer ); return buffer; };
  const module = device.createShaderModule( { code: PLAYBACK_WGSL } ), info = await module.getCompilationInfo();
  const errors = info.messages.filter( x => x.type === 'error' ); if ( errors.length ) throw new Error( `Playback WGSL failed: ${errors.map( x => x.message ).join( '; ' )}` );
  const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } );
  const output = create( { size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } );
  const readback = create( { size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  const params = create( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
  device.queue.writeBuffer( params, 0, new Uint32Array( [ size, frame >>> 0, step, outputSize ] ) );
  const bind = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: texture.createView() }, { binding: 1, resource: { buffer: output } }, { binding: 2, resource: { buffer: params } } ] } );
  const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, bind ); pass.dispatchWorkgroups( outputSize / 8, outputSize / 8 ); pass.end();
  encoder.copyBufferToBuffer( output, 0, readback, 0, bytes ); device.queue.submit( [ encoder.finish() ] );
  await readback.mapAsync( GPUMapMode.READ ); mapped = true; const copy = readback.getMappedRange().slice( 0 );
  if ( copy.byteLength !== bytes ) throw new Error( 'Playback readback size mismatch.' );
  readback.unmap(); mapped = false; await device.queue.onSubmittedWorkDone(); result = Array.from( new Uint32Array( copy ) );
 } catch ( error ) { failures.push( error ); }
 finally {
  if ( mapped ) try { buffers[ 1 ].unmap(); } catch ( error ) { failures.push( error ); }
  try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
  for ( const buffer of buffers ) try { buffer.destroy(); } catch ( error ) { failures.push( error ); }
 }
 if ( failures.length ) throw new AggregateError( failures, 'Playback readback failed.' );
 return result;
}
