/* global navigator, GPUBufferUsage, GPUMapMode */
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { PHASE_DELTA_WGSL, phaseDeltaParameters } from './phase3-phase-delta-wgsl.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Correctness-only GPU dispatch; never accepts or applies a move. */
export async function runPhaseDeltaGpuPreflight() {
 if ( ! navigator.gpu ) throw new Error( 'WebGPU unavailable.' );
 const adapter = await navigator.gpu.requestAdapter( { powerPreference: 'high-performance' } );
 const info = adapter?.info;
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const device = await adapter.requestDevice(), buffers = [], errors = [], rows = [], invalid = []; let closing = false, listening = false, loss = null, scopeCount = 0;
 const onError = event => { errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) ); };
 const buffer = ( size, usage ) => { const value = device.createBuffer( { size, usage } ); buffers.push( value ); return value; };
 try {
  device.addEventListener( 'uncapturederror', onError ); listening = true;
  device.lost.then( value => { if ( ! closing ) loss = new Error( `GPU device lost: ${value?.message || value?.reason || 'unknown'}` ); }, error => { if ( ! closing ) loss = error; } );
  for ( const filter of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( filter ); scopeCount ++; }
  const shader = device.createShaderModule( { code: PHASE_DELTA_WGSL } );
  const compilation = await shader.getCompilationInfo();
  const messages = compilation.messages.filter( message => message.type === 'error' );
  if ( messages.length ) throw new Error( messages.map( m => `WGSL ${m.lineNum}:${m.linePos} ${m.message}` ).join( '\n' ) );
  const pipeline = await device.createComputePipelineAsync( { layout: 'auto', compute: { module: shader, entryPoint: 'main' } } );
  const dispatch = async ( mask, a, b, mode ) => {
   const ranks = mode === 'short-ranks' ? mask.ranks.subarray( 0, mask.ranks.length - 1 ) : mask.ranks;
   const rankBuf = buffer( ranks.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST );
   const phaseBuf = buffer( mask.phases.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST );
   const paramsBuf = buffer( 16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST );
   const resultBuf = buffer( 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC );
   const readBuf = buffer( 16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
   device.queue.writeBuffer( rankBuf, 0, ranks ); device.queue.writeBuffer( phaseBuf, 0, mask.phases );
   let params;
   if ( mode === 'self' || mode === 'bad-tile' ) { params = new ArrayBuffer( 16 ); const v = new DataView( params ); [ mask.size, a, mode === 'self' ? a : mask.phases.length, GOLDEN_STEP ].forEach( ( n, i ) => v.setUint32( i * 4, n, true ) ); }
   else params = phaseDeltaParameters( mask.size, a, b );
   device.queue.writeBuffer( paramsBuf, 0, params );
   const group = device.createBindGroup( { layout: pipeline.getBindGroupLayout( 0 ), entries: [ rankBuf, phaseBuf, paramsBuf, resultBuf ].map( ( buf, binding ) => ( { binding, resource: { buffer: buf } } ) ) } );
   const enc = device.createCommandEncoder(), pass = enc.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, group ); pass.dispatchWorkgroups( 1 ); pass.end(); enc.copyBufferToBuffer( resultBuf, 0, readBuf, 0, 16 );
   device.queue.submit( [ enc.finish() ] ); await readBuf.mapAsync( GPUMapMode.READ );
   const view = new DataView( readBuf.getMappedRange() ), result = { delta: view.getFloat32( 0, true ), affected: view.getUint32( 4, true ), status: view.getUint32( 8, true ) };
   readBuf.unmap(); await device.queue.onSubmittedWorkDone(); if ( loss ) throw loss;
   return result;
  };
  for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2 ] ) {
   const mask = createPhaseMask( size, seed ), side = size / 8;
   for ( const [ label, a, b ] of [ [ 'disjoint', 0, side / 2 ], [ 'adjacent', 0, 1 ], [ 'wrap-edge', 0, side - 1 ], [ 'wrap-corner', 0, side * side - 1 ] ] ) rows.push( { size, seed, label, a, b, ...await dispatch( mask, a, b, 'valid' ) } );
  }
  const mask = createPhaseMask( 64, 1 );
  for ( const mode of [ 'self', 'short-ranks', 'bad-tile' ] ) invalid.push( { mode, ...await dispatch( mask, 0, 1, mode ) } );
 } catch ( error ) { errors.push( error ); }
 try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
 while ( scopeCount > 0 ) { scopeCount --; try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU scope error: ${error.message}` ) ); } catch ( error ) { errors.push( error ); } }
 await Promise.resolve(); if ( loss ) errors.push( loss );
 for ( const value of buffers ) { try { value.destroy(); } catch ( error ) { errors.push( error ); } }
 if ( listening ) { try { device.removeEventListener( 'uncapturederror', onError ); } catch ( error ) { errors.push( error ); } }
 closing = true; try { device.destroy(); } catch ( error ) { errors.push( error ); }
 if ( errors.length === 1 ) throw errors[ 0 ];
 if ( errors.length ) throw new AggregateError( errors, 'Phase delta preflight failed.' );
 return { adapter: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter }, rows, invalid };
}
