/* global navigator, GPUBufferUsage, GPUTextureUsage, GPUMapMode, btoa */
import { runFullSchedulePreflight } from './phase3-full-preflight-browser.mjs';
import { CASE } from './phase3-full-preflight-checks.mjs';
import { phaseSourceMap, FRAMES } from './phase3-integrated-checks.mjs';
import { HSN_WGSL } from './phase3-hsn-gpu-shader.mjs';
import { TEXTURE_WRITE_WGSL } from './phase3-texture-io.mjs';

const READ = /* wgsl */`
struct Params { size: u32, frame: u32, step: u32, pad: u32 }
@group(0) @binding(0) var source: texture_2d<u32>;
@group(0) @binding(1) var<storage, read_write> rgba: array<vec4u>;
@group(0) @binding(2) var<storage, read_write> playback: array<u32>;
@group(0) @binding(3) var<uniform> params: Params;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id: vec3u) {
 if (id.x >= params.size || id.y >= params.size) { return; }
 let i = id.y * params.size + id.x; let v = textureLoad(source, vec2i(id.xy), 0);
 rgba[i] = v; playback[i] = (v.x + params.frame * params.step) >> 8u;
}`;
const encode = bytes => { let text = ''; for ( let i = 0; i < bytes.length; i += 24576 ) text += String.fromCharCode( ...bytes.subarray( i, i + 24576 ) ); return btoa( text ); };

/** Optimizer readback is intentionally staged on CPU before a second device is acquired. */
export async function runIntegratedPreflight() {
 const optimizer = await runFullSchedulePreflight( CASE );
 const source = phaseSourceMap( CASE.size, CASE.seed, optimizer.finalPhases );
 const adapter = await navigator.gpu?.requestAdapter(), a = adapter?.info;
 const info = a && { vendor: a.vendor, architecture: a.architecture, device: a.device, description: a.description, isFallbackAdapter: a.isFallbackAdapter };
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 for ( const key of [ 'vendor', 'architecture', 'device', 'description', 'isFallbackAdapter' ] ) if ( info[ key ] !== optimizer.adapter[ key ] ) throw new Error( 'Adapter metadata changed between stages.' );
 const device = await adapter.requestDevice(), resources = [], scopes = [], errors = [], mapped = []; let active = true;
 const onError = event => errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 const create = desc => { const value = device.createBuffer( desc ); resources.push( value ); return value; };
 let rows;
 try {
  device.addEventListener( 'uncapturederror', onError ); device.lost.then( value => { if ( active ) errors.push( new Error( `Device lost: ${value?.message || value?.reason}` ) ); }, error => { if ( active ) errors.push( error ); } );
  for ( const filter of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( filter ); scopes.push( filter ); }
  const modules = [ HSN_WGSL, TEXTURE_WRITE_WGSL, READ ].map( code => device.createShaderModule( { code } ) );
  for ( const module of modules ) if ( ( await module.getCompilationInfo() ).messages.some( item => item.type === 'error' ) ) throw new Error( 'WGSL compilation failed.' );
  const pipelines = await Promise.all( modules.map( module => device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } ) ) );
  const size = CASE.size, pixels = size * size, params = create( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } ), map = create( { size: source.length * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } ), values = create( { size: pixels * 4, usage: GPUBufferUsage.STORAGE } );
  const texture = device.createTexture( { size: [ size, size, 1 ], format: 'rgba32uint', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING } ); resources.push( texture ); const view = texture.createView();
  device.queue.writeBuffer( params, 0, new Uint32Array( [ size, CASE.seed, 0, CASE.step ] ) ); device.queue.writeBuffer( map, 0, new Uint32Array( source ) );
  const bind = ( pipeline, entries ) => device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: entries.map( ( resource, binding ) => ( { binding, resource: resource === view ? view : { buffer: resource } } ) ) } );
  const groups = [ bind( pipelines[ 0 ], [ params, map, values ] ), bind( pipelines[ 1 ], [ values, view, params ] ) ];
  const encoder = device.createCommandEncoder();
  for ( let i = 0; i < 2; i ++ ) { const pass = encoder.beginComputePass(); pass.setPipeline( pipelines[ i ] ); pass.setBindGroup( 0, groups[ i ] ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end(); }
  const reads = [];
  for ( const frame of FRAMES ) {
   const uniform = create( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } ), rgba = create( { size: pixels * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } ), playback = create( { size: pixels * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } ), rgbaRead = create( { size: pixels * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } ), playbackRead = create( { size: pixels * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
   device.queue.writeBuffer( uniform, 0, new Uint32Array( [ size, frame >>> 0, CASE.step, 0 ] ) );
   const group = bind( pipelines[ 2 ], [ view, rgba, playback, uniform ] ), pass = encoder.beginComputePass(); pass.setPipeline( pipelines[ 2 ] ); pass.setBindGroup( 0, group ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end();
   encoder.copyBufferToBuffer( rgba, 0, rgbaRead, 0, pixels * 16 ); encoder.copyBufferToBuffer( playback, 0, playbackRead, 0, pixels * 4 ); reads.push( { frame, rgbaRead, playbackRead } );
  }
  device.queue.submit( [ encoder.finish() ] ); rows = [];
  for ( const entry of reads ) { const values = []; for ( const buffer of [ entry.rgbaRead, entry.playbackRead ] ) { await buffer.mapAsync( GPUMapMode.READ ); mapped.push( buffer ); values.push( encode( new Uint8Array( buffer.getMappedRange().slice( 0 ) ) ) ); buffer.unmap(); mapped.pop(); } rows.push( { frame: entry.frame, rgbaBase64: values[ 0 ], playbackBase64: values[ 1 ] } ); }
  await device.queue.onSubmittedWorkDone();
 } catch ( error ) { errors.push( error ); }
 for ( const buffer of mapped ) try { buffer.unmap(); } catch ( error ) { errors.push( error ); }
 try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
 while ( scopes.length ) { const type = scopes.pop(); try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `${type}: ${error.message}` ) ); } catch ( error ) { errors.push( error ); } }
 for ( const resource of resources ) try { resource.destroy(); } catch ( error ) { errors.push( error ); }
 await Promise.resolve(); active = false; try { device.removeEventListener( 'uncapturederror', onError ); device.destroy(); } catch ( error ) { errors.push( error ); }
 if ( errors.length ) throw new AggregateError( errors, 'Integrated preflight failed.' );
 return { optimizer, adapter: info, rows };
}
