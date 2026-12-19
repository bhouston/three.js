// Prepared study orchestration; the executable guard below is intentionally closed.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { setTimeout, clearTimeout } from 'node:timers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkResult as checkFastResult } from './fast-single-budget-transport.mjs';
import { verifyTransport as checkGsaResult } from './gsa-single-budget-bridge.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const EXECUTION_ENABLED = false;
const ARMS = [ 'stratified', 'white', 'hsn' ];
const BUDGETS = [ 10, 30, 100, 1000 ];
export function makeSchedule() {
 const schedule = [];
 for ( let repetition = 0; repetition < 3; repetition ++ ) {
  const rotated = [ ...ARMS.slice( repetition ), ...ARMS.slice( 0, repetition ), 'gsa' ];
  for ( const arm of rotated ) for ( const seed of [ 1, 2, 3, 4 ] ) for ( const budget of BUDGETS ) schedule.push( { index: schedule.length, repetition, arm, seed, budget } );
 }
 return schedule;
}
const hash = data => crypto.createHash( 'sha256' ).update( data ).digest( 'hex' );
const writeNew = ( file, value ) => fs.writeFileSync( file, JSON.stringify( value, null, 2 ) + '\n', { flag: 'wx' } );
export function commandFor( config, row, directory ) {
 if ( row.arm === 'gsa' ) return { executable: process.execPath, args: [ path.join( HERE, 'gsa-single-budget-bridge.mjs' ), config.gsaBundle, config.chrome, path.join( directory, 'driver-output.json' ), String( row.budget ), String( row.seed ) ] };
 return { executable: process.execPath, args: [ path.join( HERE, 'fast-single-budget-run.mjs' ), config.chrome, config.puppeteer, row.arm, String( row.seed ), String( row.budget ), path.join( directory, 'driver-output' ) ] };
}

export function validateDriverOutput( row, directory ) {
 const file = row.arm === 'gsa' ? path.join( directory, 'driver-output.json' ) : path.join( directory, 'driver-output', 'record.json' );
 const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
 if ( row.arm === 'gsa' ) {
  if ( data.seed !== row.seed || data.budget !== row.budget || ! data.result ) throw new Error( 'GSA driver output identity differs.' );
  const accepted = data.result.result;
  if ( accepted === null && data.valuesBase64 !== null ) throw new Error( 'Unexpected GSA volume.' );
  const reconstructed = { ...data.result, result: accepted ? { ...accepted, float32BytesBase64: data.valuesBase64 } : null };
  const checked = checkGsaResult( reconstructed, row.budget );
  if ( checked.bytes && checked.result.result.sha256 !== accepted.sha256 ) throw new Error( 'GSA volume hash differs.' );
 } else {
  if ( data.status !== 'complete' || data.record?.initializer !== row.arm || data.record?.seed !== row.seed || data.record?.budget !== row.budget || ! data.record.acceptance ) throw new Error( 'FAST driver output identity or status differs.' );
  const acceptance = data.record.acceptance, volumePath = path.join( directory, 'driver-output', 'volume.f32le' );
  const bytes = acceptance.result ? fs.readFileSync( volumePath ) : null;
  if ( ! bytes && ( fs.existsSync( volumePath ) || data.record.volumeSha256 !== null ) ) throw new Error( 'Unexpected FAST volume.' );
  const reconstructed = { ...acceptance, result: acceptance.result ? { ...acceptance.result, base64: bytes.toString( 'base64' ) } : null };
  const checked = checkFastResult( reconstructed, row.budget, row.seed );
  if ( bytes && checked.sha256 !== data.record.volumeSha256 ) throw new Error( 'FAST volume hash differs.' );
 }
 return { outputSha256: hash( fs.readFileSync( file ) ), outputFile: path.relative( directory, file ) };
}

export function inboxHasPending( inbox ) {
 if ( inbox === undefined || inbox === null ) return false;
 if ( typeof inbox !== 'string' || ! inbox ) throw new Error( 'Invalid inbox path.' );
 let content;
 try { content = fs.readFileSync( inbox, 'utf8' ); }
 catch ( error ) { if ( error.code === 'ENOENT' ) return false; throw error; }
 const data = JSON.parse( content.replace( /^\ufeff/, '' ) );
 if ( ! data || ! Array.isArray( data.comments ) ) throw new Error( 'Invalid swarm inbox.' );
 return data.comments.length > 0;
}

