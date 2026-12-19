import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { runOuter } from './outer_revised_gate_trial.mjs';

const digest = value => createHash( 'sha256' ).update( value ).digest( 'hex' );
test( 'outer clock encloses record, trial, readback and verification in order', async () => {
 const calls = [];
 const manifest = Buffer.from( '{}' );
 let saved;
 const result = await runOuter( { python: 'python', args: [ '/tmp/hsn', '/tmp/scene', 'chrome', 'manifest', 'a', 'b', 'c', 'd', '/tmp/output' ], conditions: 'warm cache', statePath: '/tmp/state', reportPath: '/tmp/report', started: 100,
  clock: () => { calls.push( 'clock' ); return 3100; },
  launch: async ( exe, args ) => { calls.push( args[ 1 ] === 'record' ? 'record' : args[ 1 ] === 'verify' ? 'verify' : 'trial' ); },
  read: async path => { if ( path.endsWith( 'outer-timing.json' ) ) { calls.push( 'inner' ); return JSON.stringify( { trial_manifest_sha256: digest( manifest ), wall_seconds_through_manifest_verification: 1 } ); } if ( path.endsWith( 'trial-manifest.json' ) ) { calls.push( 'manifest' ); return manifest; } calls.push( 'state' ); return Buffer.from( 'state' ); },
  write: async ( path, contents, options ) => { calls.push( 'write' ); assert.equal( options.flag, 'wx' ); saved = JSON.parse( contents ); }
 } );
 assert.deepEqual( calls, [ 'record', 'trial', 'inner', 'manifest', 'verify', 'state', 'clock', 'write' ] );
 assert.equal( result.wallSecondsThroughInventoryVerification, 3 );
 assert.equal( saved.status, 'complete' );
} );

test( 'child failure still verifies inventory and saves a failure report', async () => {
 const calls = [];
 let saved;
 await assert.rejects( runOuter( { python: 'python', args: [ '/tmp/hsn', '/tmp/scene', 'chrome', 'manifest', 'a', 'b', 'c', 'd', '/tmp/output' ], conditions: 'stated', statePath: '/tmp/state', reportPath: '/tmp/report', started: 0,
  clock: () => 10,
  launch: async ( exe, args ) => { const stage = args[ 1 ] === 'record' ? 'record' : args[ 1 ] === 'verify' ? 'verify' : 'trial'; calls.push( stage ); if ( stage === 'trial' ) throw new Error( 'child failed' ); },
  read: async () => Buffer.from( 'state' ), write: async ( path, contents ) => { saved = JSON.parse( contents ); }
 } ), /Outer trial failed/ );
 assert.deepEqual( calls, [ 'record', 'trial', 'verify' ] );
 assert.equal( saved.status, 'failed' );
 assert.match( saved.failure, /child failed/ );
} );

test( 'rejects missing conditions and paths within output', async () => {
 const options = { python: 'python', args: [ '/tmp/hsn', '/tmp/scene', 'chrome', 'manifest', 'a', 'b', 'c', 'd', '/tmp/output' ], conditions: ' ', statePath: '/tmp/state', reportPath: '/tmp/report', started: 0 };
 await assert.rejects( runOuter( options ), /Invalid outer/ );
 await assert.rejects( runOuter( { ...options, conditions: 'stated', reportPath: '/tmp/output/report' } ), /outside/ );
} );
