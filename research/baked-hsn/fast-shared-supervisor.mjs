import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setInterval, clearInterval, setTimeout, clearTimeout } from 'node:timers';
import { Buffer } from 'node:buffer';
import { REVIEWED_REFERENCES, reviewedReference } from './fast-shared-reviewed-references.mjs';
import { SHARED_SOURCE_PINS, verifySharedSource } from './fast-shared-preflight-pins.mjs';
import { PINNED_SOURCES, checkSource } from './fast-single-budget-transport.mjs';
import { SUPERVISOR_PINS, verifySupervisorSource } from './fast-shared-supervisor-pins.mjs';
const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const sha = text => createHash( 'sha256' ).update( text ).digest( 'hex' );
export function makeSchedule() {
 const rows = [];
 for ( const initializer of [ 'stratified', 'white', 'hsn' ] ) for ( const root of [ 1, 2, 3, 4 ] ) {
  const steps = root < 3 ? 100 : 2, reference = `fast-preflight-monitor-${ initializer }-${ root }-i${ steps }.json`;
  const digests = Object.entries( REVIEWED_REFERENCES ).filter( ( [ , name ] ) => name === reference );
  if ( digests.length !== 1 ) throw new Error( 'Reviewed reference mapping is ambiguous.' );
  for ( const count of [ 0, steps ] ) rows.push( { index: rows.length, initializer, root, steps: count, reference, referenceSha256: digests[ 0 ][ 0 ] } );
 }
 return rows;
}
export function hasComments( file ) {
 if ( ! file ) return false;
 let data; try { data = JSON.parse( fs.readFileSync( file, 'utf8' ).replace( /^\ufeff/, '' ) ); } catch ( e ) { if ( e.code === 'ENOENT' ) return false; throw e; }
 if ( ! Array.isArray( data?.comments ) ) throw new Error( 'Invalid inbox.' ); return data.comments.length > 0;
}
function writeNew( file, data ) { fs.writeFileSync( file, JSON.stringify( data, null, 2 ) + '\n', { flag: 'wx' } ); }
export function checkSources() {
 for ( const name of Object.keys( SUPERVISOR_PINS ) ) verifySupervisorSource( name, fs.readFileSync( path.join( HERE, name ), 'utf8' ) );
 for ( const name of Object.keys( SHARED_SOURCE_PINS ) ) verifySharedSource( name, fs.readFileSync( path.join( HERE, name ), 'utf8' ) );
 for ( const name of Object.keys( PINNED_SOURCES ) ) checkSource( name, fs.readFileSync( path.join( HERE, name ), 'utf8' ) );
 for ( const row of makeSchedule() ) { const r = reviewedReference( fs.readFileSync( path.join( HERE, row.reference ), 'utf8' ) ); if ( r.digest !== row.referenceSha256 || r.name !== row.reference ) throw new Error( 'Reference mapping mismatch.' ); }
}
export async function runMatrix( config, invoke ) {
 if ( ! config || ! [ config.chrome, config.puppeteer, config.output, config.conditions ].every( x => typeof x === 'string' && x.trim() ) || ! Number.isSafeInteger( config.timeoutMs ) || config.timeoutMs < 1000 || config.timeoutMs > 900000 || typeof invoke !== 'function' ) throw new Error( 'Invalid configuration.' );
 const output = path.resolve( config.output ), schedule = makeSchedule(); fs.mkdirSync( output );
 writeNew( path.join( output, 'schedule.json' ), { schedule, conditions: config.conditions, timeoutMs: config.timeoutMs, supervisorPins: SUPERVISOR_PINS, sharedPins: SHARED_SOURCE_PINS, originalPins: PINNED_SOURCES } );
 let failure = null, attempted = 0; const outcomes = schedule.map( identity => ( { identity, status: 'unattempted' } ) );
 for ( const row of schedule ) {
  try { if ( hasComments( config.inbox ) ) { failure = 'Pending swarm comment; no further cases started.'; break; } } catch ( e ) { failure = `Inbox error: ${ e.message }`; break; }
  const dir = path.join( output, String( row.index ).padStart( 2, '0' ) ); fs.mkdirSync( dir );
  const report = path.join( dir, 'report.json' ), stdout = path.join( dir, 'stdout.txt' ), stderr = path.join( dir, 'stderr.txt' );
  const args = [ path.join( HERE, 'fast-shared-preflight.mjs' ), config.chrome, config.puppeteer, row.initializer, String( row.root ), String( row.steps ), path.join( HERE, row.reference ), report ];
  const spec = { exe: process.execPath, args, cwd: path.resolve( HERE, '../..' ), stdout, stderr, result: path.join( dir, 'job-result.json' ), source: path.join( HERE, 'fast-shared-job.cs' ), timeoutMs: config.timeoutMs };
  writeNew( path.join( dir, 'identity.json' ), { ...row, spec } ); const started = performance.now(); let run, inboxFailure;
  const inboxTimer = setInterval( () => { try { if ( hasComments( config.inbox ) ) inboxFailure = 'Pending swarm comment; no further cases started.'; } catch ( e ) { inboxFailure = `Inbox error: ${ e.message }`; } }, 30000 );
  try { run = await invoke( spec, dir ); } catch ( e ) { run = { error: String( e.stack || e ) }; } finally { clearInterval( inboxTimer ); }
  let validationError;
  if ( run?.exitCode === 0 && run.timedOut === false && ! run.error ) try {
   const result = JSON.parse( fs.readFileSync( report, 'utf8' ) );
   if ( result.status !== 'complete' || result.result?.initializer !== row.initializer || result.result.root !== row.root || result.result.steps !== row.steps || result.result.referenceSha256 !== row.referenceSha256 || result.result.referenceName !== row.reference || result.result.outputs?.length !== 2 ) throw new Error( 'Preflight report identity mismatch.' );
   const ref = reviewedReference( fs.readFileSync( path.join( HERE, row.reference ), 'utf8' ) ).reference;
   const expected = ref.outputs.find( entry => entry.mode === ( row.steps ? 'direct' : 'initial' ) );
   if ( ! expected || result.result.adapter?.vendor !== expected.adapter.vendor || result.result.adapter.architecture !== expected.adapter.architecture || result.result.adapter.isFallbackAdapter !== false || result.result.outputs.some( entry => entry.sha256 !== expected.sha256 || JSON.stringify( entry.optimizerState ) !== JSON.stringify( expected.optimizerState ) ) ) throw new Error( 'Preflight output does not match reviewed original.' );
   run.reportSha256 = sha( fs.readFileSync( report ) );
  } catch ( e ) { validationError = String( e.message || e ); }
  const status = run?.exitCode === 0 && run.timedOut === false && ! run.error && ! validationError ? 'complete' : 'failed';
  outcomes[ row.index ] = { identity: row, status, run, validationError, elapsedMs: performance.now() - started, stdoutSha256: fs.existsSync( stdout ) ? sha( fs.readFileSync( stdout ) ) : null, stderrSha256: fs.existsSync( stderr ) ? sha( fs.readFileSync( stderr ) ) : null };
  writeNew( path.join( dir, 'outcome.json' ), outcomes[ row.index ] ); attempted ++;
  if ( status !== 'complete' ) { failure = `Case ${ row.index } failed; remaining cases were not started.`; break; }
  if ( inboxFailure ) { failure = inboxFailure; break; }
 }
 const summary = { planned: schedule.length, attempted, complete: ! failure && attempted === schedule.length, failure, outcomes }; writeNew( path.join( output, 'summary.json' ), summary ); return summary;
}
export function invokeJob( spec, dir ) {
 return new Promise( resolve => {
  const file = path.join( dir, 'job-spec.json' ); writeNew( file, spec );
  const quote = value => `'${ value.replaceAll( "'", "''" ) }'`;
  const command = `& ([scriptblock]::Create([System.IO.File]::ReadAllText(${ quote( path.join( HERE, 'fast-shared-job.ps1' ) ) }))) -SpecPath ${ quote( file ) }`;
  const encoded = Buffer.from( command, 'utf16le' ).toString( 'base64' );
  const helperOut = fs.openSync( path.join( dir, 'helper-stdout.txt' ), 'wx' ), helperErr = fs.openSync( path.join( dir, 'helper-stderr.txt' ), 'wx' );
  const child = spawn( 'powershell.exe', [ '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded ], { windowsHide: true, stdio: [ 'ignore', helperOut, helperErr ] } );
  let error, timedOut = false; child.once( 'error', e => { error = String( e.message || e ); } );
  const timer = setTimeout( () => { timedOut = true; child.kill(); }, spec.timeoutMs + 30000 );
  child.once( 'close', code => {
   clearTimeout( timer ); fs.closeSync( helperOut ); fs.closeSync( helperErr );
   if ( error || timedOut || code !== 0 ) { resolve( { error: error || `Job helper failed or timed out: ${ code }`, helperTimedOut: timedOut } ); return; }
   try { resolve( JSON.parse( fs.readFileSync( spec.result, 'utf8' ) ) ); } catch ( e ) { resolve( { error: `Missing job result: ${ e.message }` } ); }
  } );
 } );
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( process.platform !== 'win32' || process.argv.length !== 3 ) throw new Error( 'Windows only. Usage: node fast-shared-supervisor.mjs CONFIG.json' );
 checkSources(); const result = await runMatrix( JSON.parse( fs.readFileSync( process.argv[ 2 ], 'utf8' ) ), invokeJob );
 if ( ! result.complete ) process.exitCode = 1;
}
