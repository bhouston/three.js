import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask, materializePhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { CASE } from './phase3-full-preflight-checks.mjs';
import { FRAMES, phaseSourceMap, verifyIntegratedRows } from './phase3-integrated-checks.mjs';

test( 'staged phase mapping and exact texture/playback checks detect corruptions', () => {
 const mask = createPhaseMask( CASE.size, CASE.seed ); swapTilePhases( mask, 0, 1 );
 const phases = Array.from( mask.phases ), source = phaseSourceMap( CASE.size, CASE.seed, phases ), original = createPhaseMask( CASE.size, CASE.seed );
 assert.deepEqual( source.map( i => original.phases[ i ] ), phases );
 const base = materializePhaseMask( mask, 0, CASE.step );
 const rows = FRAMES.map( frame => {
  const values = materializePhaseMask( mask, frame, CASE.step ), rgba = new Uint8Array( base.length * 16 ), playback = new Uint8Array( base.length * 4 ), r = new DataView( rgba.buffer ), p = new DataView( playback.buffer );
  for ( let i = 0; i < base.length; i ++ ) { r.setUint32( i * 16, base[ i ], true ); p.setUint32( i * 4, values[ i ] >>> 8, true ); }
  return { frame, rgba, playback };
 } );
 assert.deepEqual( verifyIntegratedRows( CASE, phases, rows ).textureFrames, FRAMES );
 rows[ 1 ].playback[ 0 ] ^= 1; assert.throws( () => verifyIntegratedRows( CASE, phases, rows ), /mismatch/ ); rows[ 1 ].playback[ 0 ] ^= 1;
 rows[ 0 ].rgba[ 4 ] = 1; assert.throws( () => verifyIntegratedRows( CASE, phases, rows ), /mismatch/ );
 assert.throws( () => phaseSourceMap( CASE.size, CASE.seed, phases.slice( 1 ) ), /Invalid/ );
 phases[ 0 ] = ( phases[ 0 ] + 1 ) >>> 0; assert.throws( () => phaseSourceMap( CASE.size, CASE.seed, phases ), /permutation/ );
} );
