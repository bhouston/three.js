import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextFastBatch, updateFastSuppression } from './fast-batch-schedule.mjs';

test( 'fine batches end exactly at adaptation boundaries', () => {
 let step = 0; const sizes = [];
 while ( step < 200 ) { const n = nextFastBatch( step, 33 ); sizes.push( n ); step += n; }
 assert.deepEqual( sizes, [ 33, 33, 33, 1, 33, 33, 33, 1 ] );
} );
test( 'FAST suppression uses all 100 iterations and strict threshold', () => {
 assert.equal( updateFastSuppression( 8, 0, 4096 ), 4 );
 assert.equal( updateFastSuppression( 8, 6400, 4096 ), 8 );
 assert.equal( updateFastSuppression( 1, 0, 4096 ), 1 );
 assert.throws( () => nextFastBatch( 0, 0 ), RangeError );
 assert.throws( () => updateFastSuppression( 3, 0, 4096 ), RangeError );
} );
