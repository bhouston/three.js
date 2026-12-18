import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { captureBudgets } from './budget-checkpoints.mjs';

test( 'budgets retain the last completed snapshot and account for snapshot overhead', async () => {

	let time = 0, value = 0, drains = 0;
	const result = await captureBudgets( {
		budgetsMs: [ 2, 6, 10 ], now: () => time,
		initialize: async () => { time += 1; },
		advance: async () => { value ++; time += 3; return 2; },
		queue: { onSubmittedWorkDone: async () => { drains ++; } },
		snapshot: async () => { time ++; return { value }; }
	} );
	assert.deepEqual( result.map( ( c ) => c.result?.state.value ), [ 0, 1, 2 ] );
	assert.deepEqual( result.map( ( c ) => c.result?.elapsedMs ), [ 2, 6, 10 ] );
	assert.deepEqual( result.map( ( c ) => c.result?.gpuMs ), [ 0, 2, 4 ] );
	assert.equal( drains, 4 );

} );

test( 'unavailable startup and GPU timestamps are explicit', async () => {

	let time = 0;
	const result = await captureBudgets( {
		budgetsMs: [ 1, 5 ], now: () => time, maxBatches: 1,
		initialize: async () => { time = 3; }, advance: async () => { time ++; },
		queue: { onSubmittedWorkDone: async () => {} }, snapshot: async () => new Uint8Array( [ 7 ] )
	} );
	assert.equal( result[ 0 ].result, null );
	assert.equal( result[ 1 ].result.gpuMs, null );
	assert.equal( result[ 1 ].stoppedEarly, true );

} );

test( 'rejects unordered budgets', async () => {

	await assert.rejects( captureBudgets( { budgetsMs: [ 1, 1 ] } ), RangeError );

} );
