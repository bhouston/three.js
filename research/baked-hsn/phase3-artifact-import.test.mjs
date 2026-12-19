import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { URL, fileURLToPath } from 'node:url';
import { importPhase3Artifact } from './phase3-artifact-import.mjs';
import { checkIdentity, hash } from './phase3-development-contract.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { validateDevelopmentResult } from './phase3-development-validation.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

const directory = fileURLToPath( new URL( '.', import.meta.url ) );
const bytes = value => Buffer.from( JSON.stringify( value ) );
async function fixture() {
 const doc = JSON.parse( await readFile( new URL( './phase3-development-freeze-draft.json', import.meta.url ), 'utf8' ) );
 doc.status = 'frozen'; doc.freezeDecision = 'Synthetic test only; not an actual freeze.';
 const manifestBytes = bytes( doc ), identity = checkIdentity( 64, 1, 0, 3 );
 const adapter = { vendor: 'nvidia', architecture: 'pascal', device: '', description: '', isFallbackAdapter: false };
 const limits = { maxBufferSize: 10485760, maxStorageBufferBindingSize: 10485760, maxUniformBufferBindingSize: 65536, maxDynamicUniformBuffersPerPipelineLayout: 8, minUniformBufferOffsetAlignment: 256 };
 const raw = { limits, config: fullScheduleOptions( identity.size, identity.seed, identity.epsilon, identity.passes, identity.step ), trace: [], finalPhases: Array.from( createPhaseMask( 64, 1 ).phases ), adapter, requestCount: 1, destroyCount: 1 };
 const worker = { status: 'complete', scope: 'Phase 3 development artifact; CPU replay and invariants, not FAST parity or production bake timing', workerWallMsBeforeReport: 1, identity, raw, details: { adapter, limits, sourcePins: doc.sources, manifestSha256: hash( manifestBytes ), runnerSha256: hash( await readFile( new URL( './phase3-development-worker.mjs', import.meta.url ) ) ), pageSha256: hash( '<!doctype html><meta charset="utf-8"><script type="module">import { runFullSchedulePreflight } from "./phase3-full-preflight-browser.mjs"; window.runCase=runFullSchedulePreflight; window.__ready=true;</script>' ), browser: 'Synthetic browser' }, validation: validateDevelopmentResult( raw, identity ) };
 const supervisor = { caution: 'After timeout or termination failure, verify all descendant processes and GPU work are stopped before any later run.', identity, timeoutMs: doc.design.timeoutMs, outcome: { exitCode: 0, signal: null, timedOut: false, spawnError: null, killError: null, closeUnconfirmed: false } };
 return { manifestBytes, expectedManifestHash: hash( manifestBytes ), sourceDirectory: directory, worker, supervisor };
}
const call = f => { const workerBytes = bytes( f.worker ); return importPhase3Artifact( { ...f, workerBytes, supervisorBytes: bytes( { ...f.supervisor, workerSha256: f.supervisor.workerSha256 ?? hash( workerBytes ) } ) } ); };

test( 'synthetic zero-pass artifact verifies, replays and exports paired LE masks with repetition mapping', async () => {
 const f = await fixture(), result = await call( f );
 assert.equal( result.record.summaryRepetition, 2 ); assert.equal( result.initial.length, 64 * 64 * 4 );
 assert.deepEqual( result.initial, result.final ); assert.equal( hash( result.final ), result.record.finalSha256 );
 assert.equal( result.record.workerSha256, hash( bytes( f.worker ) ) );
} );

test( 'reject untrusted digest, corrupted phase, mismatched identity, failed process and hardware', async () => {
 let f = await fixture(); await assert.rejects( call( { ...f, expectedManifestHash: '0'.repeat( 64 ) } ), /hash/ );
 f = await fixture(); f.supervisor.workerSha256 = '0'.repeat( 64 ); await assert.rejects( call( f ), /bind/ );
 f = await fixture(); f.worker.raw.finalPhases[ 0 ] ^= 1; await assert.rejects( call( f ) );
 f = await fixture(); f.supervisor.identity.seed = 2; await assert.rejects( call( f ), /identity/ );
 f = await fixture(); f.worker.failure = null; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); f.supervisor.outcome.validationError = null; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); delete f.worker.scope; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); f.worker.workerWallMsBeforeReport = -1; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); delete f.supervisor.caution; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); f.supervisor.outcome.timedOut = true; await assert.rejects( call( f ), /cleanly/ );
 f = await fixture(); f.worker.raw.adapter.isFallbackAdapter = true; await assert.rejects( call( f ), /adapter/ );
 f = await fixture(); delete f.worker.details.runnerSha256; await assert.rejects( call( f ), /provenance/ );
 f = await fixture(); delete f.worker.raw.limits; await assert.rejects( call( f ), /provenance/ );
 f = await fixture(); await assert.rejects( call( { ...f, sourceDirectory: 'C:/elsewhere' } ), /executing module/ );
 f = await fixture(); delete f.worker.validation.colorAuditPassed; await assert.rejects( call( f ), /validation/ );
 f = await fixture(); f.worker.raw.trace.push( { delta: 0, accepted: false, affected: 0, status: 0 } ); await assert.rejects( call( f ) );
} );


test( 'synthetic nonzero trace is replayed and accepted swaps reconstruct final mask', async () => {
 const f = await fixture(), identity = checkIdentity( 64, 1, 1, 1 );
 const config = fullScheduleOptions( identity.size, identity.seed, identity.epsilon, identity.passes, identity.step );
 const mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pair of config.pairs ) {
  const local = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( local.delta ), accepted = delta < -config.epsilon;
  trace.push( { delta, affected: local.affectedPixels, status: 0, accepted } );
  if ( accepted ) swapTilePhases( mask, ...pair );
 }
 const raw = { ...f.worker.raw, config, trace, finalPhases: Array.from( mask.phases ) };
 f.worker.identity = identity; f.supervisor.identity = identity; f.worker.raw = raw;
 f.worker.validation = validateDevelopmentResult( raw, identity );
 const result = await call( f );
 assert.equal( result.record.summaryRepetition, 0 ); assert.equal( result.record.validation.accepted, trace.filter( row => row.accepted ).length );
 const damaged = trace.map( row => ( { ...row } ) ); damaged[ 0 ].status = 1; f.worker.raw.trace = damaged;
 await assert.rejects( call( f ) );
} );
