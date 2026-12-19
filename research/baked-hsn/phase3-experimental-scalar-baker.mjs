/* global GPUBufferUsage, GPUShaderStage, GPUTextureUsage */
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { planBuffers } from './phase3-full-schedule-contract.mjs';
import { packColorUniforms, encodeColorCommands } from './phase3-color-optimizer-contract.mjs';
import { compactPlan } from './phase3-compact-contract.mjs';
import { makeWorkgroupOptimizerShader } from './phase3-workgroup-shader.mjs';
import { MATERIALIZE_WGSL } from './phase3-workgroup-materialization.mjs';
import { GOLDEN_STEP } from './steps.js';

// GPUDevice.lost is not cancellable. Install only one reaction per borrowed
// device and remove each completed bake's listener from the shared registry.
const lossMonitors = new WeakMap();
function watchDeviceLoss( device, listener ) {
 let monitor = lossMonitors.get( device );
 if ( ! monitor ) {
  monitor = { listeners: new Set(), error: null }; lossMonitors.set( device, monitor );
  const notify = error => { monitor.error = error instanceof Error ? error : new Error( `Device loss notification failed: ${String( error )}` ); for ( const callback of monitor.listeners ) callback( monitor.error ); monitor.listeners.clear(); };
  device.lost.then( lost => notify( new Error( `Device lost: ${lost?.message || lost?.reason || 'unknown'}` ) ), error => notify( error ) );
 }
 if ( monitor.error ) listener( monitor.error ); else monitor.listeners.add( listener );
 return () => monitor.listeners.delete( listener );
}

