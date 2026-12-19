/* global GPUBufferUsage, GPUShaderStage, GPUMapMode */
// Derived from bhouston/three-gsa 37cfff66, MIT; EA FAST-derived portions BSD-3-Clause.
// See FAST-LICENSE.txt, FAST-NOTICES.md and gsa-checkpoint-adapter.md.

export function makeGsaSequence( size, depth, seed, maxBatch = 10 ) {
 if ( ! Number.isInteger( size ) || size < 8 || size > 512 || ( size & ( size - 1 ) ) || ! Number.isInteger( depth ) || depth < 2 || depth > 128 || ( depth & ( depth - 1 ) ) ) throw new RangeError( 'Invalid GSA dimensions.' );
 if ( ! Number.isInteger( seed ) || seed < 0 || seed > 0xffffffff || ! Number.isInteger( maxBatch ) || maxBatch < 1 || maxBatch > 100 ) throw new RangeError( 'Invalid GSA seed or batch size.' );
 const N = size * size * depth;
 const rand = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0, seed / 4294967296 );
 const values = new Float32Array( N );
 for ( let pixel = 0; pixel < size * size; pixel ++ ) {
  const perm = Array.from( { length: depth }, ( _, i ) => i );
  for ( let z = depth - 1; z > 0; z -- ) { const j = Math.floor( rand() * ( z + 1 ) ); [ perm[ z ], perm[ j ] ] = [ perm[ j ], perm[ z ] ]; }
  for ( let z = 0; z < depth; z ++ ) values[ z * size * size + pixel ] = Math.min( ( perm[ z ] + rand() ) / depth, 1 - 2 ** -24 );
 }
 let iteration = 0, suppression = 8, swaps = 0, pending = null;
 return {
  values,
  next( taps ) {
   if ( pending ) throw new Error( 'Previous batch not completed.' );
   if ( ! Number.isInteger( taps ) || taps < 0 ) throw new RangeError( 'Invalid tap count.' );
   const n = Math.min( maxBatch, 100 - iteration % 100 ), params = new Uint32Array( n * 64 );
   for ( let b = 0; b < n; b ++ ) { const o = b * 64; for ( let k = 0; k < 4; k ++ ) params[ o + k ] = Math.floor( rand() * 4294967296 ) >>> 0; params[ o + 4 ] = iteration + b; params[ o + 5 ] = suppression; params[ o + 6 ] = taps; }
   pending = n;
   return { n, params };
  },
  complete( count ) {
   if ( pending === null || ! Number.isSafeInteger( count ) || count < 0 || count > 0xffffffff ) throw new Error( 'Invalid completed swap count.' );
   swaps += count; iteration += pending; pending = null;
   if ( iteration % 100 === 0 ) { if ( suppression > 1 && 8 * ( swaps / 100 ) * suppression < N ) suppression /= 2; swaps = 0; }
  },
  state() { return { iteration, suppression, swapsInPeriod: swaps, pending: pending !== null }; }
 };
}

