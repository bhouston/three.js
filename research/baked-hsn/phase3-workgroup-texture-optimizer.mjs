/* global GPUBufferUsage, GPUMapMode, GPUShaderStage */
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { planBuffers } from './phase3-full-schedule-contract.mjs';
import { packColorUniforms, encodeColorCommands } from './phase3-color-optimizer-contract.mjs';
import { compactPlan } from './phase3-compact-contract.mjs';
import { decodeTrace } from './phase3-serial-optimizer-contract.mjs';
import { encodeMaterialization } from './phase3-workgroup-materialization.mjs';
import { makeWorkgroupOptimizerShader } from './phase3-workgroup-shader.mjs';

/** GPU-resident full-schedule prototype; caller owns physical adapter verification. */
export async function runWorkgroupTextureOptimizer( { acquire, verifyDevice, size, seed, epsilon, passes, step } ) {
 const colors = compactPlan( size, seed, epsilon, passes, step ), config = colors.config;
 if ( typeof acquire !== 'function' || typeof verifyDevice !== 'function' ) throw new TypeError( 'Physical device acquisition and binding checks required.' );
 const initial = createPhaseMask( size, seed );
 let device, adapter, texture, active = true, result, mapped = [], failures = [];
 const buffers = [], scopes = [];
 const uncaptured = event => failures.push( new Error( `Uncaptured GPU error: ${ event?.error?.message || 'unknown' }` ) );
 try {
  const acquired = await acquire(); device = acquired?.device; const info = acquired?.adapter;
  if ( ! device || ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical GPU adapter required.' );
  adapter = { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter };
  await verifyDevice( device );
  const plan = planBuffers( config, device.limits );
  if ( device.limits.maxComputeInvocationsPerWorkgroup < 64 || device.limits.maxComputeWorkgroupSizeX < 64 || device.limits.maxComputeWorkgroupStorageSize < 1024 ) throw new Error( 'Workgroup limits insufficient.' );
  if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian CPU required.' );
  device.addEventListener( 'uncapturederror', uncaptured );
  device.lost.then( lost => { if ( active ) failures.push( new Error( `Device lost: ${ lost?.message || lost?.reason || 'unknown' }` ) ); }, error => { if ( active ) failures.push( error ); } );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( type ); scopes.push( type ); }
  const create = desc => { const buffer = device.createBuffer( desc ); buffers.push( buffer ); return buffer; };
  const phases = create( { size: plan.phaseBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC } );
  const phasesRead = create( { size: plan.phaseBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  device.queue.writeBuffer( phases, 0, initial.phases );
  const encoder = device.createCommandEncoder();
  const ranks = create( { size: plan.rankBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  device.queue.writeBuffer( ranks, 0, initial.ranks );
  let traceRead;
  if ( plan.moves ) {
   const module = device.createShaderModule( { code: makeWorkgroupOptimizerShader() } );
   const compilation = await module.getCompilationInfo();
   const shaderErrors = compilation.messages.filter( message => message.type === 'error' );
   if ( shaderErrors.length ) throw new Error( `Optimizer WGSL compilation failed: ${ shaderErrors.map( message => `${ message.lineNum }:${ message.linePos } ${ message.message }` ).join( '; ' ) }` );
   const layout = device.createBindGroupLayout( { entries: [
    { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } },
    { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }
   ] } );
   const pipeline = await device.createComputePipelineAsync( { layout: device.createPipelineLayout( { bindGroupLayouts: [ layout ] } ), compute: { module, entryPoint: 'main' } } );

   const packed = packColorUniforms( colors, device.limits.minUniformBufferOffsetAlignment );
   if ( ! Number.isSafeInteger( device.limits.maxComputeWorkgroupsPerDimension ) || device.limits.maxComputeWorkgroupsPerDimension < 1 || packed.bytes.byteLength > device.limits.maxBufferSize || colors.moves.byteLength > device.limits.maxBufferSize || colors.moves.byteLength > device.limits.maxStorageBufferBindingSize || colors.indices.byteLength > device.limits.maxBufferSize || colors.indices.byteLength > device.limits.maxStorageBufferBindingSize || colors.commands.some( command => command.count > device.limits.maxComputeWorkgroupsPerDimension ) ) throw new Error( 'Color buffers or dispatch exceed GPU limits.' );
   const uniforms = create( { size: packed.bytes.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
   const moves = create( { size: colors.moves.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
   const indices = create( { size: colors.indices.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
   const snapshot = create( { size: plan.phaseBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
   const trace = create( { size: plan.traceBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } );
   traceRead = create( { size: plan.traceBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
   device.queue.writeBuffer( uniforms, 0, packed.bytes ); device.queue.writeBuffer( moves, 0, colors.moves ); device.queue.writeBuffer( indices, 0, colors.indices );
   const bind = device.createBindGroup( { layout, entries: [ { binding: 0, resource: { buffer: ranks } }, { binding: 1, resource: { buffer: snapshot } }, { binding: 2, resource: { buffer: uniforms, offset: 0, size: 32 } }, { binding: 3, resource: { buffer: trace } }, { binding: 4, resource: { buffer: moves } }, { binding: 5, resource: { buffer: phases } }, { binding: 6, resource: { buffer: indices } } ] } );
   encodeColorCommands( encoder, colors, pipeline, bind, phases, snapshot, plan.phaseBytes, packed.stride );
   encoder.copyBufferToBuffer( trace, 0, traceRead, 0, plan.traceBytes );
  }
  const materialized = await encodeMaterialization( device, encoder, ranks, phases, size, create ); texture = materialized.texture;
  encoder.copyBufferToBuffer( phases, 0, phasesRead, 0, plan.phaseBytes );
  device.queue.submit( [ encoder.finish() ] );
  await phasesRead.mapAsync( GPUMapMode.READ ); mapped.push( phasesRead );
  if ( traceRead ) { await traceRead.mapAsync( GPUMapMode.READ ); mapped.push( traceRead ); }
  await materialized.readback.mapAsync( GPUMapMode.READ ); mapped.push( materialized.readback );
  const phaseBytes = phasesRead.getMappedRange().slice( 0 ), traceBytes = traceRead ? traceRead.getMappedRange().slice( 0 ) : new ArrayBuffer( 0 ), textureBytes = materialized.readback.getMappedRange().slice( 0 );
  if ( phaseBytes.byteLength !== plan.phaseBytes || traceBytes.byteLength !== plan.traceBytes || textureBytes.byteLength !== size * size * 16 ) throw new Error( 'Invalid GPU readback lengths.' );
  for ( const buffer of mapped ) buffer.unmap(); mapped = [];
  await device.queue.onSubmittedWorkDone();
  const view = new DataView( phaseBytes ), finalPhases = Uint32Array.from( { length: initial.phases.length }, ( _, i ) => view.getUint32( i * 4, true ) );
  result = { config, adapter, finalPhases, textureWords: Array.from( new Uint32Array( textureBytes ) ), trace: decodeTrace( traceBytes, plan.moves, config.epsilon ) };
 } catch ( error ) { failures.push( error ); }
 finally {
  for ( const buffer of mapped ) try { buffer.unmap(); } catch ( error ) { failures.push( error ); }
  if ( device ) {
   try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
   while ( scopes.length ) { const type = scopes.pop(); try { const error = await device.popErrorScope(); if ( error ) failures.push( new Error( `WebGPU ${ type }: ${ error.message }` ) ); } catch ( error ) { failures.push( error ); } }
   if ( texture ) try { texture.destroy(); } catch ( error ) { failures.push( error ); }
   for ( const buffer of buffers ) try { buffer.destroy(); } catch ( error ) { failures.push( error ); }
   await Promise.resolve(); active = false;
   try { device.removeEventListener( 'uncapturederror', uncaptured ); } catch ( error ) { failures.push( error ); }
   try { device.destroy(); } catch ( error ) { failures.push( error ); }
  }
 }
 if ( failures.length ) throw new AggregateError( failures, 'Workgroup texture optimizer failed.' );
 return result;
}
