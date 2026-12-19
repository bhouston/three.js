import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEquivalenceCase } from './fast-equivalence-case.mjs';

test( 'full-volume runs are strictly bounded to development seeds and fixed endpoints', () => {
 assert.deepEqual( parseEquivalenceCase( [ '128', '32', '1', '100' ] ), { size: 128, depth: 32, seeds: [ 1 ], iterations: [ 100 ] } );
 assert.deepEqual( parseEquivalenceCase( [] ), { size: 8, depth: 2, seeds: [ 1, 2 ], iterations: [ 100, 200, 300 ] } );
 assert.equal( parseEquivalenceCase( [ '32', '4' ] ).size, 32 );
 for ( const args of [ [ '128', '32' ], [ '128', '4' ], [ '32', '32' ], [ '128', '32', '5', '100' ], [ '128', '32', '1', '99' ], [ '128', '32', '01', '100' ], [ '128' ], [ '128', '32', '1' ], [ '128', '32', '1', '100', 'extra' ] ] ) assert.throws( () => parseEquivalenceCase( args ) );
} );
