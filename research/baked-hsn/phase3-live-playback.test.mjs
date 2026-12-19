import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask, materializePhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { PLAYBACK_FRAMES, checkPlaybackWords } from './phase3-live-playback-checks.mjs';
import { PLAYBACK_WGSL, samplePlayback } from './phase3-live-playback.mjs';
test( 'CPU playback verification covers tiling, integer steps and u32 wrap', () => {
 for ( const size of [ 64, 128 ] ) {
  const mask = createPhaseMask( size, 1 ); swapTilePhases( mask, 0, 1 ); const outputs = [];
  for ( const frame of PLAYBACK_FRAMES ) {
   const ref = materializePhaseMask( mask, frame ), width = size * 2, words = Array.from( { length: width * width }, ( _, i ) => ref[ ( Math.floor( i / width ) % size ) * size + i % width % size ] >>> 8 );
   assert.equal( checkPlaybackWords( size, 1, Array.from( mask.phases ), frame, words ), width * width ); outputs.push( words );
  }
  assert.deepEqual( outputs[ 0 ], outputs[ 4 ] ); assert.notDeepEqual( outputs[ 0 ], outputs[ 1 ] );
  outputs[ 1 ][ size ] ^= 1; assert.throws( () => checkPlaybackWords( size, 1, Array.from( mask.phases ), 1, outputs[ 1 ] ), /mismatch/ );
 }
} );
test( 'shader models unsigned playback with tiled coordinates and 24-bit extraction', async () => {
 assert.match( PLAYBACK_WGSL, /id\.x % params\.size/ ); assert.match( PLAYBACK_WGSL, /value \+ params\.frame \* params\.step\) >> 8u/ );
 await assert.rejects( () => samplePlayback( {}, {}, 64, -1, 1 ), /Invalid/ );
} );
import { cleanupPlaybackDevice } from './phase3-live-playback-browser.mjs';
test( 'cleanup preserves all failures while attempting disposal, drain, scopes, listener and device destruction', async () => {
 const calls = [], real = { queue: { async onSubmittedWorkDone() { calls.push( 'drain' ); throw Error( 'drain' ); } }, async popErrorScope() { calls.push( 'pop' ); if ( calls.filter( x => x === 'pop' ).length === 1 ) throw Error( 'pop' ); return { message: 'scope' }; }, removeEventListener() { calls.push( 'remove' ); throw Error( 'remove' ); }, destroy() { calls.push( 'destroy' ); throw Error( 'destroy' ); } };
 const failures = await cleanupPlaybackDevice( real, { dispose() { calls.push( 'dispose' ); throw Error( 'dispose' ); } }, [ 'internal', 'validation' ], true, () => {}, () => calls.push( 'beforeDestroy' ) );
 assert.deepEqual( calls, [ 'dispose', 'drain', 'pop', 'pop', 'remove', 'beforeDestroy', 'destroy' ] );
 assert.equal( failures.length, 6 ); assert.ok( failures.some( x => x.message.includes( 'scope' ) ) );
} );
test( 'playback readback preserves primary and cleanup failures and destroys all buffers', async () => {
 globalThis.GPUBufferUsage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, MAP_READ: 8, UNIFORM: 16 }; globalThis.GPUMapMode = { READ: 1 };
 const buffers = [], device = { createShaderModule() { return { async getCompilationInfo() { return { messages: [] }; } }; }, async createComputePipelineAsync() { return { getBindGroupLayout() { return {}; } }; }, createBuffer() { const b = { destroy() { b.destroyed = true; if ( buffers.indexOf( b ) === 0 ) throw Error( 'destroy failure' ); } }; buffers.push( b ); return b; }, createBindGroup() { throw Error( 'primary failure' ); }, queue: { writeBuffer() {}, async onSubmittedWorkDone() { throw Error( 'drain failure' ); } } };
 await assert.rejects( () => samplePlayback( device, { createView: () => ( {} ) }, 64, 0, 1 ), error => error instanceof AggregateError && error.errors.some( e => e.message === 'primary failure' ) && error.errors.some( e => e.message === 'drain failure' ) && error.errors.some( e => e.message === 'destroy failure' ) );
 assert.equal( buffers.length, 3 ); assert.ok( buffers.every( b => b.destroyed ) );
} );
