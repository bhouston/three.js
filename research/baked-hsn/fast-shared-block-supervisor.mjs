import fs from 'node:fs';
import process from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setInterval, clearInterval } from 'node:timers';
import { invokeJob, hasComments, checkSources } from './fast-shared-supervisor.mjs';
import { verifyTransportSources } from './fast-shared-block-pins.mjs';

const [ configFile, ...extra ] = process.argv.slice( 2 );
if ( process.platform !== 'win32' || ! configFile || extra.length ) throw new Error( 'Windows only: node fast-shared-block-supervisor.mjs CONFIG.json' );
const config = JSON.parse( fs.readFileSync( configFile, 'utf8' ) ), here = path.dirname( fileURLToPath( import.meta.url ) );
if ( ! [ config.chrome, config.puppeteer, config.output, config.conditions ].every( x => typeof x === 'string' && x.trim() ) || ! Number.isInteger( config.block ) || config.block < 0 || config.block > 47 || ! [ 0, 2, 100 ].includes( config.steps ) || ! Number.isSafeInteger( config.timeoutMs ) || config.timeoutMs < 1000 || config.timeoutMs > 900000 ) throw new Error( 'Invalid fixed-work supervisor configuration.' );
const dir = path.resolve( config.output ); fs.mkdirSync( dir );
let precheckFailure;
try { checkSources(); await verifyTransportSources( here ); if ( hasComments( config.inbox ) ) throw new Error( 'Pending swarm comment; no child started.' ); } catch ( error ) { precheckFailure = String( error.stack || error ); }
if ( precheckFailure ) { fs.writeFileSync( path.join( dir, 'outcome.json' ), JSON.stringify( { complete: false, precheckFailure }, null, 2 ) + '\n', { flag: 'wx' } ); process.exitCode = 1; } else {
const args = [ path.join( here, 'fast-shared-block-preflight.mjs' ), config.chrome, config.puppeteer, String( config.block ), String( config.steps ), path.join( dir, 'block' ), config.conditions ];
const spec = { exe: process.execPath, args, cwd: path.resolve( here, '../..' ), stdout: path.join( dir, 'stdout.txt' ), stderr: path.join( dir, 'stderr.txt' ), result: path.join( dir, 'job-result.json' ), source: path.join( here, 'fast-shared-job.cs' ), timeoutMs: config.timeoutMs };
fs.writeFileSync( path.join( dir, 'identity.json' ), JSON.stringify( { config, spec }, null, 2 ) + '\n', { flag: 'wx' } );
let inboxFailure; const timer = setInterval( () => { try { if ( hasComments( config.inbox ) ) inboxFailure = 'Pending swarm comment.'; } catch ( error ) { inboxFailure = `Inbox error: ${ error.message }`; } }, 30000 );
let outcome; try { outcome = await invokeJob( spec, dir ); } catch ( error ) { outcome = { error: String( error.stack || error ) }; } finally { clearInterval( timer ); }
try { if ( hasComments( config.inbox ) ) inboxFailure = 'Pending swarm comment.'; } catch ( error ) { inboxFailure = `Inbox error: ${ error.message }`; }
let report, validationError;
if ( outcome?.exitCode === 0 && outcome.timedOut === false && ! outcome.error ) try {
 report = JSON.parse( fs.readFileSync( path.join( dir, 'block', 'preflight-report.json' ), 'utf8' ) );
 if ( report.status !== 'complete' || report.result?.block?.block !== config.block || report.result.steps !== config.steps || report.result.scope !== 'fixed-work synthetic-clock correctness only; not budget or quality' ) throw new Error( 'Invalid preflight report.' );
} catch ( error ) { validationError = String( error.message || error ); }
const complete = outcome?.exitCode === 0 && outcome.timedOut === false && ! outcome.error && ! validationError && ! inboxFailure;
fs.writeFileSync( path.join( dir, 'outcome.json' ), JSON.stringify( { complete, outcome, validationError, inboxFailure, report }, null, 2 ) + '\n', { flag: 'wx' } );
if ( ! complete ) process.exitCode = 1;

}
