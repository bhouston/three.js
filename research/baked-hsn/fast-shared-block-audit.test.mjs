/* global structuredClone */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSyntheticBlockRecords, auditSavedSyntheticBlock } from './fast-shared-block-audit.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';
import { runBlockCore } from './fast-shared-budget-control.mjs';
import { createSharedBlockSink } from './fast-shared-budget-sink.mjs';
import { TRANSPORT_PINS } from './fast-shared-block-pins.mjs';
const here = dirname( fileURLToPath( import.meta.url ) ), sha = data => createHash( 'sha256' ).update( data ).digest( 'hex' );
const page = '<!doctype html><pre id="log"></pre><script type="module">import { runFixedBlockPreflight } from "./fast-shared-block-preflight-browser.mjs";window.runCase=runFixedBlockPreflight;window.__ready=true;</script>';
async function fixture() {
 const directory = join( await mkdtemp( join( tmpdir(), 'audit-block-' ) ), 'block' ), block = proposedSharedDeviceSchedule()[ 0 ], steps = 0;
 const sink = await createSharedBlockSink( { directory, sourceDirectory: here, conditions: 'FIXED-WORK SYNTHETIC-CLOCK ONLY: fixture', recordType: 'fixed-work-synthetic-clock' } );
 const adapter = { vendor: 'nvidia', architecture: 'pascal', device: '', description: '', isFallbackAdapter: false };
 const fixedWorkState = { step: 0, suppression: 8, intervalSwaps: 0 }, values = new Float32Array( 128 * 128 * 32 );
 const arm = async () => ( { budgetMs: 10, thresholdMs: 8, acceptedMs: 10, late: false, checkpoints: [ { step: 0, completedMs: 8 } ], result: { step: 0, completedMs: 8, values }, timings: { setupMs: 0, firstSnapshotMs: 0, cleanupMs: 0 }, fixedWorkState } );
 await runBlockCore( { block, acquire: async () => ( { device: { destroy() {} }, adapter: { info: adapter } } ), factory() {}, arm, now: () => 0, emit: sink, monitorFactory: () => ( { start() {}, check() {}, finish: async () => {} } ) } );
 const load = async n => JSON.parse( await readFile( join( directory, n ), 'utf8' ) );
 const events = await Promise.all( Array.from( { length: 8 }, ( _, i ) => load( `event-0${ i }.json` ) ) ), volumes = await Promise.all( Array.from( { length: 3 }, ( _, i ) => readFile( join( directory, `volume-0${ i }.f32le` ) ) ) );
 const references = Object.fromEntries( block.arms.map( initializer => [ initializer, { digest: 'a'.repeat( 64 ), expected: { sha256: sha( volumes[ 0 ] ), optimizerState: fixedWorkState, adapter } } ] ) );
 const generatedSha256 = 'b'.repeat( 64 ), result = { block, steps, scope: 'fixed-work synthetic-clock correctness only; not budget or quality', adapter, referenceDigests: Object.fromEntries( block.arms.map( x => [ x, references[ x ].digest ] ) ), generatedSha256, pageSha256: sha( page ), transportPins: TRANSPORT_PINS, browser: 'Synthetic fixture' };
 const report = { status: 'complete', result }, job = { exitCode: 0, timedOut: false }, outcome = { complete: true, outcome: job, report };
 const config = { block: block.block, steps, timeoutMs: 1000, chrome: 'chrome', puppeteer: 'puppeteer', output: dirname( directory ), conditions: 'fixture' };
 const spec = { timeoutMs: 1000, args: [ 'fast-shared-block-preflight.mjs', config.chrome, config.puppeteer, String( block.block ), String( steps ), directory, config.conditions ], result: join( config.output, 'job-result.json' ) }, identity = { config, spec }, jobSpec = structuredClone( spec );
 return { block, steps, identity, jobSpec, outcome, job, report, provenance: await load( 'provenance.json' ), events, volumes, references, generatedSha256 };
}
test( 'synthetic fixture exercises full replay and rejects event, volume, original and process tampering', async () => {
 let f = await fixture(); assert.equal( await checkSyntheticBlockRecords( f ), true );
 f = await fixture(); f.events[ 2 ].outcome.result.fixedWorkState.suppression = 7; await assert.rejects( checkSyntheticBlockRecords( f ), /reference/ );
 f = await fixture(); f.volumes[ 0 ][ 0 ] = 1; await assert.rejects( checkSyntheticBlockRecords( f ), /volume/ );
 f = await fixture(); f.references[ f.block.arms[ 0 ] ].expected.sha256 = '0'.repeat( 64 ); await assert.rejects( checkSyntheticBlockRecords( f ), /reference/ );
 f = await fixture(); f.outcome.complete = false; await assert.rejects( checkSyntheticBlockRecords( f ), /Supervisor/ );
 f = await fixture(); f.jobSpec.args[ 4 ] = '100'; await assert.rejects( checkSyntheticBlockRecords( f ), /specification/ );
 f = await fixture(); f.events[ 1 ].initializer = 'bad'; await assert.rejects( checkSyntheticBlockRecords( f ), /arm start/ );
 f = await fixture(); f.events[ 0 ].provenance.qualityEligible = true; await assert.rejects( checkSyntheticBlockRecords( f ), /provenance/ );
 f = await fixture(); f.events.pop(); await assert.rejects( checkSyntheticBlockRecords( f ), /Incomplete/ );
} );
test( 'public auditor requires actual saved artifacts and does not run the study', async () => {
 const dir = await mkdtemp( join( tmpdir(), 'missing-block-' ) ); await assert.rejects( auditSavedSyntheticBlock( dir ), /ENOENT/ );
} );
