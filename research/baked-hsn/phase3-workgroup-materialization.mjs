/* global GPUBufferUsage, GPUTextureUsage */
export const MATERIALIZE_WGSL = /* wgsl */`
struct Params { size: u32, pad0: u32, pad1: u32, pad2: u32 }
@group(0) @binding(0) var<storage, read> ranks: array<u32>;
@group(0) @binding(1) var<storage, read> phases: array<u32>;
@group(0) @binding(2) var outputTexture: texture_storage_2d<rgba32uint, write>;
@group(0) @binding(3) var<uniform> params: Params;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (id.x >= params.size || id.y >= params.size) { return; }
 let index = id.y * params.size + id.x;
 let tile = (id.y / 8u) * (params.size / 8u) + id.x / 8u;
 let value = ranks[index] + phases[tile];
 textureStore(outputTexture, vec2i(id.xy), vec4u(value, 0u, 0u, 0u));
}
`;

/** Encode ordered GPU materialization followed by texture-to-staging copy. */
export async function encodeMaterialization( device, encoder, ranks, phases, size, makeBuffer ) {
 if ( ! [ 64, 128 ].includes( size ) || size > device.limits.maxTextureDimension2D || size / 8 > device.limits.maxComputeWorkgroupsPerDimension || size * size * 16 > device.limits.maxBufferSize ) throw new Error( 'Materialization exceeds supported limits.' );
 const module = device.createShaderModule( { code: MATERIALIZE_WGSL } );
 const compilation = await module.getCompilationInfo();
 const errors = compilation.messages.filter( message => message.type === 'error' );
 if ( errors.length ) throw new Error( `Materialization WGSL compilation failed: ${ errors.map( e => `${e.lineNum}:${e.linePos} ${e.message}` ).join( '; ' ) }` );
 const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } );
 const params = makeBuffer( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
 device.queue.writeBuffer( params, 0, new Uint32Array( [ size, 0, 0, 0 ] ) );
 const readback = makeBuffer( { size: size * size * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
 const texture = device.createTexture( { size: [ size, size, 1 ], format: 'rgba32uint', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC } );
 try {
  const bind = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer: ranks } }, { binding: 1, resource: { buffer: phases } }, { binding: 2, resource: texture.createView() }, { binding: 3, resource: { buffer: params } } ] } );
  const pass = encoder.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, bind ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end();
  encoder.copyTextureToBuffer( { texture }, { buffer: readback, bytesPerRow: size * 16, rowsPerImage: size }, [ size, size, 1 ] );
  return { texture, readback };
 } catch ( error ) { texture.destroy(); throw error; }
}
