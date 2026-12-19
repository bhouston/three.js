import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { readFile, mkdtemp, access, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { URL, fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { STUDY_ENABLED, FROZEN_MANIFEST_SHA256, EXPECTED_DESIGN, CONTROL_NAMES, controlSourceHash, verifyControlSources, hash, checkManifest, checkIdentity } from './phase3-development-contract.mjs';
import { validateDevelopmentResult } from './phase3-development-validation.mjs';
import { invokeBounded } from './phase3-development-bounded.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'draft remains disabled; only hash-bound exact frozen manifest passes', async () => {
 assert.equal( STUDY_ENABLED, false ); assert.equal( FROZEN_MANIFEST_SHA256, null );
 const draft = await readFile( new URL( './phase3-development-freeze-draft.json', import.meta.url ) );
 assert.throws( () => checkManifest( draft, hash( draft ) ), /Unreviewed/ );
 const doc = { schema: 'hsn-phase3-study-v1', status: 'frozen', design: EXPECTED_DESIGN, sources: SOURCE_PINS, controlSources: Object.fromEntries( CONTROL_NAMES.map( name => [ name, 'a'.repeat( 64 ) ] ) ), freezeDecision: 'reviewed decision' };
 const bytes = Buffer.from( JSON.stringify( doc ) );
 assert.equal( checkManifest( bytes, hash( bytes ) ).status, 'frozen' );
 assert.throws( () => checkManifest( bytes, '0'.repeat( 64 ) ), /hash/ );
 const mutated = Buffer.from( JSON.stringify( { ...doc, design: { ...doc.design, seeds: [ 1, 5 ] } } ) );
 assert.throws( () => checkManifest( mutated, hash( mutated ) ), /inconsistent/ );
 const frozen = JSON.parse( draft.toString( 'utf8' ) );
 await verifyControlSources( frozen, fileURLToPath( new URL( '.', import.meta.url ) ) );
 frozen.controlSources[ CONTROL_NAMES[ 0 ] ] = '0'.repeat( 64 );
 await assert.rejects( verifyControlSources( frozen, fileURLToPath( new URL( '.', import.meta.url ) ) ), /Control source changed/ );
 const contract = await readFile( new URL( './phase3-development-contract.mjs', import.meta.url ), 'utf8' );
 assert.equal( controlSourceHash( CONTROL_NAMES[ 0 ], contract ), controlSourceHash( CONTROL_NAMES[ 0 ], contract.replace( 'FROZEN_MANIFEST_SHA256 = null', "FROZEN_MANIFEST_SHA256 = '" + 'a'.repeat( 64 ) + "'" ) ) );
 assert.throws( () => checkIdentity( 64, 5, 1, 1 ) ); assert.throws( () => checkIdentity( 64, 1, 2, 1 ) );
} );

test( 'zero-pass development artifact replays and rejects mutated phases and identities', () => {
 const identity = checkIdentity( 64, 1, 0, 1 );
 const config = fullScheduleOptions( identity.size, identity.seed, identity.epsilon, identity.passes, identity.step );
 const data = { config, trace: [], finalPhases: Array.from( createPhaseMask( 64, 1 ).phases ) };
 const validation = validateDevelopmentResult( data, identity );
 assert.equal( validation.replayPassed, true ); assert.equal( validation.colorAuditPassed, true ); assert.equal( validation.colorAudit.proposals, 0 );
 const phases = [ ...data.finalPhases ]; phases[ 0 ] ^= 1;
 assert.throws( () => validateDevelopmentResult( { ...data, finalPhases: phases }, identity ) );
 assert.throws( () => validateDevelopmentResult( { ...data, config: { ...config, seed: 2 } }, identity ) );
} );

test( 'one-pass development validation requires intact GPU status and independent color audit', () => {
 const identity = checkIdentity( 64, 1, 1, 1 );
 const config = fullScheduleOptions( identity.size, identity.seed, identity.epsilon, identity.passes, identity.step ), mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pair of config.pairs ) {
  const local = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( local.delta ), accepted = delta < -config.epsilon;
  trace.push( { delta, affected: local.affectedPixels, status: 0, accepted } );
  if ( accepted ) swapTilePhases( mask, ...pair );
 }
 const data = { config, trace, finalPhases: Array.from( mask.phases ) }, result = validateDevelopmentResult( data, identity );
 assert.equal( result.colorAuditPassed, true ); assert.equal( result.colorAudit.proposals, trace.length );
 const damaged = trace.map( row => ( { ...row } ) ); damaged[ 0 ].status = 1;
 assert.throws( () => validateDevelopmentResult( { ...data, trace: damaged }, identity ), /Invalid trace row/ );
 delete damaged[ 0 ].status;
 assert.throws( () => validateDevelopmentResult( { ...data, trace: damaged }, identity ), /Invalid trace row/ );
} );

test( 'bounded supervisor records success, timeout and unconfirmed termination', async () => {
 const child = () => { const c = new EventEmitter(); c.pid = 123; c.unref = () => {}; return c; };
 const success = child(); setTimeout( () => success.emit( 'close', 0, null ), 1 );
 assert.equal( ( await invokeBounded( 'x', [], { timeoutMs: 100 }, { spawnImpl: () => success } ) ).exitCode, 0 );
 const timed = child(); let kills = 0;
 const stopped = await invokeBounded( 'x', [], { timeoutMs: 2, terminationGraceMs: 50 }, { spawnImpl: () => timed, terminate: () => { kills ++; setTimeout( () => timed.emit( 'close', null, 'SIGKILL' ), 1 ); } } );
 assert.equal( kills, 1 ); assert.equal( stopped.timedOut, true ); assert.equal( stopped.closeUnconfirmed, false );
 const lost = child(); const unknown = await invokeBounded( 'x', [], { timeoutMs: 2, terminationGraceMs: 2 }, { spawnImpl: () => lost, terminate: () => { throw new Error( 'kill failure' ); } } );
 assert.equal( unknown.closeUnconfirmed, true ); assert.match( unknown.killError, /kill failure/ );
} );

test( 'worker refuses before creating an output or launching a browser', async () => {
 const dir = await mkdtemp( join( tmpdir(), 'phase3-guard-' ) );
 try {
  const output = join( dir, 'not-created.json' ), script = fileURLToPath( new URL( './phase3-development-worker.mjs', import.meta.url ) );
  const run = spawnSync( process.execPath, [ script, 'chrome', 'puppeteer', 'manifest', '64', '1', '1', '1', output ], { encoding: 'utf8' } );
  assert.notEqual( run.status, 0 ); assert.match( run.stderr, /worker disabled/ );
  await assert.rejects( access( output ) );
 } finally { await rm( dir, { recursive: true, force: true } ); }
} );
