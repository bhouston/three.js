import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeExperimentalScalarHSN } from './phase3-experimental-scalar-baker.mjs';

globalThis.GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, UNIFORM: 8 };
globalThis.GPUTextureUsage = { STORAGE_BINDING: 1, TEXTURE_BINDING: 2 };
globalThis.GPUShaderStage = { COMPUTE: 1 };
const adapter = { vendor: 'nvidia', architecture: 'test', device: 'test', description: '', isFallbackAdapter: false };
function fakeDevice( fail = '' ) {
 const events = [], buffers = [], textures = [], scopes = [];
 const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() { events.push( 'end' ); } };
 const limits = { minUniformBufferOffsetAlignment: 256, maxBufferSize: 1e8, maxStorageBufferBindingSize: 1e8, maxUniformBufferBindingSize: 65536, maxDynamicUniformBuffersPerPipelineLayout: 8, maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupSizeX: 256, maxComputeWorkgroupSizeY: 256, maxComputeWorkgroupStorageSize: 32768, maxTextureDimension2D: 8192, maxComputeWorkgroupsPerDimension: 65535 };
 const device = { limits, lost: new Promise( () => {} ), addEventListener() {}, removeEventListener() {}, pushErrorScope( x ) { scopes.push( x ); }, async popErrorScope() { scopes.pop(); return fail === 'scope' ? { message: 'scope error' } : null; },
  createBuffer() { const b = { destroyed: 0, destroy() { this.destroyed ++; } }; buffers.push( b ); return b; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: fail === 'compile' ? [ { type: 'error', message: 'bad' } ] : [] }; } }; },
  createBindGroupLayout() { return {}; }, createPipelineLayout() { return {}; }, async createComputePipelineAsync() { return { getBindGroupLayout() { return {}; } }; }, createBindGroup() { if ( fail === 'binding' && textures.length ) throw new Error( 'binding failure' ); return {}; },
  createTexture() { const t = { destroyed: 0, createView() { return {}; }, destroy() { this.destroyed ++; } }; textures.push( t ); return t; },
  createCommandEncoder() { return { copyBufferToBuffer() { events.push( 'copy' ); }, beginComputePass() { events.push( 'pass' ); return pass; }, finish() { return {}; } }; },
  queue: { writeBuffer() {}, submit() { events.push( 'submit' ); if ( fail === 'submit' ) throw new Error( 'submit failure' ); }, async onSubmittedWorkDone() { events.push( 'drain' ); } }, destroy() { events.push( 'device destroy' ); }
 };
 return { device, events, buffers, textures, scopes };
}
test( 'success returns a live owned texture and never destroys the borrowed device', async () => {
 const fake = fakeDevice(), result = await bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async d => assert.equal( d, fake.device ) } );
 assert.equal( result.texture, fake.textures[ 0 ] ); assert.equal( result.texture.destroyed, 0 ); assert.ok( fake.buffers.every( b => b.destroyed === 1 ) );
 assert.ok( fake.events.indexOf( 'submit' ) < fake.events.indexOf( 'drain' ) ); assert.ok( ! fake.events.includes( 'device destroy' ) ); assert.equal( fake.scopes.length, 0 );
 result.dispose(); result.dispose(); assert.equal( result.texture.destroyed, 1 );
} );
test( 'failed work destroys all allocated resources but leaves device borrowed', async () => {
 for ( const failure of [ 'compile', 'binding', 'submit', 'scope' ] ) {
  const fake = fakeDevice( failure ); await assert.rejects( () => bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async () => {} } ), AggregateError );
  assert.ok( fake.buffers.every( b => b.destroyed === 1 ) ); assert.ok( fake.textures.every( t => t.destroyed === 1 ) ); assert.equal( fake.scopes.length, 0 ); assert.ok( ! fake.events.includes( 'device destroy' ) );
 }
} );
test( 'rejects unverified/software adapters and missing compute limits', async () => {
 const fake = fakeDevice(); await assert.rejects( () => bakeExperimentalScalarHSN( { ...fake, adapter: { ...adapter, description: 'SwiftShader' }, size: 64, seed: 1, verifyDevice: async () => {} } ), /physical/ );
 delete fake.device.limits.maxComputeWorkgroupSizeY; await assert.rejects( () => bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async () => {} } ), /limits/ ); assert.equal( fake.buffers.length, 0 );
} );
test( 'repeated bakes register only one device-loss reaction and release their listeners', async () => {
 const fake = fakeDevice(); let reactions = 0, reportLost;
 fake.device.lost = { then( resolve ) { reactions ++; reportLost = resolve; } };
 for ( let i = 0; i < 6; i ++ ) { const result = await bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async () => {} } ); result.dispose(); }
 assert.equal( reactions, 1 ); reportLost( { message: 'lost after completion' } );
 await assert.rejects( () => bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async () => {} } ), /Experimental scalar HSN bake failed/ );
 assert.equal( reactions, 1 ); assert.ok( fake.textures.every( texture => texture.destroyed === 1 ) );
} );
test( 'loss during submission rejects and destroys the returned texture', async () => {
 const fake = fakeDevice(); let lose;
 fake.device.lost = { then( resolve ) { lose = resolve; } };
 fake.device.queue.submit = () => lose( { message: 'injected loss' } );
 await assert.rejects( () => bakeExperimentalScalarHSN( { ...fake, adapter, size: 64, seed: 1, verifyDevice: async () => {} } ), error => error instanceof AggregateError && error.errors.some( item => /injected loss/.test( item.message ) ) );
 assert.ok( fake.buffers.every( buffer => buffer.destroyed === 1 ) ); assert.ok( fake.textures.every( texture => texture.destroyed === 1 ) ); assert.ok( ! fake.events.includes( 'device destroy' ) );
} );
