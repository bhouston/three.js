import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask, materializePhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { verifyMaterializedTexture } from './phase3-workgroup-texture-checks.mjs';
import { encodeMaterialization, MATERIALIZE_WGSL } from './phase3-workgroup-materialization.mjs';

test( 'all four output channels match independent CPU mask after phase exchange', () => {
 for ( const size of [ 64, 128 ] ) {
  const mask = createPhaseMask( size, 4 ); swapTilePhases( mask, 0, mask.phases.length - 1 );
  const values = materializePhaseMask( mask ), words = Array( size * size * 4 ).fill( 0 ); values.forEach( ( x, i ) => { words[ i * 4 ] = x; } );
  assert.equal( verifyMaterializedTexture( size, 4, Array.from( mask.phases ), words ), size * size );
  words[ 3 ] = 1; assert.throws( () => verifyMaterializedTexture( size, 4, Array.from( mask.phases ), words ), /mismatch/ );
  words[ 3 ] = 0; words[ 0 ] ^= 1; assert.throws( () => verifyMaterializedTexture( size, 4, Array.from( mask.phases ), words ), /mismatch/ );
 }
} );
test( 'mock commands order compute and staging copy and destroy on setup failure', async () => {
 globalThis.GPUBufferUsage = { UNIFORM: 1, COPY_DST: 2, MAP_READ: 4 }; globalThis.GPUTextureUsage = { STORAGE_BINDING: 1, COPY_SRC: 2 };
 const calls = [], texture = { createView: () => ( {} ), destroy: () => calls.push( 'destroy' ) };
 const pass = { setPipeline: () => calls.push( 'pipeline' ), setBindGroup: () => calls.push( 'bind' ), dispatchWorkgroups: ( x, y ) => calls.push( [ x, y ] ), end: () => calls.push( 'end' ) };
 const encoder = { beginComputePass: () => { calls.push( 'pass' ); return pass; }, copyTextureToBuffer: ( from, to, size ) => calls.push( [ 'copy', to.bytesPerRow, size ] ) };
 const device = { limits: { maxTextureDimension2D: 128, maxComputeWorkgroupsPerDimension: 128, maxBufferSize: 1024 * 1024 }, createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ), createComputePipelineAsync: async () => ( { getBindGroupLayout: () => ( {} ) } ), queue: { writeBuffer: () => {} }, createTexture: () => texture, createBindGroup: () => ( {} ) };
 const result = await encodeMaterialization( device, encoder, {}, {}, 64, () => ( {} ) ); assert.equal( result.texture, texture );
 assert.deepEqual( calls, [ 'pass', 'pipeline', 'bind', [ 8, 8 ], 'end', [ 'copy', 1024, [ 64, 64, 1 ] ] ] );
 device.createBindGroup = () => { throw new Error( 'bind failure' ); }; await assert.rejects( () => encodeMaterialization( device, encoder, {}, {}, 64, () => ( {} ) ), /bind failure/ ); assert.equal( calls.at( -1 ), 'destroy' );
 assert.match( MATERIALIZE_WGSL, /ranks\[index\] \+ phases\[tile\]/ );
} );
