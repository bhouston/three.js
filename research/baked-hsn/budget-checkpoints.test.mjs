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
	assert.equal( drains, 6 );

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

test( 'exact budget does not launch extra work or report early stop', async () => {

	let calls = 0, time = 0;
	const result = await captureBudgets( { budgetsMs: [ 3 ], now: () => time, maxBatches: 1,
		initialize: async () => { time = 3; }, advance: async () => { calls ++; },
		queue: { onSubmittedWorkDone: async () => {} }, snapshot: async () => ( { value: 1 } ) } );
	assert.equal( calls, 0 );
	assert.equal( result[ 0 ].result.state.value, 1 );
	assert.equal( result[ 0 ].stoppedEarly, undefined );

} );

test( 'rejects shared-backed snapshots and drains after failure', async () => {

	let drains = 0;
	await assert.rejects( captureBudgets( { budgetsMs: [ 1 ], now: () => 0,
		initialize: async () => {}, advance: async () => {},
		queue: { onSubmittedWorkDone: async () => { drains ++; } },
		snapshot: async () => ( { data: new Uint8Array( new SharedArrayBuffer( 8 ) ) } ) } ), TypeError );
	assert.equal( drains, 3 );

} );

test( 'drains snapshot-submitted work before recording completion', async () => {

	let time = 0, queued = false;
	const result = await captureBudgets( { budgetsMs: [ 5 ], now: () => time,
		initialize: async () => {}, advance: async () => {},
		queue: { onSubmittedWorkDone: async () => { if ( queued ) { time += 6; queued = false; } } },
		snapshot: async () => { queued = true; return 1; } } );
	assert.equal( result[ 0 ].result, null );

} );


test( 'initial snapshot reports unsupported GPU timing as null', async () => {

 const result = await captureBudgets( { budgetsMs: [ 0 ], now: () => 1,
  initialize: async () => {}, isGpuTimingAvailable: () => false, advance: async () => {},
  queue: { onSubmittedWorkDone: async () => {} }, snapshot: async () => ( {} ) } );
 assert.equal( result[ 0 ].result.gpuMs, null );

} );


test( 'attributes completed GPU batches only to snapshots within the budget', async () => {

 let time = 0, state = 0, pending = false;
 const results = await captureBudgets( {
  budgetsMs: [ 3, 10, 20 ], now: () => time, maxBatches: 2,
  initialize: async () => { time += 1; },
  advance: async () => { state ++; time += 2; pending = true; return state * 0.5; },
  queue: { onSubmittedWorkDone: async () => { if ( pending ) { time += 1; pending = false; } } },
  snapshot: async () => { time += 2; return { state }; }
 } );
 assert.deepEqual( results.map( result => result.result.state.state ), [ 0, 1, 2 ] );
 assert.deepEqual( results.map( result => result.result.elapsedMs ), [ 3, 8, 13 ] );
 assert.deepEqual( results.map( result => result.result.gpuMs ), [ 0, 0.5, 1.5 ] );
 assert.deepEqual( results.map( result => result.stoppedEarly ?? false ), [ false, false, true ] );

} );

test( 'one unavailable batch makes all subsequent cumulative GPU timing unavailable', async () => {

 let time = 0, batch = 0;
 const results = await captureBudgets( { budgetsMs: [ 1, 2, 3 ], now: () => time,
  initialize: async () => {}, advance: async () => { batch ++; time ++; return batch === 1 ? null : 2; },
  queue: { onSubmittedWorkDone: async () => {} }, snapshot: async () => batch } );
 assert.deepEqual( results.map( result => result.result.gpuMs ), [ null, null, null ] );

} );


test( 'reports first completed crossing and overshoot for each cutoff', async () => {
 let time = 0;
 const result = await captureBudgets( { budgetsMs: [ 1, 3, 5, 9 ], now: () => time, maxBatches: 1,
  initialize: async () => { time = 2; }, advance: async () => { time = 6; return null; },
  snapshot: async () => ( { value: time } ), queue: { onSubmittedWorkDone: async () => {} } } );
 assert.deepEqual( result.map( c => c.observedAfterMs ), [ 2, 6, 6, null ] );
 assert.deepEqual( result.map( c => c.overshootMs ), [ 1, 3, 1, null ] );
 assert.deepEqual( result.map( c => c.result?.elapsedMs ?? null ), [ null, 2, 2, 6 ] );
 assert.equal( result[ 3 ].stoppedEarly, true );
} );

test( 'exact crossing reports zero overshoot', async () => {
 let time = 0;
 const [ result ] = await captureBudgets( { budgetsMs: [ 3 ], now: () => time,
  initialize: async () => { time = 3; }, advance: async () => { throw new Error( 'unreachable' ); },
  snapshot: async () => ( {} ), queue: { onSubmittedWorkDone: async () => {} } } );
 assert.equal( result.observedAfterMs, 3 );
 assert.equal( result.overshootMs, 0 );
} );
