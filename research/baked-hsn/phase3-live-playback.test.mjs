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