// createKernel and createShader must come from the pinned three-gsa sources.
export function createGsaCheckpointAdapter( { device, createKernel, createShader, size = 128, depth = 32, seed = 1, maxBatch = 10 } ) {
 const N = size * size * depth; let seq;
 if ( ! device || typeof createKernel !== 'function' || typeof createShader !== 'function' ) throw new TypeError( 'Device and original GSA kernel/shader factories required.' );
 const resources = []; let initialized = false, destroyed = false, scopeOpen = false, valuesBuf, paramsBuf, swapsBuf, swapsRead, bindGroup, lossPipeline, swapPipeline, workgroupX, workgroupY, tapsCount;
 const check = () => { if ( destroyed || ! initialized ) throw new Error( 'GSA adapter is not initialized.' ); };
 const buffer = ( sizeBytes, usage ) => { const b = device.createBuffer( { size: Math.max( 16, sizeBytes ), usage } ); resources.push( b ); return b; };
 const uploaded = ( data, usage ) => { const b = buffer( data.byteLength, usage | GPUBufferUsage.COPY_DST ); device.queue.writeBuffer( b, 0, data ); return b; };
 return {
  queue: device.queue,
  async initialize() {
   if ( initialized || destroyed || scopeOpen ) throw new Error( 'GSA adapter cannot initialize twice.' );
   device.pushErrorScope( 'validation' ); scopeOpen = true;
   seq = makeGsaSequence( size, depth, seed, maxBatch );
   if ( N * 4 > device.limits.maxStorageBufferBindingSize || N * 4 > device.limits.maxBufferSize ) throw new RangeError( 'Volume exceeds GPU buffer limits.' );
   const { fs, weights, taps } = createKernel( depth ); tapsCount = taps.length / 4;
   workgroupX = size >= 32 ? 32 : 8; workgroupY = size >= 32 ? 2 : 8;
   const module = device.createShaderModule( { code: createShader( size, depth, fs, workgroupX, workgroupY ) } );
   const info = await module.getCompilationInfo(); const errors = info.messages.filter( message => message.type === 'error' );
   if ( errors.length ) throw new Error( errors.map( e => `WGSL line ${e.lineNum}: ${e.message}` ).join( '\n' ) );
   valuesBuf = uploaded( seq.values, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC );
   const deltaBuf = buffer( N * 4, GPUBufferUsage.STORAGE ), tapsBuf = uploaded( taps, GPUBufferUsage.STORAGE ), wBuf = uploaded( weights, GPUBufferUsage.STORAGE );
   paramsBuf = buffer( 100 * 256, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST );
   swapsBuf = buffer( 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST ); swapsRead = buffer( 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
   const layout = device.createBindGroupLayout( { entries: [
    { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } }, { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }
   ] } );
   const pipelineLayout = device.createPipelineLayout( { bindGroupLayouts: [ layout ] } );
   [ lossPipeline, swapPipeline ] = await Promise.all( [ 'loss', 'swap' ].map( entryPoint => device.createComputePipelineAsync( { layout: pipelineLayout, compute: { module, entryPoint } } ) ) );
   bindGroup = device.createBindGroup( { layout, entries: [ valuesBuf, deltaBuf, tapsBuf, wBuf, paramsBuf, swapsBuf ].map( ( b, binding ) => ( { binding, resource: binding === 4 ? { buffer: b, size: 32 } : { buffer: b } } ) ) } );
   initialized = true;
  },
  async advance() {
   check(); const { n, params } = seq.next( tapsCount );
   device.queue.writeBuffer( paramsBuf, 0, params ); device.queue.writeBuffer( swapsBuf, 0, new Uint32Array( [ 0 ] ) );
   const enc = device.createCommandEncoder();
   for ( let b = 0; b < n; b ++ ) { const pass = enc.beginComputePass(); pass.setBindGroup( 0, bindGroup, [ b * 256 ] ); pass.setPipeline( lossPipeline ); pass.dispatchWorkgroups( size / workgroupX, size / workgroupY, depth ); pass.setPipeline( swapPipeline ); pass.dispatchWorkgroups( size / workgroupX, size / workgroupY, depth ); pass.end(); }
   enc.copyBufferToBuffer( swapsBuf, 0, swapsRead, 0, 4 ); device.queue.submit( [ enc.finish() ] );
   await swapsRead.mapAsync( GPUMapMode.READ ); const swaps = new Uint32Array( swapsRead.getMappedRange() )[ 0 ]; swapsRead.unmap(); seq.complete( swaps );
   return null; // No timestamp query implemented.
  },
  async snapshot() {
   check(); if ( seq.state().pending ) throw new Error( 'Cannot snapshot a pending batch.' );
   const read = buffer( N * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
   try { const enc = device.createCommandEncoder(); enc.copyBufferToBuffer( valuesBuf, 0, read, 0, N * 4 ); device.queue.submit( [ enc.finish() ] ); await read.mapAsync( GPUMapMode.READ ); const values = new Float32Array( read.getMappedRange().slice( 0 ) ); read.unmap(); return { size, depth, values, ...seq.state() }; }
   finally { read.destroy(); resources.splice( resources.indexOf( read ), 1 ); }
  },
  async destroy() {
   if ( destroyed ) return; destroyed = true;
   const errors = [];
   try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
   if ( scopeOpen ) {
    scopeOpen = false;
    try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU validation failed: ${error.message}` ) ); }
    catch ( error ) { errors.push( error ); }
   }
   for ( const resource of resources ) { try { resource.destroy(); } catch ( error ) { errors.push( error ); } }
   if ( errors.length === 1 ) throw errors[ 0 ];
   if ( errors.length ) throw new AggregateError( errors, 'GSA adapter cleanup failed.' );
  }
 };
}
