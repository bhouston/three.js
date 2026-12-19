import process from 'node:process';
import { mkdir, open, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { invokeBounded } from './phase3-development-bounded.mjs';
const [ chrome, puppeteer, output, ...extra ] = process.argv.slice( 2 );
if ( ! chrome || ! puppeteer || ! output || extra.length ) throw new Error( 'Usage: node phase3-epsilon-preflight-bounded.mjs CHROME PUPPETEER NEW_DIRECTORY' );
await mkdir( output );
const stdout = await open( join( output, 'stdout.log' ), 'wx' ), stderr = await open( join( output, 'stderr.log' ), 'wx' );
let outcome;
try {
 const worker = resolve( dirname( fileURLToPath( import.meta.url ) ), 'phase3-epsilon-preflight.mjs' );
 outcome = await invokeBounded( process.execPath, [ worker, chrome, puppeteer, join( output, 'report.json' ) ], { stdoutFd: stdout.fd, stderrFd: stderr.fd, timeoutMs: 570000 } );
} finally { await stdout.close(); await stderr.close(); }
await writeFile( join( output, 'outcome.json' ), JSON.stringify( { timeoutMs: 570000, outcome, caution: 'After failure or timeout verify all descendants and GPU work stopped before another run.' }, null, 2 ) + '\n', { flag: 'wx' } );
if ( outcome.exitCode !== 0 || outcome.signal || outcome.timedOut || outcome.spawnError || outcome.killError || outcome.closeUnconfirmed ) throw new Error( 'Preflight failed or timed out; inspect evidence and verify GPU idleness.' );
