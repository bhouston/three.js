// CPU-only synthetic driver fixture for real orchestrator/import integration tests.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { executeStudy } from './phase2-study-orchestrator.mjs';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
const [ output, mode ] = process.argv.slice( 2 );
if ( ! output || ! [ 'gsa-failure', 'fast-failure', 'inbox' ].includes( mode ) ) throw new Error( 'Expected output and fixture mode.' );
const inbox = path.join( path.dirname( output ), `inbox-${mode}.json` );
fs.writeFileSync( inbox, JSON.stringify( { comments: [] } ), { flag: 'wx' } );
const volume = Buffer.alloc( 128 * 128 * 32 * 4 ), volumeSha = crypto.createHash( 'sha256' ).update( volume ).digest( 'hex' );
let calls = 0;
const config = { output, inbox, conditions: 'synthetic fixture, no GPU', timeoutMs: 1000, chrome: 'mock-chrome', puppeteer: 'mock-puppeteer', gsaBundle: 'mock-bundle' };
await executeStudy( config, async command => {
 const index = calls ++, isGsa = command.args[ 0 ].endsWith( 'gsa-single-budget-bridge.mjs' );
 if ( ( mode === 'fast-failure' && index === 0 ) || ( mode === 'gsa-failure' && index === 50 ) ) return { exitCode: 1, signal: null, timedOut: false, spawnError: null };
 const budget = Number( command.args[ isGsa ? 4 : 5 ] ), seed = Number( command.args[ isGsa ? 5 : 4 ] );
 const accepted = index === 0 || index === 48;
 const adapter = { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false };
 const result = { budgetMs: budget, thresholdMs: budget * .8, acceptedMs: accepted ? budget * .9 : budget + 1, late: ! accepted, adapter,
  checkpoints: [ { step: 0, completedMs: budget * .8 } ], result: accepted ? { step: 0, completedMs: budget * .8 } : null };
 if ( isGsa ) {
  result.encoding = 'float32-le'; if ( accepted ) result.result.sha256 = volumeSha;
  const report = { seed, budget, bundle: { manifestSha256: 'a'.repeat( 64 ) }, sourceSha256: { '/generator.js': 'b'.repeat( 64 ) }, chromeSha256: 'c'.repeat( 64 ), wallMsBeforePersistence: 10,
   result, valuesBase64: accepted ? volume.toString( 'base64' ) : null };
  fs.writeFileSync( command.args[ 3 ], JSON.stringify( report ) );
 } else {
  result.optimizerSeed = optimizerSeedForRoot( seed );
  const dir = command.args.at( -1 ); fs.mkdirSync( dir );
  if ( accepted ) fs.writeFileSync( path.join( dir, 'volume.f32le' ), volume );
  const record = { status: 'complete', failure: null, externalMsBeforeReport: 10, record: { initializer: command.args[ 3 ], seed, budget, sources: { a: 'a'.repeat( 64 ) }, runnerHashes: { b: 'b'.repeat( 64 ) }, instrumentedPageSha256: 'c'.repeat( 64 ), adapter, acceptance: result, volumeSha256: accepted ? volumeSha : null } };
  fs.writeFileSync( path.join( dir, 'record.json' ), JSON.stringify( record ) );
 }
 if ( mode === 'inbox' && index === 1 ) fs.writeFileSync( inbox, JSON.stringify( { comments: [ { text: 'unexecuted' } ] } ) );
 return { exitCode: 0, signal: null, timedOut: false, spawnError: null };
} );