// Tests supply a fake invoke function; actual executable use is behind the guard.
export async function executeStudy( config, invoke ) {
 if ( typeof invoke !== 'function' || ! config || typeof config.output !== 'string' || ! config.output || typeof config.conditions !== 'string' || ! config.conditions.trim() || ! [ config.chrome, config.puppeteer, config.gsaBundle ].every( v => typeof v === 'string' && v.length ) || ! Number.isSafeInteger( config.timeoutMs ) || config.timeoutMs < 1000 ) throw new Error( 'Invalid study configuration.' );
 const output = path.resolve( config.output ), schedule = makeSchedule();
 fs.mkdirSync( output );
 const manifest = { scope: 'Proposed development-only schedule; GSA is a separate complete-method cold control, not an initializer ablation.', conditions: config.conditions, timeoutMs: config.timeoutMs, schedule };
 writeNew( path.join( output, 'schedule.json' ), manifest );
 let attempted = 0, failure = null;
 for ( const row of schedule ) {
  try { if ( inboxHasPending( config.inbox ) ) { failure = { index: row.index, reason: 'Pending swarm comment; stopped before next invocation.' }; break; } }
  catch ( error ) { failure = { index: row.index, reason: `Swarm inbox check failed: ${String( error?.message || error )}` }; break; }
  const dir = path.join( output, String( row.index ).padStart( 3, '0' ) ); fs.mkdirSync( dir );
  const command = commandFor( config, row, dir ), stdout = path.join( dir, 'stdout.txt' ), stderr = path.join( dir, 'stderr.txt' );
  writeNew( path.join( dir, 'identity.json' ), { ...row, command, conditions: config.conditions } );
  // Both files exist even if process creation fails.
  const outFd = fs.openSync( stdout, 'wx' ); let errFd;
  try { errFd = fs.openSync( stderr, 'wx' ); } catch ( error ) { fs.closeSync( outFd ); throw error; }
  const start = performance.now(), startedUtc = new Date().toISOString(); let outcome, childCloseMs;
  try {
   outcome = await invoke( command, { stdoutFd: outFd, stderrFd: errFd, timeoutMs: config.timeoutMs } );
   childCloseMs = performance.now() - start;
   if ( outcome.exitCode === 0 && ! outcome.signal && ! outcome.timedOut && ! outcome.spawnError ) {
    try { outcome.validatedOutput = validateDriverOutput( row, dir ); }
    catch ( error ) { outcome.validationError = String( error?.message || error ); fs.writeSync( errFd, `Invalid driver output: ${outcome.validationError}\n` ); }
   }
  }
  catch ( error ) { childCloseMs ??= performance.now() - start; fs.writeSync( errFd, `Invocation failure: ${String( error?.stack || error )}\n` ); outcome = { exitCode: null, signal: null, timedOut: false, spawnError: String( error?.message || error ) }; }
  finally { fs.closeSync( outFd ); fs.closeSync( errFd ); }
  const elapsedMs = performance.now() - start; attempted ++;
  const result = { identity: row, startedUtc, elapsedMsThroughChildClose: childCloseMs, elapsedMsThroughValidation: elapsedMs, ...outcome, stdoutSha256: hash( fs.readFileSync( stdout ) ), stderrSha256: hash( fs.readFileSync( stderr ) ) };
  writeNew( path.join( dir, 'outcome.json' ), result );
  if ( outcome.exitCode !== 0 || outcome.signal || outcome.timedOut || outcome.spawnError || outcome.validationError ) { failure = { index: row.index, reason: 'Driver failure, timeout or signal; remaining invocations were not started.' }; break; }
  try { if ( inboxHasPending( config.inbox ) ) { failure = { index: row.index, reason: 'Pending swarm comment; stopped after completed invocation.' }; break; } }
  catch ( error ) { failure = { index: row.index, reason: `Swarm inbox check failed: ${String( error?.message || error )}` }; break; }
 }
 const summary = { planned: schedule.length, attempted, complete: ! failure && attempted === schedule.length, failure };
 writeNew( path.join( output, 'study-summary.json' ), summary );
 return summary;
}

function invokeProcess( command, { stdoutFd, stderrFd, timeoutMs } ) {
 return new Promise( resolve => {
  const child = spawn( command.executable, command.args, { shell: false, detached: process.platform !== 'win32', windowsHide: true, stdio: [ 'ignore', stdoutFd, stderrFd ] } );
  let timedOut = false, spawnError = null;
  child.once( 'error', error => { spawnError = String( error.message || error ); } );
  const timer = setTimeout( () => {
   timedOut = true;
   if ( child.pid ) {
    if ( process.platform === 'win32' ) spawnSync( 'taskkill.exe', [ '/PID', String( child.pid ), '/T', '/F' ], { windowsHide: true, stdio: 'ignore' } );
    else { try { process.kill( - child.pid, 'SIGKILL' ); } catch { /* process already exited */ } }
   }
  }, timeoutMs );
  child.once( 'close', ( exitCode, signal ) => { clearTimeout( timer ); resolve( { exitCode, signal, timedOut, spawnError } ); } );
 } );
}
if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( path.resolve( process.argv[ 1 ] ) ).href ) {
 if ( ! EXECUTION_ENABLED ) { console.error( JSON.stringify( { status: 'failed', reason: 'Study execution disabled pending protocol freeze and hardware preflight.' } ) ); process.exitCode = 1; }
 else if ( process.argv.length !== 3 ) throw new Error( 'Usage: node phase2-study-orchestrator.mjs CONFIG_JSON' );
 else {
  try { const summary = await executeStudy( JSON.parse( fs.readFileSync( process.argv[ 2 ], 'utf8' ) ), invokeProcess ); console.log( JSON.stringify( summary ) ); if ( ! summary.complete ) process.exitCode = 1; }
  catch ( error ) { console.error( JSON.stringify( { status: 'failed', reason: String( error?.message || error ) } ) ); process.exitCode = 1; }
 }
}
