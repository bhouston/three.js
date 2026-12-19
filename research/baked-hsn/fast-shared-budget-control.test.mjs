import test from 'node:test';
import assert from 'node:assert/strict';
import { runSharedArm, runBlockCore, runPreparedSharedBlock } from './fast-shared-budget-control.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
const adapter = { info: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false } };
const volume = () => new Float32Array( 128 * 128 * 32 );
function harness( setup, snapshot, cleanup ) {
 let time = 0, closed = 0, step = 0;
 const device = { queue: { onSubmittedWorkDone: async () => { time ++; } } };
 const openSession = async () => { time += setup; return { device, advance: async () => { time ++; step ++; }, snapshot: async () => { time += snapshot; return { step, values: volume() }; }, close: async () => { time += cleanup; closed ++; } }; };
 return { device, openSession, now: () => time, closed: () => closed };
}
test( 'acceptance clock includes setup, both snapshot drains and cleanup at exact deadline', async () => {
 const h = harness( 2, 4, 1 ), result = await runSharedArm( { ...h, adapter, initializer: 'hsn', root: 1, budgetMs: 10, factory: () => {} } );
 assert.equal( result.checkpoints[ 0 ].completedMs, 8 ); assert.equal( result.acceptedMs, 10 ); assert.equal( result.late, false );
 assert.deepEqual( result.timings, { setupMs: 2, firstSnapshotMs: 4, cleanupMs: 1 } ); assert.equal( h.closed(), 1 );
} );
test( 'late initial checkpoint is never accepted and cleanup still runs', async () => {
 const h = harness( 12, 4, 1 ), result = await runSharedArm( { ...h, adapter, initializer: 'white', root: 1, budgetMs: 10, factory: () => {} } );
 assert.equal( result.late, true ); assert.equal( result.result, null ); assert.equal( result.checkpoints.length, 1 ); assert.equal( h.closed(), 1 );
} );
test( 'clock error after allocation still closes acquired optimizer', async () => {
 const h = harness( 2, 4, 1 ); let reads = 0;
 await assert.rejects( runSharedArm( { ...h, now: () => ++ reads === 3 ? NaN : 0, adapter, initializer: 'hsn', root: 1, budgetMs: 10, factory: () => {} } ), /clock/ );
 assert.equal( h.closed(), 1 );
} );
function fakeResult( budgetMs, late ) {
 const completedMs = budgetMs * 0.8;
 return { budgetMs, thresholdMs: completedMs, acceptedMs: late ? budgetMs + 1 : budgetMs, late, checkpoints: [ { step: 0, completedMs } ], result: late ? null : { step: 0, completedMs, values: volume() }, timings: { setupMs: 0, firstSnapshotMs: 0, cleanupMs: 0 } };
}
function blockMocks() {
 const block = proposedSharedDeviceSchedule()[ 0 ], events = []; let destroys = 0;
 const device = { destroy: () => { destroys ++; } }, monitor = { start() {}, check() {}, async finish() {} };
 return { block, events, device, acquire: async () => ( { device, adapter } ), emit: async e => events.push( e ), factory() {}, monitorFactory: () => monitor, now: () => 0, destroys: () => destroys };
}
test( 'block executes registered order, keeps late outcomes and disposes the one device', async () => {
 const h = blockMocks(), calls = [];
 const result = await runBlockCore( { ...h, arm: async ( { initializer, budgetMs, device } ) => { assert.equal( device, h.device ); calls.push( initializer ); return fakeResult( budgetMs, true ); } } );
 assert.deepEqual( calls, h.block.arms ); assert.equal( result.complete, true ); assert.deepEqual( result.outcomes.map( x => x.status ), [ 'late', 'late', 'late' ] ); assert.equal( h.destroys(), 1 );
} );
test( 'failure stops block, retains missing outcomes and always destroys device', async () => {
 const h = blockMocks(); let count = 0;
 const result = await runBlockCore( { ...h, arm: async ( { budgetMs } ) => { if ( ++ count === 2 ) throw new Error( 'broken' ); return fakeResult( budgetMs, false ); } } );
 assert.equal( result.complete, false ); assert.deepEqual( result.outcomes.map( x => x.status ), [ 'accepted', 'failed', 'unattempted' ] ); assert.equal( h.destroys(), 1 );
} );
test( 'monitor failure invalidates block and study guard prevents acquisition', async () => {
 const h = blockMocks(); h.monitorFactory = () => ( { start() {}, check() {}, async finish() { throw new Error( 'loss' ); } } );
 const result = await runBlockCore( { ...h, arm: async ( { budgetMs } ) => fakeResult( budgetMs, false ) } );
 assert.equal( result.complete, false ); assert.match( result.failure, /loss/ ); assert.equal( h.destroys(), 1 );
 await assert.rejects( runPreparedSharedBlock( h ), /not frozen/ );
} );
import { verifyBudgetSources, BUDGET_SOURCE_PINS } from './fast-shared-budget-pins.mjs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
test( 'all reviewed shared-budget source pins match', async () => {
 const pins = await verifyBudgetSources( dirname( fileURLToPath( import.meta.url ) ) ); assert.ok( Object.keys( pins ).length >= 10 ); assert.equal( pins, BUDGET_SOURCE_PINS );
} );
test( 'malformed checkpoints and retained late snapshots fail closed', async () => {
 const h = blockMocks(), invalid = fakeResult( h.block.budgetMs, true ); invalid.result = { values: volume() };
 const result = await runBlockCore( { ...h, arm: async () => invalid } );
 assert.equal( result.complete, false ); assert.deepEqual( result.outcomes.map( x => x.status ), [ 'failed', 'unattempted', 'unattempted' ] ); assert.equal( h.destroys(), 1 );
} );
import { createSharedBlockSink } from './fast-shared-budget-sink.mjs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test( 'durable sink preserves block events and accepted volume, rejects out of order', async () => {
 const root = await mkdtemp( join( tmpdir(), 'shared-budget-' ) ), sink = await createSharedBlockSink( { directory: join( root, 'block' ), sourceDirectory: dirname( fileURLToPath( import.meta.url ) ), recordType: 'fixed-work-synthetic-clock', conditions: 'test' } );
 const h = blockMocks(), result = await runBlockCore( { ...h, emit: sink, arm: async ( { budgetMs } ) => fakeResult( budgetMs, false ) } );
 assert.equal( result.complete, true ); const event = JSON.parse( await readFile( join( root, 'block', 'event-02.json' ), 'utf8' ) );
 assert.equal( event.outcome.result.result.volume.filename, 'volume-00.f32le' ); assert.equal( ( await readFile( join( root, 'block', 'volume-00.f32le' ) ) ).length, 128 * 128 * 32 * 4 );
 await assert.rejects( sink( { type: 'arm-start', block: h.block.block, position: 0 } ), /Unexpected/ );
} );
test( 'setup failure is durably recorded even before block start', async () => {
 const root = await mkdtemp( join( tmpdir(), 'shared-budget-' ) ), sink = await createSharedBlockSink( { directory: join( root, 'block' ), sourceDirectory: dirname( fileURLToPath( import.meta.url ) ), recordType: 'fixed-work-synthetic-clock', conditions: 'test' } );
 const h = blockMocks(), result = await runBlockCore( { ...h, emit: sink, acquire: async () => { throw new Error( 'no adapter' ); } } );
 assert.equal( result.complete, false ); assert.deepEqual( result.outcomes.map( x => x.status ), [ 'unattempted', 'unattempted', 'unattempted' ] );
 const event = JSON.parse( await readFile( join( root, 'block', 'event-00.json' ), 'utf8' ) ); assert.equal( event.type, 'block-end' ); assert.match( event.summary.failure, /no adapter/ );
} );
