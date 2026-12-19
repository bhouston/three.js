import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGsaSequence, createGsaCheckpointAdapter } from './gsa-checkpoint-adapter.mjs';

function original( size, depth, seed, periods ) {
 const rand = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0, seed / 4294967296 );
 const N = size * size * depth, values = new Float32Array( N );
 for ( let p = 0; p < size * size; p ++ ) {
  const perm = Array.from( { length: depth }, ( _, i ) => i );
  for ( let z = depth - 1; z > 0; z -- ) { const j = Math.floor( rand() * ( z + 1 ) ); [ perm[ z ], perm[ j ] ] = [ perm[ j ], perm[ z ] ]; }
  for ( let z = 0; z < depth; z ++ ) values[ z * size * size + p ] = Math.min( ( perm[ z ] + rand() ) / depth, 1 - 2 ** -24 );
 }
 let suppression = 8; const params = [];
 for ( let period = 0; period < periods; period ++ ) {
  for ( let b = 0; b < 100; b ++ ) params.push( [ ...Array.from( { length: 4 }, () => Math.floor( rand() * 4294967296 ) >>> 0 ), period * 100 + b, suppression, 7 ] );
  if ( suppression > 1 && 8 * ( period === 0 ? 0 : 1 ) * suppression < N ) suppression /= 2;
 }
 return { values, params, suppression };
}

test( 'split batches reproduce original initialization, random keys and adaptation', () => {
 const expected = original( 8, 4, 123, 2 );
 for ( const maxBatch of [ 1, 7, 10, 33, 100 ] ) {
  const seq = makeGsaSequence( 8, 4, 123, maxBatch ), rows = [];
  assert.deepEqual( seq.values, expected.values );
  while ( seq.state().iteration < 200 ) {
   const { n, params } = seq.next( 7 );
   for ( let i = 0; i < n; i ++ ) rows.push( [ ...params.slice( i * 64, i * 64 + 7 ) ] );
   assert.throws( () => seq.next( 7 ), /Previous/ );
   seq.complete( seq.state().iteration < 100 ? 0 : n );
  }
  assert.deepEqual( rows, expected.params ); assert.equal( seq.state().suppression, expected.suppression );
  assert.throws( () => seq.complete( 0 ), /Invalid/ );
 }
} );

test( 'adapter performs bounded dispatches, independent snapshots and cleanup with a mocked device', async () => {
 globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, UNIFORM: 8, MAP_READ: 16 };
 globalThis.GPUShaderStage = { COMPUTE: 1 }; globalThis.GPUMapMode = { READ: 1 };
 const buffers = [], dispatches = [];
 class Buffer {
  constructor( size ) { this.data = new ArrayBuffer( size ); this.destroyed = false; buffers.push( this ); }
  async mapAsync() {} getMappedRange() { return this.data; } unmap() {} destroy() { this.destroyed = true; }
 }
 const device = {
  limits: { maxStorageBufferBindingSize: 1e9, maxBufferSize: 1e9 },
  pushErrorScope() {}, async popErrorScope() { return null; },
  queue: { writeBuffer( b, off, data ) { new Uint8Array( b.data, off, data.byteLength ).set( new Uint8Array( data.buffer, data.byteOffset, data.byteLength ) ); }, submit( commands ) { for ( const fn of commands ) fn(); }, async onSubmittedWorkDone() {} },
  createBuffer( { size } ) { return new Buffer( size ); }, createShaderModule() { return { async getCompilationInfo() { return { messages: [] }; } }; },
  createBindGroupLayout() { return {}; }, createPipelineLayout() { return {}; }, async createComputePipelineAsync( { compute } ) { return compute.entryPoint; }, createBindGroup() { return {}; },
  createCommandEncoder() { const ops = []; return { beginComputePass() { return { setBindGroup() {}, setPipeline( p ) { this.pipeline = p; }, dispatchWorkgroups() { dispatches.push( this.pipeline ); }, end() {} }; }, copyBufferToBuffer( a, ao, b, bo, len ) { ops.push( () => new Uint8Array( b.data, bo, len ).set( new Uint8Array( a.data, ao, len ) ) ); }, finish() { return () => ops.forEach( op => op() ); } }; }
 };
 const adapter = createGsaCheckpointAdapter( { device, size: 8, depth: 4, seed: 123, maxBatch: 7, createKernel: () => ( { fs: 1, weights: new Float32Array( 1 ), taps: new Float32Array( 4 ) } ), createShader: () => '' } );
 await assert.rejects( adapter.snapshot(), /not initialized/ ); await adapter.initialize();
 const first = await adapter.snapshot(); await adapter.advance(); const second = await adapter.snapshot();
 assert.equal( second.iteration, 7 ); assert.equal( dispatches.length, 14 ); assert.deepEqual( first.values, second.values );
 first.values[ 0 ] = - 1; assert.notEqual( second.values[ 0 ], - 1 ); await adapter.destroy();
 assert.ok( buffers.every( b => b.destroyed ) ); await assert.rejects( adapter.advance(), /not initialized/ );
} );

test( 'failed drain and validation scope still release every allocated buffer', async () => {
 globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, UNIFORM: 8, MAP_READ: 16 };
 const buffers = []; let popped = false;
 const device = { limits: { maxStorageBufferBindingSize: 1e9, maxBufferSize: 1e9 },
  queue: { writeBuffer() {}, async onSubmittedWorkDone() { throw new Error( 'drain failed' ); } },
  pushErrorScope() {}, async popErrorScope() { popped = true; return { message: 'validation failed' }; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: [] }; } }; },
  createBuffer() { const b = { destroyed: false, destroy() { this.destroyed = true; } }; buffers.push( b ); return b; },
  createBindGroupLayout() { throw new Error( 'setup failed' ); }
 };
 const adapter = createGsaCheckpointAdapter( { device, size: 8, depth: 4, seed: 1, createKernel: () => ( { fs: 1, weights: new Float32Array( 1 ), taps: new Float32Array( 4 ) } ), createShader: () => '' } );
 await assert.rejects( adapter.initialize(), /setup failed/ );
 await assert.rejects( adapter.destroy(), error => error instanceof AggregateError && error.errors.length === 2 );
 assert.ok( popped ); assert.ok( buffers.length > 0 ); assert.ok( buffers.every( b => b.destroyed ) );
} );
