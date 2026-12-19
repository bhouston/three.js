import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { encodeSharedEvent, runGuardedTransport } from './fast-shared-block-wire.mjs';
import { createSharedReceiver } from './fast-shared-block-receiver.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
import { verifyTransportSources } from './fast-shared-block-pins.mjs';
const block = proposedSharedDeviceSchedule()[ 0 ], adapter = { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false };
function result() { const t = block.budgetMs * 0.8; return { budgetMs: block.budgetMs, thresholdMs: t, acceptedMs: block.budgetMs, late: false, checkpoints: [ { step: 0, completedMs: t } ], result: { step: 0, completedMs: t, values: new Float32Array( 128 * 128 * 32 ) }, timings: { setupMs: 0, firstSnapshotMs: 0, cleanupMs: 0 } }; }
function outcome( i ) { return { initializer: block.arms[ i ], position: i, status: 'accepted', result: result() }; }
test( 'canonical encoded volumes and complete terminal lifecycle round-trip', async () => {
 const events = [], receive = createSharedReceiver( { blockId: block.block, persist: async e => events.push( e ) } );
 await receive( { type: 'block-start', block, acquisitionMs: 0, adapter } ); const outcomes = [];
 for ( let i = 0; i < 3; i ++ ) { await receive( { type: 'arm-start', block: block.block, initializer: block.arms[ i ], position: i } ); const o = outcome( i ); outcomes.push( o ); await receive( encodeSharedEvent( { type: 'arm-result', block: block.block, outcome: o } ) ); }
 await assert.rejects( receive( { type: 'arm-start', block: block.block, position: 3 } ), /Invalid arm start/ );
 assert.equal( events.length, 7 );
 await receive( encodeSharedEvent( { type: 'block-end', summary: { block, outcomes, complete: true, failure: null, deviceLifetimeMs: 0 } } ) );
 assert.equal( events.length, 8 ); assert.ok( events[ 2 ].outcome.result.result.values instanceof Float32Array );
 await assert.rejects( receive( { type: 'block-end' } ), /Invalid block end/ );
} );
test( 'rejects tampering, reordered events, invalid floats and altered terminal summaries', async () => {
 const receive = createSharedReceiver( { blockId: block.block, persist: async () => {} } );
 await assert.rejects( receive( { type: 'arm-start' } ), /Invalid arm start/ );
 await receive( { type: 'block-start', block, acquisitionMs: 0, adapter } ); await receive( { type: 'arm-start', block: block.block, initializer: block.arms[ 0 ], position: 0 } );
 const o = outcome( 0 ), wire = encodeSharedEvent( { type: 'arm-result', block: block.block, outcome: o } );
 const bad = outcome( 0 ); bad.result.result.values[ 0 ] = NaN; const invalid = encodeSharedEvent( { type: 'arm-result', block: block.block, outcome: bad } );
 await assert.rejects( receive( invalid ), /Invalid accepted sample|encoding/ );
 await receive( wire );
 const remaining = block.arms.slice( 1 ).map( ( initializer, j ) => ( { initializer, position: j + 1, status: 'unattempted' } ) );
 const altered = encodeSharedEvent( { type: 'block-end', summary: { block, outcomes: [ o, ...remaining ], complete: false, failure: 'failure', deviceLifetimeMs: 0 } } ); altered.summary.outcomes[ 0 ].status = 'late';
 await assert.rejects( receive( altered ), /Summary differs/ );
} );
test( 'quality entry remains guarded and transport pins match', async () => {
 await assert.rejects( runGuardedTransport( {}, async () => {} ), /not frozen/ ); await verifyTransportSources( dirname( fileURLToPath( import.meta.url ) ) );
} );
import { runBlockCore } from './fast-shared-budget-control.mjs';
import { createSharedBlockSink } from './fast-shared-budget-sink.mjs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test( 'mocked browser-to-host block persists failure and missing arms', async () => {
 const root = await mkdtemp( join( tmpdir(), 'shared-wire-' ) ), directory = join( root, 'events' );
 const sink = await createSharedBlockSink( { directory, sourceDirectory: dirname( fileURLToPath( import.meta.url ) ), recordType: 'fixed-work-synthetic-clock', conditions: 'synthetic only' } );
 const receive = createSharedReceiver( { blockId: block.block, persist: sink } ); let i = 0, destroys = 0;
 const device = { destroy: () => { destroys ++; } }, monitorFactory = () => ( { start() {}, check() {}, finish: async () => {} } );
 const summary = await runBlockCore( { block, acquire: async () => ( { device, adapter: { info: adapter } } ), factory() {}, monitorFactory, now: () => 0, emit: e => receive( encodeSharedEvent( e ) ), arm: async () => { if ( i ++ ) throw new Error( 'mock failure' ); return result(); } } );
 assert.equal( summary.complete, false ); assert.equal( destroys, 1 ); assert.deepEqual( summary.outcomes.map( o => o.status ), [ 'accepted', 'failed', 'unattempted' ] );
 const final = JSON.parse( await readFile( join( directory, 'event-05.json' ), 'utf8' ) ); assert.equal( final.type, 'block-end' ); assert.equal( final.summary.complete, false );
 const provenance = JSON.parse( await readFile( join( directory, 'provenance.json' ), 'utf8' ) );
 assert.equal( provenance.recordType, 'fixed-work-synthetic-clock' ); assert.equal( provenance.syntheticClock, true ); assert.equal( provenance.qualityEligible, false );
 assert.deepEqual( final.provenance, { schema: 'fast-shared-block-provenance-v1', recordType: 'fixed-work-synthetic-clock', syntheticClock: true, qualityEligible: false } );
} );
test( 'sink requires provenance and rejects a fourth arm before persisting it', async () => {
 const root = await mkdtemp( join( tmpdir(), 'shared-sink-limit-' ) ), sourceDirectory = dirname( fileURLToPath( import.meta.url ) );
 await assert.rejects( createSharedBlockSink( { directory: join( root, 'missing' ), sourceDirectory, conditions: 'test' } ), /record type/ );
 const sink = await createSharedBlockSink( { directory: join( root, 'valid' ), sourceDirectory, conditions: 'test', recordType: 'fixed-work-synthetic-clock' } );
 await sink( { type: 'block-start', block } );
 for ( let i = 0; i < 3; i ++ ) {
  await sink( { type: 'arm-start', block: block.block, position: i, initializer: block.arms[ i ] } );
  await sink( { type: 'arm-result', block: block.block, outcome: { position: i, initializer: block.arms[ i ] } } );
 }
 await assert.rejects( sink( { type: 'arm-start', block: block.block, position: 3 } ), /Unexpected arm start/ );
 await assert.rejects( readFile( join( root, 'valid', 'event-07.json' ) ), /ENOENT/ );
} );
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { writeFile } from 'node:fs/promises';
test( 'bounded supervisor persists inbox stop before child launch', { skip: process.platform !== 'win32' }, async () => {
 const root = await mkdtemp( join( tmpdir(), 'shared-supervisor-inbox-' ) ), inbox = join( root, 'inbox.json' ), output = join( root, 'out' ), config = join( root, 'config.json' );
 await writeFile( inbox, JSON.stringify( { comments: [ {} ] } ) ); await writeFile( config, JSON.stringify( { chrome: 'unused', puppeteer: 'unused', output, conditions: 'test', block: 0, steps: 0, timeoutMs: 1000, inbox } ) );
 const child = spawnSync( process.execPath, [ fileURLToPath( new URL( './fast-shared-block-supervisor.mjs', import.meta.url ) ), config ], { encoding: 'utf8', timeout: 10000 } );
 assert.equal( child.status, 1, child.stderr ); const outcome = JSON.parse( await readFile( join( output, 'outcome.json' ), 'utf8' ) ); assert.match( outcome.precheckFailure, /Pending swarm comment/ );
} );
test( 'supervisor rejects a timeout above nine minutes', () => {
 const root = mkdtempSync( join( tmpdir(), 'shared-timeout-' ) ), config = join( root, 'config.json' );
 writeFileSync( config, JSON.stringify( { chrome: 'unused', puppeteer: 'unused', output: join( root, 'out' ), conditions: 'test', block: 0, steps: 0, timeoutMs: 540001 } ) );
 const child = spawnSync( process.execPath, [ fileURLToPath( new URL( './fast-shared-block-supervisor.mjs', import.meta.url ) ), config ], { encoding: 'utf8', timeout: 10000 } );
 assert.notEqual( child.status, 0 ); assert.match( child.stderr, /Invalid fixed-work supervisor configuration/ );
} );
import { mkdtempSync, writeFileSync } from 'node:fs';