/** Experimental scalar one-pass bake. The device is borrowed; dispose the returned texture. */
export async function bakeExperimentalScalarHSN( { device, adapter, verifyDevice, size, seed, epsilon = 2e-6, step = GOLDEN_STEP } ) {
 const colors = compactPlan( size, seed, epsilon, 1, step ), config = colors.config;
 if ( ! device || ! adapter || adapter.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( adapter.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) || typeof verifyDevice !== 'function' ) throw new Error( 'Verified physical GPU device required.' );
 await verifyDevice( device );
 const plan = planBuffers( config, device.limits ), limits = device.limits;
 if ( [ 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupSizeX', 'maxComputeWorkgroupSizeY', 'maxComputeWorkgroupStorageSize', 'maxTextureDimension2D', 'maxComputeWorkgroupsPerDimension' ].some( key => ! Number.isSafeInteger( limits[ key ] ) ) ) throw new Error( 'Missing compute or texture limits.' );
 if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian CPU required.' );
 if ( limits.maxComputeInvocationsPerWorkgroup < 64 || limits.maxComputeWorkgroupSizeX < 64 || limits.maxComputeWorkgroupSizeY < 8 || limits.maxComputeWorkgroupStorageSize < 1024 || limits.maxTextureDimension2D < size || limits.maxComputeWorkgroupsPerDimension < Math.max( size / 8, ...colors.commands.map( x => x.count ) ) ) throw new Error( 'Device limits insufficient.' );
 const packed = packColorUniforms( colors, limits.minUniformBufferOffsetAlignment );
 if ( packed.bytes.byteLength > limits.maxBufferSize || colors.moves.byteLength > limits.maxBufferSize || colors.moves.byteLength > limits.maxStorageBufferBindingSize || colors.indices.byteLength > limits.maxBufferSize || colors.indices.byteLength > limits.maxStorageBufferBindingSize ) throw new Error( 'Color buffers exceed device limits.' );
 const initial = createPhaseMask( size, seed ), buffers = [], scopes = [], failures = []; let texture, stopWatching, success = false;
 const onError = event => failures.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) );
 try {
  device.addEventListener( 'uncapturederror', onError );
  stopWatching = watchDeviceLoss( device, error => failures.push( error ) );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( type ); scopes.push( type ); }
  const create = desc => { const buffer = device.createBuffer( desc ); buffers.push( buffer ); return buffer; };
  const ranks = create( { size: plan.rankBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const phases = create( { size: plan.phaseBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC } );
  const snapshot = create( { size: plan.phaseBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const trace = create( { size: plan.traceBytes, usage: GPUBufferUsage.STORAGE } );
  const uniforms = create( { size: packed.bytes.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
  const moves = create( { size: colors.moves.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const indices = create( { size: colors.indices.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const materialParams = create( { size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
  for ( const [ buffer, data ] of [ [ ranks, initial.ranks ], [ phases, initial.phases ], [ uniforms, packed.bytes ], [ moves, colors.moves ], [ indices, colors.indices ], [ materialParams, new Uint32Array( [ size, 0, 0, 0 ] ) ] ] ) device.queue.writeBuffer( buffer, 0, data );
  const compile = async code => {
   const module = device.createShaderModule( { code } ), info = await module.getCompilationInfo(), errors = info.messages.filter( message => message.type === 'error' );
   if ( errors.length ) throw new Error( `WGSL compilation failed: ${errors.map( x => x.message ).join( '; ' )}` );
   return module;
  };
  const optimizer = await compile( makeWorkgroupOptimizerShader() ), materializer = await compile( MATERIALIZE_WGSL );
  const layout = device.createBindGroupLayout( { entries: [
   { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
   { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } }, { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
   { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }, { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }
  ] } );
  const pipeline = await device.createComputePipelineAsync( { layout: device.createPipelineLayout( { bindGroupLayouts: [ layout ] } ), compute: { module: optimizer, entryPoint: 'main' } } );
  const materialPipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module: materializer, entryPoint: 'main' } } );
  const bind = device.createBindGroup( { layout, entries: [ { binding: 0, resource: { buffer: ranks } }, { binding: 1, resource: { buffer: snapshot } }, { binding: 2, resource: { buffer: uniforms, offset: 0, size: 32 } }, { binding: 3, resource: { buffer: trace } }, { binding: 4, resource: { buffer: moves } }, { binding: 5, resource: { buffer: phases } }, { binding: 6, resource: { buffer: indices } } ] } );
  texture = device.createTexture( { size: [ size, size, 1 ], format: 'rgba32uint', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING } );
  const materialBind = device.createBindGroup( { layout: materialPipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer: ranks } }, { binding: 1, resource: { buffer: phases } }, { binding: 2, resource: texture.createView() }, { binding: 3, resource: { buffer: materialParams } } ] } );
  const encoder = device.createCommandEncoder();
  encodeColorCommands( encoder, colors, pipeline, bind, phases, snapshot, plan.phaseBytes, packed.stride );
  const pass = encoder.beginComputePass(); pass.setPipeline( materialPipeline ); pass.setBindGroup( 0, materialBind ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end();
  device.queue.submit( [ encoder.finish() ] ); await device.queue.onSubmittedWorkDone();
  success = true;
 } catch ( error ) { failures.push( error ); }
 finally {
  try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
  while ( scopes.length ) { const type = scopes.pop(); try { const error = await device.popErrorScope(); if ( error ) failures.push( new Error( `WebGPU ${type}: ${error.message}` ) ); } catch ( error ) { failures.push( error ); } }
  for ( const buffer of buffers ) try { buffer.destroy(); } catch ( error ) { failures.push( error ); }
  await Promise.resolve(); if ( stopWatching ) stopWatching();
  try { device.removeEventListener( 'uncapturederror', onError ); } catch ( error ) { failures.push( error ); }
  if ( ( ! success || failures.length ) && texture ) try { texture.destroy(); } catch ( error ) { failures.push( error ); }
 }
 if ( failures.length ) throw new AggregateError( failures, 'Experimental scalar HSN bake failed.' );
 let disposed = false;
 return { texture, size, seed, step: config.step, dispose() { if ( ! disposed ) { disposed = true; texture.destroy(); } } };
}
