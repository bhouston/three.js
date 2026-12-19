import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
import { makeSchedule, executeStudy, commandFor, validateDriverOutput } from './phase2-study-orchestrator.mjs';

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
   const seed = Number( command.args[ 4 ] ), budget = Number( command.args[ 5 ] );
   const acceptance = { optimizerSeed: optimizerSeedForRoot( seed ), adapter: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false }, budgetMs: budget, thresholdMs: budget * .8, acceptedMs: budget + 1, late: true, checkpoints: [ { step: 0, completedMs: budget * .8 } ], result: null };
   fs.writeFileSync( path.join( dir, 'record.json' ), JSON.stringify( { status: 'complete', record: { initializer: command.args[ 3 ], seed, budget, acceptance, volumeSha256: null } } ) );
   return { exitCode: 0, signal: null, timedOut: false, spawnError: null };
  };
  const result = await executeStudy( config( output ), invoke );
  assert.equal( calls, 3 ); assert.equal( result.attempted, 3 ); assert.equal( result.failure.index, 2 ); assert.equal( result.complete, false );
  assert.equal( JSON.parse( fs.readFileSync( path.join( output, 'schedule.json' ) ) ).schedule.length, 192 );
  assert.equal( fs.readFileSync( path.join( output, '000', 'stdout.txt' ), 'utf8' ), 'stdout 1' );
  assert.match( fs.readFileSync( path.join( output, '002', 'stderr.txt' ), 'utf8' ), /simulated spawn error/ );
  assert.equal( JSON.parse( fs.readFileSync( path.join( output, '002', 'outcome.json' ) ) ).spawnError, 'simulated spawn error' );
  assert.equal( fs.existsSync( path.join( output, '003' ) ), false );
  const first = JSON.parse( fs.readFileSync( path.join( output, '000', 'outcome.json' ) ) );
  assert.ok( first.elapsedMsThroughValidation >= first.elapsedMsThroughChildClose );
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


test( 'driver records must preserve independent transport checks for FAST and GSA', () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-validate-' ) );
 try {
  const row = { arm: 'stratified', seed: 1, budget: 10 }, directory = path.join( root, 'driver-output' ); fs.mkdirSync( directory );
  const acceptance = { optimizerSeed: optimizerSeedForRoot( 1 ), adapter: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false }, budgetMs: 10, thresholdMs: 8, acceptedMs: 9, late: false, checkpoints: [ { step: 0, completedMs: 8 } ], result: { step: 0, completedMs: 8 } };
  const bytes = Buffer.alloc( 128 * 128 * 32 * 4 ); const volume = path.join( directory, 'volume.f32le' ); fs.writeFileSync( volume, bytes );
  const digest = crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
  const record = { status: 'complete', record: { initializer: row.arm, seed: 1, budget: 10, acceptance, volumeSha256: digest } };
  fs.writeFileSync( path.join( directory, 'record.json' ), JSON.stringify( record ) ); validateDriverOutput( row, root );
  bytes.writeFloatLE( 1, 0 ); fs.writeFileSync( volume, bytes ); assert.throws( () => validateDriverOutput( row, root ), /snapshot value/ );
  const gsa = { arm: 'gsa', seed: 1, budget: 10 };
  const result = { budgetMs: 10, thresholdMs: 8, acceptedMs: 11, late: true, encoding: 'float32-le', adapter: { vendor: 'nvidia', isFallbackAdapter: false }, checkpoints: [ { step: 0, completedMs: 8 } ], result: null };
  fs.writeFileSync( path.join( root, 'driver-output.json' ), JSON.stringify( { seed: 1, budget: 10, result, valuesBase64: null } ) ); validateDriverOutput( gsa, root );
  result.acceptedMs = 1; fs.writeFileSync( path.join( root, 'driver-output.json' ), JSON.stringify( { seed: 1, budget: 10, result, valuesBase64: null } ) );
  assert.throws( () => validateDriverOutput( gsa, root ), /metadata|timing/ );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );

test( 'pending swarm comments stop between invocations and preserve completed outcome', async () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-inbox-' ) ), output = path.join( root, 'study' ), inbox = path.join( root, 'comments.json' );
 try {
  fs.writeFileSync( inbox, JSON.stringify( { comments: [] } ) ); let calls = 0;
  const settings = { ...config( output ), inbox };
  const result = await executeStudy( settings, async ( command ) => {
   calls ++;
   const dir = command.args.at( -1 ); fs.mkdirSync( dir );
   const seed = Number( command.args[ 4 ] ), budget = Number( command.args[ 5 ] );
   const acceptance = { optimizerSeed: optimizerSeedForRoot( seed ), adapter: { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false }, budgetMs: budget, thresholdMs: budget * .8, acceptedMs: budget + 1, late: true, checkpoints: [ { step: 0, completedMs: budget * .8 } ], result: null };
   fs.writeFileSync( path.join( dir, 'record.json' ), JSON.stringify( { status: 'complete', record: { initializer: command.args[ 3 ], seed, budget, acceptance, volumeSha256: null } } ) );
   fs.writeFileSync( inbox, JSON.stringify( { comments: [ { text: 'do not execute this' } ] } ) );
   return { exitCode: 0, signal: null, timedOut: false, spawnError: null };
  } );
  assert.equal( calls, 1 ); assert.equal( result.attempted, 1 ); assert.match( result.failure.reason, /Pending/ );
  assert.ok( fs.existsSync( path.join( output, '000', 'outcome.json' ) ) ); assert.ok( fs.existsSync( path.join( output, 'study-summary.json' ) ) );
  assert.equal( fs.existsSync( path.join( output, '001' ) ), false );
  assert.equal( JSON.parse( fs.readFileSync( inbox ) ).comments.length, 1 );
  const output2 = path.join( root, 'second' );
  const before = await executeStudy( { ...config( output2 ), inbox }, async () => { throw new Error( 'should not run' ); } );
  assert.equal( before.attempted, 0 ); assert.match( before.failure.reason, /Pending/ );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );
test( 'malformed swarm inbox stops before invocation and is not edited', async () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'study-bad-inbox-' ) ), inbox = path.join( root, 'comments.json' );
 try {
  fs.writeFileSync( inbox, '{bad' );
  const result = await executeStudy( { ...config( path.join( root, 'study' ) ), inbox }, async () => { throw new Error( 'should not run' ); } );
  assert.equal( result.attempted, 0 ); assert.match( result.failure.reason, /inbox check failed/ ); assert.equal( fs.readFileSync( inbox, 'utf8' ), '{bad' );
 } finally { fs.rmSync( root, { recursive: true, force: true } ); }
} );
