import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { openGsaBackend, verifyGsaModules } from './gsa-webgpu-backend.js';

async function setup( adapter, mutate = false ) {
 Object.defineProperty( globalThis, 'crypto', { configurable: true, value: webcrypto } );
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => adapter } } } );
 globalThis.fetch = async url => ( { ok: true, text: async () => ( await readFile( url, 'utf8' ) ) + ( mutate ? 'changed' : '' ) } );
}
function cleanup() { delete globalThis.crypto; delete globalThis.navigator; delete globalThis.fetch; }

test( 'checks copied module hashes before GPU acquisition', async () => {
 await setup( null );
 try { await verifyGsaModules(); await setup( null, true ); await assert.rejects( verifyGsaModules(), /Unexpected GSA module/ ); }
 finally { cleanup(); }
} );

test( 'rejects absent, fallback, software and unknown adapters without device creation', async () => {
 for ( const info of [ null, { vendor: 'nvidia', isFallbackAdapter: true }, { vendor: 'nvidia', isFallbackAdapter: null }, { vendor: 'unknown', isFallbackAdapter: false }, { vendor: 'nvidia', isFallbackAdapter: false, description: 'SwiftShader' }, Object.create( { vendor: 'nvidia', isFallbackAdapter: false, description: 'llvmpipe' } ) ] ) {
  let called = false;
  await setup( info && { info, requestDevice: async () => { called = true; } } );
  try { await assert.rejects( openGsaBackend( () => {} ), /Physical GPU/ ); assert.equal( called, false ); }
  finally { cleanup(); }
 }
} );

test( 'device is destroyed if backend registration fails', async () => {
 let destroyed = 0;
 const device = { queue: {}, destroy: () => { destroyed ++; } };
 await setup( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } );
 try { await assert.rejects( openGsaBackend( () => { throw new Error( 'registration failed' ); } ), /registration failed/ ); assert.equal( destroyed, 1 ); }
 finally { cleanup(); }
} );

test( 'rejects held-out seed and unsupported dimensions before GPU access', async () => {
 await assert.rejects( openGsaBackend( () => {}, { seed: 5 } ), RangeError );
 await assert.rejects( openGsaBackend( () => {}, { size: 16 } ), RangeError );
} );

test( 'fake device preserves stratified initialization and releases buffers', async () => {
 const all = [];
 const gpu = {
  limits: { maxStorageBufferBindingSize: 1e8, maxBufferSize: 1e8 }, lost: new Promise( () => {} ),
  pushErrorScope: filter => { gpu.scopes.push( filter ); }, scopes: [], popErrorScope: async () => null, addEventListener: ( name, callback ) => { gpu.listener = callback; }, removeEventListener: () => {}, destroy: () => { gpu.destroyed = true; },
  createBuffer: ( { size } ) => { const b = { bytes: new ArrayBuffer( size ), destroy() { this.destroyed = true; }, async mapAsync() {}, getMappedRange() { return this.bytes; }, unmap() {} }; all.push( b ); return b; },
  createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ),
  createBindGroupLayout: () => ( {} ), createPipelineLayout: () => ( {} ), createComputePipelineAsync: async () => ( {} ), createBindGroup: () => ( {} ),
  createCommandEncoder: () => {
   const copies = [];
   return { beginComputePass: () => ( { setBindGroup() {}, setPipeline() {}, dispatchWorkgroups() {}, end() {} } ),
    copyBufferToBuffer: ( a, ao, b, bo, n ) => copies.push( () => new Uint8Array( b.bytes, bo, n ).set( new Uint8Array( a.bytes, ao, n ) ) ),
    finish: () => copies };
  }
 };
 gpu.queue = { writeBuffer( target, offset, data ) { new Uint8Array( target.bytes, offset, data.byteLength ).set( new Uint8Array( data.buffer, data.byteOffset, data.byteLength ) ); },
  submit( commands ) { for ( const command of commands ) for ( const copy of command ) copy(); }, onSubmittedWorkDone: async () => {} };
 globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, MAP_READ: 8, UNIFORM: 16 };
 globalThis.GPUShaderStage = { COMPUTE: 1 }; globalThis.GPUMapMode = { READ: 1 };
 await setup( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => gpu } );
 try {
  let registered;
  const backend = await openGsaBackend( x => { registered = x; }, { size: 8, depth: 2, seed: 1 } );
  assert.equal( backend, registered );
  const volume = await backend.snapshot(); assert.equal( volume.length, 128 );
  for ( let i = 0; i < 64; i ++ ) assert.notEqual( Math.floor( volume[ i ] * 2 ), Math.floor( volume[ i + 64 ] * 2 ) );
  assert.equal( ( await backend.submit( { step: 0, count: 1, suppression: 8 } ) ).swaps, 0 );
  assert.deepEqual( gpu.scopes, [ 'validation', 'out-of-memory', 'internal' ] );
  const readVolume = all.at( - 1 ), originalRange = readVolume.getMappedRange;
  let unmapped = false;
  readVolume.getMappedRange = () => { throw new Error( 'range failed' ); };
  readVolume.unmap = () => { unmapped = true; };
  await assert.rejects( backend.snapshot(), /range failed/ ); assert.equal( unmapped, true );
  readVolume.getMappedRange = originalRange;
  await backend.close(); assert.equal( gpu.destroyed, true ); assert.ok( all.every( b => b.destroyed ) );
  gpu.destroyed = false;
  const second = await openGsaBackend( () => {}, { size: 8, depth: 2, seed: 1 } );
  const secondBuffers = all.slice( -8 );
  secondBuffers[ 0 ].destroy = () => { throw new Error( 'buffer destroy failed' ); };
  gpu.listener( { error: new Error( 'uncaptured test' ) } );
  await assert.rejects( second.close(), /uncaptured test/ );
  assert.equal( gpu.destroyed, true ); assert.ok( secondBuffers.slice( 1 ).every( b => b.destroyed ) );
  gpu.destroyed = false;
  const third = await openGsaBackend( () => {}, { size: 8, depth: 2, seed: 1 } );
  let popped = 0;
  gpu.popErrorScope = async () => { popped ++; return popped === 2 ? { message: 'out of memory' } : null; };
  await assert.rejects( third.close(), /out of memory/ );
  assert.equal( popped, 3 ); assert.equal( gpu.destroyed, true );
 } finally { cleanup(); delete globalThis.GPUBufferUsage; delete globalThis.GPUShaderStage; delete globalThis.GPUMapMode; }
} );
