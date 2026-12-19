import { spawn, spawnSync } from 'node:child_process';
import process from 'node:process';
import { setTimeout, clearTimeout } from 'node:timers';

/** One child only. A timeout is always fatal; callers must confirm GPU idleness before any later run. */
export async function invokeBounded( executable, args, options, { spawnImpl = spawn, terminate = terminateTree } = {} ) {
 if ( ! Number.isSafeInteger( options.timeoutMs ) || options.timeoutMs < 1 || ( options.terminationGraceMs !== undefined && ( ! Number.isSafeInteger( options.terminationGraceMs ) || options.terminationGraceMs < 1 ) ) ) throw new RangeError( 'Positive process timeout and termination grace required.' );
 return new Promise( resolve => {
  let child, spawnError = null, timedOut = false, killError = null, finished = false, grace;
  try { child = spawnImpl( executable, args, { shell: false, detached: process.platform !== 'win32', windowsHide: true, stdio: [ 'ignore', options.stdoutFd, options.stderrFd ] } ); }
  catch ( error ) { resolve( { exitCode: null, signal: null, timedOut: false, spawnError: String( error ), killError: null, closeUnconfirmed: false } ); return; }
  const finish = ( exitCode, signal, closeUnconfirmed ) => { if ( finished ) return; finished = true; clearTimeout( timer ); clearTimeout( grace ); resolve( { exitCode, signal, timedOut, spawnError, killError, closeUnconfirmed } ); };
  child.once( 'error', error => { spawnError = String( error ); } );
  const timer = setTimeout( () => {
   timedOut = true; try { terminate( child.pid ); } catch ( error ) { killError = String( error ); }
   if ( ! finished ) grace = setTimeout( () => { child.unref?.(); finish( null, null, true ); }, options.terminationGraceMs ?? 5000 );
  }, options.timeoutMs );
  child.once( 'close', ( exitCode, signal ) => finish( exitCode, signal, false ) );
 } );
}
function terminateTree( pid ) {
 if ( ! Number.isSafeInteger( pid ) || pid < 1 ) throw new Error( 'Cannot terminate a process without a valid PID.' );
 if ( process.platform === 'win32' ) {
  const result = spawnSync( 'taskkill.exe', [ '/PID', String( pid ), '/T', '/F' ], { windowsHide: true, stdio: 'ignore', timeout: 10000 } );
  if ( result.error || result.status !== 0 ) throw new Error( `Process-tree termination failed: ${ result.error || result.status }` );
 } else process.kill( -pid, 'SIGKILL' );
}
