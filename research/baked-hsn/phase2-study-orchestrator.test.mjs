import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeSchedule, executeStudy, commandFor } from './phase2-study-orchestrator.mjs';

const config = output => ( { output, conditions: 'test only', timeoutMs: 1000, chrome: 'chrome', puppeteer: 'puppeteer', gsaBundle: 'bundle' } );
test( 'schedule covers proposed FAST rotation and separate GSA control', () => {
 const rows = makeSchedule(); assert.equal( rows.length, 192 );
 assert.deepEqual( [ 0, 48, 64, 112, 128, 176 ].map( i => rows[ i ].arm ), [ 'stratified', 'gsa', 'white', 'gsa', 'hsn', 'gsa' ] );
 assert.equal( new Set( rows.map( r => JSON.stringify( [ r.repetition, r.arm, r.seed, r.budget ] ) ) ).size, 192 );
 assert.match( commandFor( config( 'x' ), rows[ 0 ], 'out' ).args[ 0 ], /fast-single-budget-run/ );
 assert.match( commandFor( config( 'x' ), rows[ 48 ], 'out' ).args[ 0 ], /gsa-single-budget-bridge/ );
} );
test( 'sequential outcomes and diagnostics survive failures and no later run starts', async () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-test-' ) ), output = path.join( root, 'study' );
 try {
  let active = 0, calls = 0;
  const invoke = async ( command, { stdoutFd, stderrFd } ) => {
   assert.equal( active, 0 ); active ++; calls ++;
   fs.writeSync( stdoutFd, `stdout ${calls}` ); fs.writeSync( stderrFd, `stderr ${calls}` );
   await Promise.resolve(); active --;
   if ( calls === 3 ) throw new Error( 'simulated spawn error' );
   const dir = command.args.at( -1 ); fs.mkdirSync( dir );
   fs.writeFileSync( path.join( dir, 'record.json' ), JSON.stringify( { status: 'complete', record: { initializer: command.args[ 3 ], seed: Number( command.args[ 4 ] ), budget: Number( command.args[ 5 ] ) } } ) );
   return { exitCode: 0, signal: null, timedOut: false, spawnError: null };
  };
  const result = await executeStudy( config( output ), invoke );
  assert.equal( calls, 3 ); assert.equal( result.attempted, 3 ); assert.equal( result.failure.index, 2 ); assert.equal( result.complete, false );
  assert.equal( JSON.parse( fs.readFileSync( path.join( output, 'schedule.json' ) ) ).schedule.length, 192 );
  assert.equal( fs.readFileSync( path.join( output, '000', 'stdout.txt' ), 'utf8' ), 'stdout 1' );
  assert.match( fs.readFileSync( path.join( output, '002', 'stderr.txt' ), 'utf8' ), /simulated spawn error/ );
  assert.equal( JSON.parse( fs.readFileSync( path.join( output, '002', 'outcome.json' ) ) ).spawnError, 'simulated spawn error' );
  assert.equal( fs.existsSync( path.join( output, '003' ) ), false );
  await assert.rejects( executeStudy( config( output ), invoke ) );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );
test( 'timeout stops subsequent invocations and preserves the outcome', async () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-timeout-' ) ), output = path.join( root, 'study' );
 try {
  const result = await executeStudy( config( output ), async () => ( { exitCode: null, signal: 'SIGKILL', timedOut: true, spawnError: null } ) );
  assert.equal( result.attempted, 1 ); assert.equal( JSON.parse( fs.readFileSync( path.join( output, '000', 'outcome.json' ) ) ).timedOut, true );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );
test( 'CLI guard fails before reading config or creating output', () => {
 const modulePath = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'phase2-study-orchestrator.mjs' );
 const result = spawnSync( process.execPath, [ modulePath, 'missing-config.json' ], { encoding: 'utf8' } );
 assert.notEqual( result.status, 0 ); assert.match( result.stderr, /disabled/ );
} );

test( 'successful exit with missing driver output is a fatal recorded failure', async () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-output-' ) ), output = path.join( root, 'study' );
 try {
  const result = await executeStudy( config( output ), async () => ( { exitCode: 0, signal: null, timedOut: false, spawnError: null } ) );
  assert.equal( result.attempted, 1 );
  assert.match( JSON.parse( fs.readFileSync( path.join( output, '000', 'outcome.json' ) ) ).validationError, /record.json/ );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );
