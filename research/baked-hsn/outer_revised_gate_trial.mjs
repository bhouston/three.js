/** Include repo inventories, inner-wrapper startup, and its timing-report write. */
import { performance } from 'node:perf_hooks';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const runChild = promisify( execFile );
const HERE = dirname( fileURLToPath( import.meta.url ) );
const RESEARCH_ROOT = resolve( HERE, '../..' );
const digest = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' );

export async function runOuter( { python, args, conditions, statePath, reportPath, started, launch = runChild, clock = () => performance.now(), read = readFile, write = writeFile } ) {

 if ( args.length !== 9 || ! conditions.trim() || ! python || ! statePath || ! reportPath ) throw new Error( 'Invalid outer trial arguments.' );
 const [ hsn, scene ] = args;
 const roots = [ `hsn=${ resolve( hsn ) }`, `scene=${ resolve( scene ) }`, `research=${ RESEARCH_ROOT }` ];
 const inventory = resolve( HERE, 'repo_state_manifest.py' );
 const timer = resolve( HERE, 'timed_revised_gate_trial.py' );
 const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
 const options = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env };
 const state = resolve( statePath ), report = resolve( reportPath );
 if ( state === report ) throw new Error( 'State and report paths must differ.' );
 const output = resolve( args[ 8 ] );
 for ( const root of [ resolve( hsn ), resolve( scene ), RESEARCH_ROOT, output ] ) for ( const target of [ state, report ] ) {
  const rel = relative( root, target );
  if ( rel === '' || ( rel !== '..' && ! rel.startsWith( '..' + sep ) && ! isAbsolute( rel ) ) ) throw new Error( 'State and report paths must be outside checked worktrees and trial output.' );
 }
 let failure = null;
 let data = null;
 let verifyError = null;
 let recorded = false;
 try {

  await launch( python, [ inventory, 'record', state, ...roots ], options );
  recorded = true;
  await launch( python, [ timer, ...args, conditions ], options );
  const inner = JSON.parse( await read( resolve( output, 'outer-timing.json' ), 'utf8' ) );
  const manifest = await read( resolve( output, 'trial-manifest.json' ) );
  if ( inner.trial_manifest_sha256 !== digest( manifest ) || ! Number.isFinite( inner.wall_seconds_through_manifest_verification ) ) throw new Error( 'Inner timing or manifest hash mismatch.' );
  data = { inner, trialManifestSha256: digest( manifest ) };

 } catch ( error ) { failure = String( error.stack || error ); }
 if ( recorded ) {

  try { await launch( python, [ inventory, 'verify', state, ...roots ], options ); } catch ( error ) { verifyError = String( error.stack || error ); }

 }
 let stateHash = null;
 if ( recorded ) try { stateHash = digest( await read( state ) ); } catch ( error ) { verifyError ||= String( error.stack || error ); }
 const elapsed = ( clock() - started ) / 1000;
 if ( ! Number.isFinite( elapsed ) || elapsed < 0 ) throw new Error( 'Invalid monotonic elapsed time.' );
 const record = { status: failure || verifyError ? 'failed' : 'complete', timingScope: 'From the main entry point after Node module loading through pre/post full-repository inventory, inner Python wrapper startup, trial, timing-report serialization/readback and verification. Excludes Node startup, command setup before script entry, final outer report serialization/write, and filesystem durability.', wallSecondsThroughInventoryVerification: elapsed, cacheAndConcurrencyConditions: conditions, repositoryStateSha256: stateHash, data, failure, verifyError };
 await write( report, JSON.stringify( record, null, 2 ) + '\n', { flag: 'wx' } );
 if ( record.status !== 'complete' ) throw new Error( `Outer trial failed; see ${ report }` );
 return record;

}

if ( process.argv[ 1 ] && resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {

 const started = performance.now();
 const [ python, ...rest ] = process.argv.slice( 2 );
 if ( rest.length !== 12 ) throw new Error( 'Usage: node outer_revised_gate_trial.mjs PYTHON [nine trial arguments] CONDITIONS STATE_PATH REPORT_PATH' );
 await runOuter( { python, args: rest.slice( 0, 9 ), conditions: rest[ 9 ], statePath: rest[ 10 ], reportPath: rest[ 11 ], started } );

}
