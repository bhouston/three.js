import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleLiveTexture, LIVE_READ_WGSL, checkDeviceAfterDispose } from './phase3-live-baker-readback.mjs';
import { checkLiveBaker } from './phase3-live-baker-checks.mjs';
import { cleanupLiveBakerPreflight } from './phase3-live-baker-browser.mjs';
globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, MAP_READ: 8 }; globalThis.GPUMapMode = { READ: 1 };
function mockDevice( failMap = false ) {
 const events = [], buffers = [];
 const device = {
  createBuffer( desc ) { const b = { bytes: new ArrayBuffer( desc.size ), destroyed: 0, async mapAsync() { events.push( 'map' ); if ( failMap ) throw new Error( 'map failure' ); }, getMappedRange() { return this.bytes; }, unmap() { events.push( 'unmap' ); }, destroy() { this.destroyed ++; } }; buffers.push( b ); return b; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: [] }; } }; }, async createComputePipelineAsync() { return { getBindGroupLayout() { return {}; } }; }, createBindGroup() { return {}; },
  createCommandEncoder() { return { beginComputePass() { events.push( 'pass' ); return { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() { events.push( 'end' ); } }; }, copyBufferToBuffer( src, so, dst, d, n ) { events.push( 'copy' ); new Uint8Array( dst.bytes, d, n ).set( new Uint8Array( src.bytes, so, n ) ); }, finish() { return {}; } }; },
  queue: { writeBuffer( buffer, offset, data ) { new Uint8Array( buffer.bytes, offset, data.byteLength ).set( new Uint8Array( data.buffer, data.byteOffset, data.byteLength ) ); }, submit() { events.push( 'submit' ); }, async onSubmittedWorkDone() { events.push( 'drain' ); } }
 }; return { device, events, buffers };
}
test( 'sample reads via textureLoad, stages and cleans buffers', async () => {
 const fake = mockDevice(), result = await sampleLiveTexture( fake.device, { createView: () => ( {} ) }, 64 );
 assert.equal( result.length, 64 * 64 * 4 ); assert.match( LIVE_READ_WGSL, /textureLoad\(source/ ); assert.deepEqual( fake.events.slice( 0, 5 ), [ 'pass', 'end', 'copy', 'submit', 'map' ] ); assert.ok( fake.buffers.every( b => b.destroyed === 1 ) );
 assert.equal( await checkDeviceAfterDispose( fake.device ), true ); assert.ok( fake.buffers.every( b => b.destroyed === 1 ) );
} );
test( 'readback failure cleans staging allocations and bad evidence fails closed', async () => {
 const fake = mockDevice( true ); await assert.rejects( () => sampleLiveTexture( fake.device, { createView: () => ( {} ) }, 64 ), /map failure/ ); assert.ok( fake.buffers.every( b => b.destroyed === 1 ) );
 assert.throws( () => checkLiveBaker( 64, 1, {} ), /baseline/ );
} );
test( 'preflight teardown attempts every step after injected failures', async () => {
 const calls = [], scopes = [ 'internal', 'validation' ];
 const real = { queue: { async onSubmittedWorkDone() { calls.push( 'drain' ); throw new Error( 'drain failure' ); } }, async popErrorScope() { calls.push( 'pop' ); throw new Error( 'scope failure' ); }, removeEventListener() { calls.push( 'remove' ); throw new Error( 'remove failure' ); }, destroy() { calls.push( 'destroy' ); throw new Error( 'destroy failure' ); } };
 const failures = await cleanupLiveBakerPreflight( { real, scopes, bake: { dispose() { calls.push( 'dispose' ); throw new Error( 'dispose failure' ); } }, uncaptured() {}, deactivate: () => calls.push( 'deactivate' ) } );
 assert.deepEqual( calls, [ 'dispose', 'drain', 'pop', 'pop', 'deactivate', 'remove', 'destroy' ] ); assert.equal( scopes.length, 0 ); assert.equal( failures.length, 6 );
 assert.deepEqual( failures.map( error => error.message ), [ 'dispose failure', 'drain failure', 'scope failure', 'scope failure', 'remove failure', 'destroy failure' ] );
} );
