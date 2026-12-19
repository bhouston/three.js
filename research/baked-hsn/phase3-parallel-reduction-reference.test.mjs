import test from 'node:test';
import assert from 'node:assert/strict';
import { reducePhaseContributions, reductionAccept } from './phase3-parallel-reduction-reference.mjs';
test( 'strided lanes reduce all contributions deterministically', () => {
 for ( const count of [ 1, 63, 64, 65, 511, 512 ] ) {
  const seen = new Uint8Array( count * 28 );
  const delta = reducePhaseContributions( count, ( p, i ) => { seen[ p * 28 + i ] ++; return 1; }, count * 28 );
  assert.equal( delta, 1 ); assert.ok( seen.every( n => n === 1 ) );
 }
} );
test( 'rejects malformed input and respects the strict f32 boundary', () => {
 const epsilon = Math.fround( 2e-6 );
 assert.equal( reductionAccept( -epsilon, epsilon ), false );
 const bits = new Uint32Array( new Float32Array( [ -epsilon ] ).buffer ); bits[ 0 ] ++;
 assert.equal( reductionAccept( new Float32Array( bits.buffer )[ 0 ], epsilon ), true );
 assert.throws( () => reducePhaseContributions( 513, () => 0, 1 ) );
 assert.throws( () => reducePhaseContributions( 1, () => NaN, 1 ) );
 assert.throws( () => reducePhaseContributions( 1, () => 1 / 3, 1 ) );
 assert.throws( () => reductionAccept( NaN, epsilon ) );
} );
test( 'tree order can differ from a serial sum', () => {
 const values = [ 1e8, 1, -1e8 ].map( Math.fround );
 const tree = reducePhaseContributions( 3, ( p, i ) => i === 0 ? values[ p ] : 0, 1 );
 let serial = 0; for ( const v of values ) serial = Math.fround( serial + v );
 assert.notEqual( tree, serial );
} );
