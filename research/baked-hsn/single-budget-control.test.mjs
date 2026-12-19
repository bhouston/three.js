import test from 'node:test';
import assert from 'node:assert/strict';
import { runSingleBudget } from './single-budget-control.mjs';

function harness( { start = 0, init = 1, advance = 2, read = 1, close = 1, fail = '', shared = false } = {} ) {
 let time = start, step = 0, closes = 0, drains = 0;
 const values = new Float32Array( shared ? new SharedArrayBuffer( 128 * 128 * 32 * 4 ) : new ArrayBuffer( 128 * 128 * 32 * 4 ) );
 const backend = { queue: { onSubmittedWorkDone: async () => { drains ++; } },
  advance: async () => { time += advance; step ++; values[ 0 ] = step / 10; if ( fail === 'advance' ) throw new Error( 'advance' ); },
  snapshot: async () => { time += read; if ( fail === 'snapshot' ) throw new Error( 'snapshot' ); return { values, step }; },
  close: async () => { closes ++; time += close; values[ 0 ] = 0.99; if ( fail === 'close' ) throw new Error( 'close' ); }
 };
 return { options: { budgetMs: 10, now: () => time, open: async register => { register( backend ); time += init; if ( fail === 'open' ) throw new Error( 'open' ); return backend; } }, get closes() { return closes; }, get drains() { return drains; } };
}

test( 'threshold crossing and cleanup precede acceptance; copied bytes remain immutable', async () => {
 const h = harness();
 const result = await runSingleBudget( h.options );
 assert.deepEqual( result.checkpoints, [ { step: 0, completedMs: 2 }, { step: 1, completedMs: 5 }, { step: 2, completedMs: 8 } ] );
 assert.equal( result.acceptedMs, 9 );
 assert.equal( result.result.step, 2 );
 assert.ok( Math.abs( result.result.values[ 0 ] - 0.2 ) < 1e-6 );
 assert.equal( h.closes, 1 );
 assert.equal( h.drains, 7 );
} );

test( 'finalization at deadline accepted and late finalization is null', async () => {
 const exact = await runSingleBudget( harness( { close: 2 } ).options );
 assert.equal( exact.acceptedMs, 10 ); assert.ok( exact.result );
 const late = await runSingleBudget( harness( { close: 3 } ).options );
 assert.equal( late.acceptedMs, 11 ); assert.equal( late.result, null ); assert.equal( late.late, true );
} );

test( 'initialization beyond threshold still takes only the initial snapshot', async () => {
 const result = await runSingleBudget( harness( { init: 9, close: 1 } ).options );
 assert.deepEqual( result.checkpoints, [ { step: 0, completedMs: 10 } ] );
 assert.equal( result.result, null );
} );

test( 'setup and operation failures close registered resources', async () => {
 for ( const fail of [ 'open', 'advance', 'snapshot', 'close' ] ) {
  const h = harness( { fail } ); await assert.rejects( runSingleBudget( h.options ), new RegExp( fail ) ); assert.equal( h.closes, 1 );
 }
} );

test( 'rejects shared memory, reversed clocks and invalid budgets', async () => {
 const h = harness( { shared: true } ); await assert.rejects( runSingleBudget( h.options ), /backing store/ ); assert.equal( h.closes, 1 );
 const backwards = harness(); let count = 0; backwards.options.now = () => count ++ === 0 ? 10 : 0;
 await assert.rejects( runSingleBudget( backwards.options ), /clock/ ); assert.equal( backwards.closes, 1 );
 await assert.rejects( runSingleBudget( { ...h.options, budgetMs: 5 } ), /Invalid single-budget/ );
} );

test( 'step limit fails instead of accepting an early result', async () => {
 const h = harness(); h.options.maxSteps = 1;
 await assert.rejects( runSingleBudget( h.options ), /Step limit/ ); assert.equal( h.closes, 1 );
} );

test( 'rejects nonfinite and out-of-range values and preserves cleanup', async () => {
 for ( const value of [ NaN, Infinity, - 0.1, 1 ] ) {
  const h = harness();
  const original = h.options.open;
  h.options.open = async register => original( backend => {
   const snapshot = backend.snapshot;
   backend.snapshot = async () => { const state = await snapshot(); state.values[ 0 ] = value; return state; };
   register( backend );
  } );
  await assert.rejects( runSingleBudget( h.options ), /snapshot value/ ); assert.equal( h.closes, 1 );
 }
} );

test( 'drain failure still attempts close; combined failures preserve both errors', async () => {
 const h = harness( { fail: 'close' } );
 const original = h.options.open;
 h.options.open = async register => original( backend => {
  backend.queue.onSubmittedWorkDone = async () => { throw new Error( 'drain' ); };
  register( backend );
 } );
 await assert.rejects( runSingleBudget( h.options ), error => error instanceof AggregateError && error.errors.length === 2 );
 assert.equal( h.closes, 1 );
} );
