import process from 'node:process';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { invokeBounded } from './phase3-development-bounded.mjs';
const [ chrome, puppeteer, size, seed, directory, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteer || ! /^(64|128)$/.test( size || '' ) || ! /^[1-4]$/.test( seed || '' ) || ! directory || extra.length ) throw new Error( 'Expected CHROME PUPPETEER SIZE SEED NEW_DIRECTORY.' );
await mkdir( directory );
const stdout = await open( join( directory, 'stdout.log' ), 'wx' ), stderr = await open( join( directory, 'stderr.log' ), 'wx' ); let outcome;
try {
 const worker = resolve( dirname( fileURLToPath( import.meta.url ) ), 'phase3-compact-preflight-worker.mjs' );
 outcome = await invokeBounded( process.execPath, [ worker, chrome, puppeteer, size, seed, join( directory, 'worker.json' ) ], { stdoutFd: stdout.fd, stderrFd: stderr.fd, timeoutMs: 540000 } );
} finally { await stdout.close(); await stderr.close(); }
if ( outcome.exitCode === 0 && ! outcome.signal && ! outcome.timedOut && ! outcome.spawnError && ! outcome.killError && ! outcome.closeUnconfirmed ) {
 try { const report = JSON.parse( await readFile( join( directory, 'worker.json' ), 'utf8' ) ); if ( report.status !== 'complete' || report.result?.size !== Number( size ) || report.result?.seed !== Number( seed ) || report.result?.checks?.color?.exactTrace !== true || report.result?.checks?.compact?.exactTrace !== true || report.result?.checks?.color?.exactPhases !== true || report.result?.checks?.compact?.exactPhases !== true || report.result?.checks?.compact?.replays?.length !== 2 ) throw new Error( 'Worker validation missing.' ); }
 catch ( error ) { outcome.validationError = String( error.stack || error ); }
}
await writeFile( join( directory, 'supervisor.json' ), JSON.stringify( { size: Number( size ), seed: Number( seed ), timeoutMs: 540000, outcome, caution: 'After timeout or termination failure, verify GPU work and descendant processes are stopped before another run.' }, null, 2 ) + '\n', { flag: 'wx' } );
if ( outcome.exitCode !== 0 || outcome.signal || outcome.timedOut || outcome.spawnError || outcome.killError || outcome.closeUnconfirmed || outcome.validationError ) throw new Error( 'Worker failed or timed out; inspect preserved output and verify GPU idleness.' );
