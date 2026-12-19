import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { fullPhaseEnergy, localPhaseSwapDelta, GAUSSIAN_1D, PHASE_THRESHOLDS } from './phase3-phase-energy.mjs';

test( 'kernel and exact discrete threshold expectation on a constant field', () => {
 assert.equal( GAUSSIAN_1D.length, 9 );
 assert.ok( Math.abs( GAUSSIAN_1D.reduce( ( a, b ) => a + b, 0 ) - 1 ) < 1e-15 );
 assert.deepEqual( GAUSSIAN_1D, [ ...GAUSSIAN_1D ].reverse() );
 const mask = createPhaseMask( 64, 1 ); mask.ranks.fill( 0 ); mask.phases.fill( 0 );
 const expected = PHASE_THRESHOLDS.reduce( ( sum, threshold ) => sum + ( 1 - threshold ) ** 2, 0 ) / 7;
 assert.ok( Math.abs( fullPhaseEnergy( mask, { frames: [ 0 ] } ) - expected ) < 1e-12 );
 assert.equal( localPhaseSwapDelta( mask, 0, 7 ).delta, 0 );
} );

test( 'local phase exchange delta equals independent full recomputation across overlapping and periodic footprints', () => {
 const mask = createPhaseMask( 64, 2 );
 for ( const [ a, b, expectedCount ] of [ [ 0, 4, 512 ], [ 0, 1, 384 ], [ 0, 7, 384 ], [ 0, 63, 448 ] ] ) {
  const before = fullPhaseEnergy( mask );
  const phases = mask.phases.slice();
  const local = localPhaseSwapDelta( mask, a, b );
  assert.equal( local.affectedPixels, expectedCount );
  assert.deepEqual( mask.phases, phases );
  swapTilePhases( mask, a, b );
  const after = fullPhaseEnergy( mask );
  assert.ok( Math.abs( local.delta - ( after - before ) ) < 1e-12, `delta mismatch for ${a},${b}` );
  swapTilePhases( mask, a, b );
 }
} );

test( '128-square large-frame rotation and non-default step agree with full recomputation', () => {
 const mask = createPhaseMask( 128, 4 ), options = { frames: [ 0, 4000000000, 4294967296 ], thresholds: [ .125, .5, .875 ], step: 0x9e3779b9 };
 const before = fullPhaseEnergy( mask, options ), delta = localPhaseSwapDelta( mask, 0, 255, options );
 swapTilePhases( mask, 0, 255 ); const after = fullPhaseEnergy( mask, options );
 assert.ok( Math.abs( delta.delta - ( after - before ) ) < 1e-12 );
} );

test( 'invalid development conditions and move identities are rejected', () => {
 const mask = createPhaseMask( 64, 1 );
 for ( const [ a, b ] of [ [ 0, 0 ], [ -1, 1 ], [ 1, 64 ], [ 1.5, 2 ] ] ) assert.throws( () => localPhaseSwapDelta( mask, a, b ), RangeError );
 for ( const options of [ { frames: [] }, { frames: [ 1, 1 ] }, { frames: [ -1 ] }, { thresholds: [ .2 ] }, { step: -1 } ] ) assert.throws( () => fullPhaseEnergy( mask, options ), RangeError );
} );
