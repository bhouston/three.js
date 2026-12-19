/* global GPUBufferUsage, GPUMapMode */
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { optimizerOptions, packMove, decodeTrace } from './phase3-serial-optimizer-contract.mjs';
import { makeSerialOptimizerShader } from './phase3-serial-optimizer-shader.mjs';

/** Correctness prototype only. The caller must acquire and independently bind a physical device. */
export async function runSerialPhaseOptimizer( { acquire, verifyDevice, size, seed, epsilon, step, moveLimit } ) {
 const config = optimizerOptions( size, seed, epsilon, step, moveLimit );
 if ( typeof acquire !== 'function' || typeof verifyDevice !== 'function' ) throw new TypeError( 'Physical device acquisition and binding checks required.' );
 const initial = createPhaseMask( size, seed );
 let device, adapter, active = true, result, mapped = [], failures = [];
 const buffers = [], scopes = [];
 const uncaptured = event => failures.push( new Error( `Uncaptured GPU error: ${ event?.error?.message || 'unknown' }` ) );
 try {
  const acquired = await acquire(); device = acquired?.device; const info = acquired?.adapter;
  if ( ! device || ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical GPU adapter required.' );
  adapter = { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter };
  await verifyDevice( device );
  const maxStorage = device.limits?.maxStorageBufferBindingSize, maxBuffer = device.limits?.maxBufferSize;
  const required = Math.max( initial.ranks.byteLength, initial.phases.byteLength, config.pairs.length * 16, 32 );
  if ( ! Number.isFinite( maxStorage ) || ! Number.isFinite( maxBuffer ) || maxStorage < required || maxBuffer < required ) throw new Error( 'Device buffer limits are insufficient or unavailable.' );
  if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian CPU required.' );
  device.addEventListener( 'uncapturederror', uncaptured );
  device.lost.then( lost => { if ( active ) failures.push( new Error( `Device lost: ${ lost?.message || lost?.reason || 'unknown' }` ) ); }, error => { if ( active ) failures.push( error ); } );
  for ( const type of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( type ); scopes.push( type ); }
  const module = device.createShaderModule( { code: makeSerialOptimizerShader() } );
  const compilation = await module.getCompilationInfo();
  if ( compilation.messages.some( message => message.type === 'error' ) ) throw new Error( 'Optimizer WGSL compilation failed.' );
  const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } );
  const create = desc => { const buffer = device.createBuffer( desc ); buffers.push( buffer ); return buffer; };
  const ranks = create( { size: initial.ranks.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST } );
  const phases = create( { size: initial.phases.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC } );
  const trace = create( { size: config.pairs.length * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC } );
  const phasesRead = create( { size: initial.phases.byteLength, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  const traceRead = create( { size: config.pairs.length * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST } );
  device.queue.writeBuffer( ranks, 0, initial.ranks ); device.queue.writeBuffer( phases, 0, initial.phases );
  const encoder = device.createCommandEncoder();
  for ( let i = 0; i < config.pairs.length; i ++ ) {
   const uniform = create( { size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST } );
   device.queue.writeBuffer( uniform, 0, packMove( config, config.pairs[ i ], i ) );
   const bind = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer: ranks } }, { binding: 1, resource: { buffer: phases } }, { binding: 2, resource: { buffer: uniform } }, { binding: 3, resource: { buffer: trace } } ] } );
   const pass = encoder.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, bind ); pass.dispatchWorkgroups( 1 ); pass.end();
  }
  encoder.copyBufferToBuffer( phases, 0, phasesRead, 0, initial.phases.byteLength );
  encoder.copyBufferToBuffer( trace, 0, traceRead, 0, config.pairs.length * 16 );
  device.queue.submit( [ encoder.finish() ] );
  await phasesRead.mapAsync( GPUMapMode.READ ); mapped.push( phasesRead );
  await traceRead.mapAsync( GPUMapMode.READ ); mapped.push( traceRead );
  const phaseBytes = phasesRead.getMappedRange().slice( 0 ), traceBytes = traceRead.getMappedRange().slice( 0 );
  if ( phaseBytes.byteLength !== initial.phases.byteLength || traceBytes.byteLength !== config.pairs.length * 16 ) throw new Error( 'Invalid GPU readback lengths.' );
  for ( const buffer of mapped ) buffer.unmap(); mapped = [];
  await device.queue.onSubmittedWorkDone();
  const view = new DataView( phaseBytes ), finalPhases = Uint32Array.from( { length: initial.phases.length }, ( _, i ) => view.getUint32( i * 4, true ) );
  result = { config, adapter, finalPhases, trace: decodeTrace( traceBytes, config.pairs.length, config.epsilon ) };
 } catch ( error ) { failures.push( error ); }
 finally {
  for ( const buffer of mapped ) try { buffer.unmap(); } catch ( error ) { failures.push( error ); }
  if ( device ) {
   try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { failures.push( error ); }
   while ( scopes.length ) { const type = scopes.pop(); try { const error = await device.popErrorScope(); if ( error ) failures.push( new Error( `WebGPU ${ type }: ${ error.message }` ) ); } catch ( error ) { failures.push( error ); } }
   for ( const buffer of buffers ) try { buffer.destroy(); } catch ( error ) { failures.push( error ); }
   await Promise.resolve(); active = false;
   try { device.removeEventListener( 'uncapturederror', uncaptured ); } catch ( error ) { failures.push( error ); }
   try { device.destroy(); } catch ( error ) { failures.push( error ); }
  }
 }
 if ( failures.length ) throw new AggregateError( failures, 'Serial phase optimizer failed.' );
 return result;
}
