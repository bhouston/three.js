import process from 'node:process';
import { mkdir, open, writeFile, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STUDY_ENABLED, EXPECTED_DESIGN, FROZEN_MANIFEST_SHA256, checkManifest, verifyControlSources, checkIdentity, bindWorkerArtifact } from './phase3-development-contract.mjs';
import { invokeBounded } from './phase3-development-bounded.mjs';

const [ chrome, puppeteerPath, manifest, sizeText, seedText, passesText, repText, outDir, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteerPath || ! manifest || ! /^(64|128)$/.test( sizeText || '' ) || ! /^[1-4]$/.test( seedText || '' ) || ! /^(0|1|4|16)$/.test( passesText || '' ) || ! /^[1-3]$/.test( repText || '' ) || ! outDir || extra.length ) throw new Error( 'Usage: node phase3-development-supervisor.mjs CHROME PUPPETEER FROZEN_MANIFEST SIZE SEED PASSES REP NEW_DIRECTORY' );
const identity = checkIdentity( Number( sizeText ), Number( seedText ), Number( passesText ), Number( repText ) );
if ( ! STUDY_ENABLED ) throw new Error( 'Phase 3 study is not frozen; supervisor disabled.' );
const frozen = checkManifest( await readFile( manifest ), FROZEN_MANIFEST_SHA256 );
await verifyControlSources( frozen, dirname( fileURLToPath( import.meta.url ) ) );
await mkdir( outDir );
const stdout = await open( join( outDir, 'stdout.log' ), 'wx' ), stderr = await open( join( outDir, 'stderr.log' ), 'wx' );
let outcome, workerSha256 = null;
try {
 const worker = resolve( dirname( fileURLToPath( import.meta.url ) ), 'phase3-development-worker.mjs' );
 const args = [ worker, chrome, puppeteerPath, manifest, sizeText, seedText, passesText, repText, join( outDir, 'worker.json' ) ];
 outcome = await invokeBounded( process.execPath, args, { stdoutFd: stdout.fd, stderrFd: stderr.fd, timeoutMs: EXPECTED_DESIGN.timeoutMs } );
} finally { await stdout.close(); await stderr.close(); }
if ( outcome.exitCode === 0 && ! outcome.signal && ! outcome.timedOut && ! outcome.spawnError && ! outcome.killError && ! outcome.closeUnconfirmed ) {
 try {
  const workerBytes = await readFile( join( outDir, 'worker.json' ) );
  workerSha256 = bindWorkerArtifact( workerBytes, identity, FROZEN_MANIFEST_SHA256 );
 } catch ( error ) { outcome.validationError = String( error.stack || error ); }
}
await writeFile( join( outDir, 'supervisor.json' ), JSON.stringify( { identity, timeoutMs: EXPECTED_DESIGN.timeoutMs, outcome, workerSha256, caution: 'After timeout or termination failure, verify all descendant processes and GPU work are stopped before any later run.' }, null, 2 ) + '\n', { flag: 'wx' } );
if ( outcome.exitCode !== 0 || outcome.signal || outcome.timedOut || outcome.spawnError || outcome.killError || outcome.closeUnconfirmed || outcome.validationError ) throw new Error( 'Worker failed or timed out; inspect preserved output and verify GPU idleness.' );
