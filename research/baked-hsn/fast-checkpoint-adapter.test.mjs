import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function loadPage( adapter, search = '?size=8&depth=1&batch=1' ) {
 const events = [];
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => adapter } } } );
 globalThis.window = {};
 globalThis.location = { search };
 globalThis.document = { getElementById: () => ( { textContent: '' } ) };
 globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, UNIFORM: 8, MAP_READ: 16, QUERY_RESOLVE: 32 };
 globalThis.GPUShaderStage = { COMPUTE: 1 };
 globalThis.GPUMapMode = { READ: 1 };
 const html = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 let source = html.split( '<script type="module">' )[ 1 ].split( '</script>' )[ 0 ];
 source = source.replace( "'./budget-checkpoints.mjs'", JSON.stringify( new URL( './budget-checkpoints.mjs', import.meta.url ).href ) )
  .replace( "'./fast-batch-schedule.mjs'", JSON.stringify( new URL( './fast-batch-schedule.mjs', import.meta.url ).href ) )
  .replace( "'./volume-initializers.js'", JSON.stringify( new URL( './volume-initializers.js', import.meta.url ).href ) );
 await import( `data:text/javascript;base64,${ Buffer.from( source ).toString( 'base64' ) }#${ Math.random() }` );
 return { events, run: globalThis.window.runFASTCheckpoints, initial: globalThis.window.readFASTInitialVolume };
}

function fakeDevice( events ) {
 const buffer = size => { const data = new ArrayBuffer( size ); return { async mapAsync() { events.push( 'map' ); }, getMappedRange: () => data, unmap() {}, destroy() { events.push( 'buffer-destroy' ); } }; };
 const pass = { setBindGroup() {}, setPipeline() {}, dispatchWorkgroups() {}, end() {} };
 return {
  queue: { writeBuffer() {}, submit() { events.push( 'submit' ); }, async onSubmittedWorkDone() { events.push( 'drain' ); } },
  createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ),
  createBuffer: ( { size } ) => buffer( size ), createBindGroupLayout: () => ( {} ), createPipelineLayout: () => ( {} ),
  createComputePipeline: () => ( {} ), createBindGroup: () => ( {} ),
  createCommandEncoder: () => ( { beginComputePass: () => pass, copyBufferToBuffer() {}, finish: () => ( {} ) } ),
  lost: new Promise( () => {} ), pushErrorScope() { events.push( 'scope-push' ); }, async popErrorScope() { events.push( 'scope-pop' ); return null; },
  destroy() { events.push( 'device-destroy' ); }
 };
}

test( 'initializes a real queue handoff, captures completed batches and destroys the device', async () => {
 const events = [];
 const device = fakeDevice( events );
 const adapter = { info: { vendor: 'nvidia', architecture: 'pascal', description: '', isFallbackAdapter: false }, requestDevice: async () => device };
 const { run } = await loadPage( adapter );
 const result = await run( [ 60000 ], 1 );
 assert.equal( result.checkpoints[ 0 ].result.state.step, 1 );
 assert.equal( result.checkpoints[ 0 ].result.state.values.length, 64 );
 assert.equal( result.checkpoints[ 0 ].result.state.initializer, 'stratified' );
 assert.equal( result.checkpoints[ 0 ].result.state.rootSeed, 1 );
 assert.equal( result.checkpoints[ 0 ].stoppedEarly, true );
 assert.ok( events.filter( x => x === 'drain' ).length >= 5 );
 assert.equal( events.at( -1 ), 'device-destroy' );
} );

test( 'rejects fallback and unknown adapters before requesting a device', async () => {
 for ( const info of [ { vendor: 'nvidia', isFallbackAdapter: true }, { vendor: 'swiftshader', isFallbackAdapter: false }, { vendor: 'nvidia' } ] ) {
  let requested = false;
  const { run } = await loadPage( { info, requestDevice: async () => { requested = true; } } );
  await assert.rejects( run( [ 10 ] ), /hardware WebGPU adapter/ );
  assert.equal( requested, false );
 }
} );

test( 'drains and destroys a device if initialization fails after acquisition', async () => {
 const events = [];
 const device = fakeDevice( events );
 device.createShaderModule = () => ( { getCompilationInfo: async () => ( { messages: [ { type: 'error', message: 'synthetic compile failure' } ] } ) } );
 const { run } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } );
 await assert.rejects( run( [ 10 ] ), /synthetic compile failure/ );
 assert.ok( events.includes( 'drain' ) );
 assert.equal( events.at( -1 ), 'device-destroy' );
} );


test( 'selects deterministic HSN and white initializers and records their metadata', async () => {
 const { makeInitialVolumeU32, volumeToFloat24 } = await import( './volume-initializers.js' );
 for ( const initializer of [ 'hsn', 'white' ] ) {
  const events = [];
  const device = fakeDevice( events );
  let uploaded;
  device.queue.writeBuffer = ( buffer, offset, data ) => { if ( ! uploaded ) uploaded = data.slice(); };
  const { run } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device }, `?initializer=${ initializer }&seed=2` );
  const result = await run( [ 60000 ], 1 );
  assert.deepEqual( uploaded, volumeToFloat24( makeInitialVolumeU32( initializer, 2 ) ) );
  assert.equal( result.checkpoints[ 0 ].result.state.initializer, initializer );
  assert.equal( result.checkpoints[ 0 ].result.state.rootSeed, 2 );
 }
} );

