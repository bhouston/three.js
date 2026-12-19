import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planBuffers } from './phase3-full-schedule-contract.mjs';
import { checkIdentity, checkManifest, EXPECTED_DESIGN, hash, verifyControlSources } from './phase3-development-contract.mjs';
import { validateDevelopmentResult } from './phase3-development-validation.mjs';
import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';

// This module provides a reviewable import primitive only. There is no study CLI.
const MODULE_DIRECTORY = dirname( fileURLToPath( import.meta.url ) );
const WORKER_PAGE = '<!doctype html><meta charset="utf-8"><script type="module">import { runFullSchedulePreflight } from "./phase3-full-preflight-browser.mjs"; window.runCase=runFullSchedulePreflight; window.__ready=true;</script>';
function encodeU32LE( values ) {
 const bytes = Buffer.alloc( values.length * 4 );
 values.forEach( ( value, i ) => bytes.writeUInt32LE( value, i * 4 ) );
 return bytes;
}

/** Verify current frozen sources, supervisor and worker; independently replay before reconstructing masks.
 * expectedManifestHash is a trusted preregistered value, never taken from the artifact itself.
 * Returned byte buffers are evaluator inputs, not GPU texture readbacks or measured timing results.
 */
export async function importPhase3Artifact( { manifestBytes, expectedManifestHash, supervisorBytes, workerBytes, sourceDirectory } ) {
 if ( ! Buffer.isBuffer( manifestBytes ) || ! Buffer.isBuffer( supervisorBytes ) || ! Buffer.isBuffer( workerBytes ) || ( sourceDirectory !== undefined && resolve( sourceDirectory ) !== resolve( MODULE_DIRECTORY ) ) ) throw new TypeError( 'Expected artifact bytes and the executing module source directory.' );
 sourceDirectory = MODULE_DIRECTORY;
 const manifest = checkManifest( manifestBytes, expectedManifestHash );
 await verifyControlSources( manifest, sourceDirectory );
 for ( const [ name, expected ] of Object.entries( manifest.sources ) ) {
  const source = ( await readFile( resolve( sourceDirectory, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( hash( source ) !== expected ) throw new Error( `Frozen source changed: ${ name }` );
 }
 const supervisor = JSON.parse( supervisorBytes.toString( 'utf8' ) ), worker = JSON.parse( workerBytes.toString( 'utf8' ) );
 const id = worker?.identity;
 if ( ! id ) throw new Error( 'Worker identity missing.' );
 const identity = checkIdentity( id.size, id.seed, id.passes, id.repetition );
 if ( JSON.stringify( id ) !== JSON.stringify( identity ) || JSON.stringify( supervisor.identity ) !== JSON.stringify( identity ) ) throw new Error( 'Artifact identity mismatch.' );
 if ( supervisor.workerSha256 !== hash( workerBytes ) ) throw new Error( 'Supervisor does not bind the worker artifact bytes.' );
 const outcome = supervisor.outcome;
 if ( supervisor.timeoutMs !== EXPECTED_DESIGN.timeoutMs || ! outcome || outcome.exitCode !== 0 || outcome.signal !== null || outcome.timedOut !== false || outcome.spawnError !== null || outcome.killError !== null || outcome.closeUnconfirmed !== false || Object.hasOwn( outcome, 'validationError' ) || worker.status !== 'complete' || Object.hasOwn( worker, 'failure' ) || worker.scope !== 'Phase 3 development artifact; CPU replay and invariants, not FAST parity or production bake timing' || ! Number.isFinite( worker.workerWallMsBeforeReport ) || worker.workerWallMsBeforeReport < 0 || supervisor.caution !== 'After timeout or termination failure, verify all descendant processes and GPU work are stopped before any later run.' ) throw new Error( 'Supervisor or worker did not complete cleanly.' );
 if ( worker.details?.manifestSha256 !== expectedManifestHash || JSON.stringify( worker.details.sourcePins ) !== JSON.stringify( manifest.sources ) || worker.validation?.replayPassed !== true || worker.validation?.colorAuditPassed !== true ) throw new Error( 'Missing frozen provenance or validation evidence.' );
 const raw = worker.raw, adapter = raw?.adapter;
 const workerSource = await readFile( resolve( sourceDirectory, 'phase3-development-worker.mjs' ) );
 if ( worker.details?.runnerSha256 !== hash( workerSource ) || worker.details?.pageSha256 !== hash( WORKER_PAGE ) || typeof worker.details?.browser !== 'string' || ! worker.details.browser.trim() || JSON.stringify( raw?.limits ) !== JSON.stringify( worker.details?.limits ) ) throw new Error( 'Invalid runner, page, browser or device limits provenance.' );
 planBuffers( raw?.config, raw?.limits );
 if ( raw?.requestCount !== 1 || raw?.destroyCount !== 1 || ! adapter || adapter.isFallbackAdapter !== false || adapter.vendor !== EXPECTED_DESIGN.adapterVendor || adapter.architecture !== EXPECTED_DESIGN.adapterArchitecture || /swiftshader|llvmpipe|lavapipe/i.test( [ adapter.vendor, adapter.architecture, adapter.device, adapter.description ].join( ' ' ) ) || JSON.stringify( worker.details.adapter ) !== JSON.stringify( adapter ) ) throw new Error( 'Invalid adapter or lifecycle evidence.' );
 const validation = validateDevelopmentResult( raw, identity );
 if ( JSON.stringify( validation ) !== JSON.stringify( worker.validation ) ) throw new Error( 'Recorded validation differs from independent replay.' );
 const before = createPhaseMask( identity.size, identity.seed ), after = createPhaseMask( identity.size, identity.seed );
 after.phases.set( raw.finalPhases );
 const initial = encodeU32LE( materializePhaseMask( before, 0, identity.step ) );
 const final = encodeU32LE( materializePhaseMask( after, 0, identity.step ) );
 return { record: { schema: 'phase3-import-v1', identity, summaryRepetition: identity.repetition - 1, manifestSha256: expectedManifestHash, supervisorSha256: hash( supervisorBytes ), workerSha256: hash( workerBytes ), initialSha256: hash( initial ), finalSha256: hash( final ), maskEncoding: 'uint32-le-row-major-frame-0', validation, scope: 'CPU-reconstructed masks; hashes bind supplied bytes, not their authenticity. No GPU texture readback, elapsed time, quality or parity claim.' }, initial, final };
}
