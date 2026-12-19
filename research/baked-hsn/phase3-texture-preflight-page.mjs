/* global navigator, GPUBufferUsage, GPUTextureUsage, GPUMapMode, btoa */
import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { TEXTURE_WRITE_WGSL, TEXTURE_READ_WGSL } from './phase3-texture-io.mjs';

export async function runTextureIoPreflight() {
 if ( ! navigator.gpu ) throw new Error( 'WebGPU unavailable.' );
 if ( new Uint8Array( new Uint32Array( [ 1 ] ).buffer )[ 0 ] !== 1 ) throw new Error( 'Little-endian host required.' );
 const adapter = await navigator.gpu.requestAdapter( { powerPreference: 'high-performance' } ), info = adapter?.info;
 if ( ! info || info.isFallbackAdapter !== false || ! /^(nvidia|amd|intel|apple)$/i.test( info.vendor ) || /swiftshader|llvmpipe|lavapipe/i.test( [ info.vendor, info.architecture, info.device, info.description ].join( ' ' ) ) ) throw new Error( 'Physical adapter required.' );
 const device = await adapter.requestDevice(), resources = [], errors = [], rows = []; let closing = false, listening = false, lost = null, stage = 'monitor setup'; const scopes = [];
 const onError = event => { errors.push( new Error( `Uncaptured GPU error: ${event?.error?.message || 'unknown'}` ) ); };
 const buffer = ( size, usage ) => { const result = device.createBuffer( { size, usage } ); resources.push( result ); return result; };
 try {
  device.addEventListener( 'uncapturederror', onError ); listening = true;
  device.lost.then( value => { if ( ! closing ) lost = new Error( `Device lost: ${value?.message || value?.reason || 'unknown'}` ); }, error => { if ( ! closing ) lost = error; } );
  for ( const filter of [ 'internal', 'out-of-memory', 'validation' ] ) { device.pushErrorScope( filter ); scopes.push( filter ); }
  stage = 'shader compilation';
  const modules = [ TEXTURE_WRITE_WGSL, TEXTURE_READ_WGSL ].map( code => device.createShaderModule( { code } ) );
  for ( const module of modules ) { const info = await module.getCompilationInfo(); const issues = info.messages.filter( m => m.type === 'error' ); if ( issues.length ) throw new Error( issues.map( m => `WGSL ${m.lineNum}:${m.linePos} ${m.message}` ).join( '\n' ) ); }
  stage = 'pipeline creation';
  const pipelines = await Promise.all( modules.map( module => device.createComputePipelineAsync( { layout: 'auto', compute: { module, entryPoint: 'main' } } ) ) );
  for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2 ] ) for ( const frame of [ 0, 4000000000 ] ) {
   stage = `texture round-trip size=${size} seed=${seed} frame=${frame}`;
   const values = materializePhaseMask( createPhaseMask( size, seed ), frame ), length = size * size * 16;
   const input = buffer( values.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST ), params = buffer( 16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST );
   const output = buffer( length, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC ), read = buffer( length, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST );
   const texture = device.createTexture( { size: [ size, size, 1 ], format: 'rgba32uint', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING } ); resources.push( texture );
   device.queue.writeBuffer( input, 0, values ); device.queue.writeBuffer( params, 0, new Uint32Array( [ size, 0, 0, 0 ] ) );
   const view = texture.createView();
   const writeGroup = device.createBindGroup( { layout: pipelines[ 0 ].getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: { buffer: input } }, { binding: 1, resource: view }, { binding: 2, resource: { buffer: params } } ] } );
   const readGroup = device.createBindGroup( { layout: pipelines[ 1 ].getBindGroupLayout( 0 ), entries: [ { binding: 0, resource: view }, { binding: 1, resource: { buffer: output } }, { binding: 2, resource: { buffer: params } } ] } );
   const enc = device.createCommandEncoder();
   for ( const [ pipeline, group ] of [ [ pipelines[ 0 ], writeGroup ], [ pipelines[ 1 ], readGroup ] ] ) { const pass = enc.beginComputePass(); pass.setPipeline( pipeline ); pass.setBindGroup( 0, group ); pass.dispatchWorkgroups( size / 8, size / 8 ); pass.end(); }
   enc.copyBufferToBuffer( output, 0, read, 0, length ); device.queue.submit( [ enc.finish() ] ); await read.mapAsync( GPUMapMode.READ );
   const bytes = new Uint8Array( read.getMappedRange().slice( 0 ) ); read.unmap(); await device.queue.onSubmittedWorkDone(); if ( lost ) throw lost;
   let binary = ''; for ( let i = 0; i < bytes.length; i += 8192 ) binary += String.fromCharCode( ...bytes.subarray( i, i + 8192 ) );
   rows.push( { size, seed, frame, rgbaBytesBase64: btoa( binary ) } );
  }
 } catch ( error ) { errors.push( new Error( `${stage}: ${error?.message || error}`, { cause: error } ) ); }
 try { await device.queue.onSubmittedWorkDone(); } catch ( error ) { errors.push( error ); }
 while ( scopes.length ) { const filter = scopes.pop(); try { const error = await device.popErrorScope(); if ( error ) errors.push( new Error( `WebGPU ${filter} scope error: ${error.message}` ) ); } catch ( error ) { errors.push( new Error( `Popping ${filter} scope: ${error?.message || error}`, { cause: error } ) ); } }
 await Promise.resolve(); if ( lost ) errors.push( lost );
 for ( const value of resources ) { try { value.destroy(); } catch ( error ) { errors.push( error ); } }
 if ( listening ) { try { device.removeEventListener( 'uncapturederror', onError ); } catch ( error ) { errors.push( error ); } }
 closing = true; try { device.destroy(); } catch ( error ) { errors.push( error ); }
 if ( errors.length === 1 ) throw errors[ 0 ];
 if ( errors.length ) throw new AggregateError( errors, 'Texture I/O preflight failed.' );
 return { adapter: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, isFallbackAdapter: info.isFallbackAdapter }, rows };
}