test( 'rejects unknown initializers and incompatible volume dimensions', async () => {
 for ( const query of [ '?initializer=other', '?initializer=hsn&size=8&depth=1', '?initializer=white&size=128&depth=1' ] ) {
  let requested = false;
  const { run } = await loadPage( { requestDevice: async () => { requested = true; } }, query );
  await assert.rejects( run( [ 10 ] ), /Unknown initializer|128x128x32/ );
  assert.equal( requested, false );
 }
} );


test( 'initial-state readback does not dispatch optimization', async () => {
 const events = [];
 const device = fakeDevice( events );
 const { initial } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } );
 const result = await initial();
 assert.equal( result.state.step, 0 );
 assert.equal( result.state.initializer, 'stratified' );
 assert.equal( events.filter( event => event === 'submit' ).length, 1 );
 assert.equal( events.at( -1 ), 'device-destroy' );
} );


test( 'timestamps completed compute passes and reports unavailable timing explicitly', async () => {
 for ( const supported of [ false, true ] ) {
  const events = [];
  const device = fakeDevice( events );
  const descriptors = [];
  let requestedFeatures;
  device.createQuerySet = () => ( {} );
  const createBuffer = device.createBuffer;
  device.createBuffer = ( options ) => {
   const buffer = createBuffer( options );
   if ( options.size === 16 && ( options.usage & 16 ) ) {
    const times = new BigUint64Array( [ 1000n, 1250n ] );
    buffer.getMappedRange = () => times.buffer;
   }
   return buffer;
  };
  const createEncoder = device.createCommandEncoder;
  device.createCommandEncoder = () => {
   const encoder = createEncoder();
   const begin = encoder.beginComputePass;
   encoder.beginComputePass = descriptor => { descriptors.push( descriptor ); return begin(); };
   encoder.resolveQuerySet = () => {};
   return encoder;
  };
  const adapter = { info: { vendor: 'nvidia', isFallbackAdapter: false }, features: new Set( supported ? [ 'timestamp-query' ] : [] ), requestDevice: async options => { requestedFeatures = options.requiredFeatures || []; return device; } };
  const { run } = await loadPage( adapter, '?size=8&depth=1&batch=3&timestamps=1' );
  const result = await run( [ 60000 ], 1 );
  assert.equal( result.adapter.timestampRequested, true );
  assert.equal( result.adapter.timestampSupported, supported );
  assert.deepEqual( requestedFeatures, supported ? [ 'timestamp-query' ] : [] );
  assert.equal( result.checkpoints[ 0 ].result.gpuMs, supported ? 0.00025 : null );
  assert.equal( descriptors.length, 3 );
  if ( supported ) {
   assert.equal( descriptors[ 0 ].timestampWrites.beginningOfPassWriteIndex, 0 );
   assert.equal( descriptors[ 1 ].timestampWrites, undefined );
   assert.equal( descriptors[ 2 ].timestampWrites.endOfPassWriteIndex, 1 );
  }
 }
} );


test( 'prevents overlapping calls while device initialization is pending', async () => {
 const events = [];
 let release;
 const ready = new Promise( resolve => { release = resolve; } );
 const device = fakeDevice( events );
 const { run } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: () => ready } );
 const first = run( [ 60000 ], 1 );
 await assert.rejects( run( [ 60000 ], 1 ), /new page/ );
 release( device );
 await first;
 assert.equal( events.at( -1 ), 'device-destroy' );
} );

test( 'rejects validation errors and device loss while still destroying the device', async () => {
 for ( const failure of [ 'validation', 'loss' ] ) {
  const events = [];
  const device = fakeDevice( events );
  if ( failure === 'validation' ) device.popErrorScope = async () => ( { message: 'invalid command' } );
  else device.lost = Promise.resolve( { message: 'synthetic loss' } );
  const { run } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } );
  await assert.rejects( run( [ 60000 ], 1 ), /WebGPU validation error|WebGPU device lost/ );
  assert.equal( events.at( -1 ), 'device-destroy' );
 }
} );

test( 'readback failure drains queue, closes validation scope and destroys device', async () => {
 const events = [];
 const device = fakeDevice( events );
 const createBuffer = device.createBuffer;
 device.createBuffer = options => {
  const buffer = createBuffer( options );
  if ( ( options.usage & 16 ) && options.size === 256 ) buffer.mapAsync = async () => { throw new Error( 'synthetic readback failure' ); };
  return buffer;
 };
 const { run } = await loadPage( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } );
 await assert.rejects( run( [ 60000 ], 1 ), /synthetic readback failure/ );
 assert.ok( events.includes( 'scope-pop' ) );
 assert.ok( events.includes( 'drain' ) );
 assert.equal( events.at( -1 ), 'device-destroy' );
} );
