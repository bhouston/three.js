import test from 'node:test';
import assert from 'node:assert/strict';
import { runGsaCheckpoints } from './gsa-checkpoint-control.mjs';

function fixture( opts = {} ) {
 let time = 0, drains = 0, closes = 0;
 const calls = [], data = new Uint32Array( [ 0 ] );
 const backend = {
  gpuTimingAvailable: false,
  queue: { onSubmittedWorkDone: async () => { drains ++; } },
  submit: async args => { calls.push( args ); time ++; data[ 0 ] ++; if ( opts.failSubmit ) throw new Error( 'submit failed' ); return { swaps: 0, gpuMs: null }; },
  snapshot: async () => data,
  close: async () => { closes ++; }
 };
 return { backend, calls, get drains() { return drains; }, get closes() { return closes; }, now: () => time,
  open: async register => { register( backend ); if ( opts.failOpen ) throw new Error( 'open failed' ); return backend; } };
}

test( 'checkpoint batches preserve 100-step adaptation and snapshots are independent', async () => {
 const f = fixture();
 const rows = await runGsaCheckpoints( { open: f.open, budgetsMs: [ 1, 4, 5 ], totalValues: 1000, batchSize: 25, maxBatches: 5, now: f.now } );
 assert.deepEqual( f.calls.map( c => c.suppression ), [ 8, 8, 8, 8, 4 ] );
 assert.deepEqual( f.calls.map( c => c.step ), [ 0, 25, 50, 75, 100 ] );
 assert.equal( rows[ 1 ].result.state.step, 100 );
 assert.equal( rows[ 1 ].result.state.suppression, 4 );
 assert.equal( rows[ 0 ].result.state.values[ 0 ], 1 );
 rows[ 1 ].result.state.values[ 0 ] = 99;
 assert.equal( rows[ 0 ].result.state.values[ 0 ], 1 );
 assert.equal( f.closes, 1 ); assert.ok( f.drains > 0 );
} );

test( 'partial interval is not adapted at checkpoint or early stop', async () => {
 const f = fixture();
 const [ row ] = await runGsaCheckpoints( { open: f.open, budgetsMs: [ 100 ], totalValues: 1000, batchSize: 30, maxBatches: 2, now: f.now } );
 assert.equal( row.result.state.step, 60 ); assert.equal( row.result.state.suppression, 8 );
 assert.equal( row.stoppedEarly, true ); assert.equal( f.closes, 1 );
} );

test( 'registered resources are closed on initialization and dispatch failure', async () => {
 for ( const option of [ { failOpen: true }, { failSubmit: true } ] ) {
  const f = fixture( option );
  await assert.rejects( runGsaCheckpoints( { open: f.open, budgetsMs: [ 5 ], totalValues: 1000, now: f.now } ) );
  assert.equal( f.closes, 1 ); assert.ok( f.drains > 0 );
 }
} );

test( 'invalid batches and unregistered resources fail closed', async () => {
 await assert.rejects( runGsaCheckpoints( { open: async () => ( {} ), budgetsMs: [ 1 ], totalValues: 10 } ) );
 await assert.rejects( runGsaCheckpoints( { open: async () => ( {} ), budgetsMs: [ 1 ], totalValues: 10, batchSize: 101 } ), RangeError );
} );

test( 'accepted swap totals accumulate across uneven sub-batches', async () => {
 const f = fixture();
 f.backend.submit = async args => { f.calls.push( args ); return { swaps: args.count * 2, gpuMs: null }; };
 let time = 0;
 const [ row ] = await runGsaCheckpoints( { open: f.open, budgetsMs: [ 10 ], totalValues: 10000, batchSize: 30, maxBatches: 4, now: () => time ++ } );
 assert.deepEqual( f.calls.map( c => c.count ), [ 30, 30, 30, 10 ] );
 assert.equal( row.result.state.step, 100 ); assert.equal( row.result.state.suppression, 4 ); assert.equal( row.result.state.intervalSwaps, 0 );
} );

test( 'cleanup failure rejects a successful run', async () => {
 const f = fixture();
 f.backend.close = async () => { throw new Error( 'close failed' ); };
 await assert.rejects( runGsaCheckpoints( { open: f.open, budgetsMs: [ 0 ], totalValues: 1000, now: f.now } ), /close failed/ );
} );

test( 'preserves falsey thrown values from work and cleanup', async () => {
 for ( const phase of [ 'work', 'cleanup' ] ) {
  const f = fixture();
  if ( phase === 'work' ) f.backend.submit = async () => { throw null; };
  else f.backend.close = async () => { throw null; };
  let rejected = false;
  try { await runGsaCheckpoints( { open: f.open, budgetsMs: [ 1 ], totalValues: 1000, maxBatches: 1, now: f.now } ); } catch ( value ) { rejected = true; assert.equal( value, null ); }
  assert.equal( rejected, true );
 }
} );
