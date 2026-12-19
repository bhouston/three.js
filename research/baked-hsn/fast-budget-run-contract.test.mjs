import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { BUDGETS, PHASE2_APPROVED, validateRun, validateCheckpoints } from './fast-budget-run-contract.mjs';

test( 'development run guard rejects held-out and unknown inputs', () => {
 assert.equal( PHASE2_APPROVED, false );
 assert.deepEqual( validateRun( 'hsn', 4 ), { initializer: 'hsn', seed: 4 } );
 for ( const seed of [ 0, 5, 1.5, NaN ] ) assert.throws( () => validateRun( 'hsn', seed ) );
 assert.throws( () => validateRun( 'other', 1 ) );
} );

test( 'checkpoint validation preserves nulls and rejects bad timing and volume', () => {
 const state = { size: 128, depth: 32, initializer: 'hsn', rootSeed: 1, step: 1, intervalSwaps: 0, base64: Buffer.alloc( 128 * 128 * 32 * 4 ).toString( 'base64' ) };
 const result = { elapsedMs: 9, batches: 1, gpuMs: null, state };
 const checkpoints = BUDGETS.map( budgetMs => ( { budgetMs, result: null, observedAfterMs: budgetMs + 1, overshootMs: 1 } ) );
 checkpoints[ 0 ].result = result;
 assert.equal( validateCheckpoints( checkpoints, 'hsn', 1 )[ 0 ].bytes.length, 128 * 128 * 32 * 4 );
 assert.equal( validateCheckpoints( checkpoints, 'hsn', 1 )[ 1 ].bytes, null );
 assert.throws( () => validateCheckpoints( checkpoints, 'hsn', 2 ) );
 assert.throws( () => validateCheckpoints( [ { ...checkpoints[ 0 ], overshootMs: 0 }, ...checkpoints.slice( 1 ) ], 'hsn', 1 ) );
 assert.throws( () => validateCheckpoints( [ { ...checkpoints[ 0 ], result: { ...result, elapsedMs: 11 } }, ...checkpoints.slice( 1 ) ], 'hsn', 1 ) );
 assert.throws( () => validateCheckpoints( [ { ...checkpoints[ 0 ], result: { ...result, state: { ...state, base64: 'AA==' } } }, ...checkpoints.slice( 1 ) ], 'hsn', 1 ) );
} );
