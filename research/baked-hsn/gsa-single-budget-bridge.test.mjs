import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { verifyBundle, checkArguments, verifyTransport } from './gsa-single-budget-bridge.mjs';

const sha = b => crypto.createHash( 'sha256' ).update( b ).digest( 'hex' );
const sources = { 'generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27', 'index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256', 'kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c', 'shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078' };

test( 'enabled GSA source remains explicit without launching browser', () => {
 const source = fs.readFileSync( new URL( './gsa-single-budget-bridge.mjs', import.meta.url ), 'utf8' );
 assert.match( source, /const EXECUTION_ENABLED = true/ );
} );
test( 'bundle verification fails closed on altered files and source provenance', () => {
 const tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'gsa-bridge-' ) );
 try {
  const outputSha256 = {};
  for ( const name of [ 'generator.js', 'index.js', 'kernel.js', 'shader.js' ] ) { fs.writeFileSync( path.join( tmp, name ), name ); outputSha256[ name ] = sha( name ); }
  const manifest = { originalCommit: '37cfff66b5ed62111ee1518ca8871534a5fa696b', sourceNormalizedSha256: sources, outputSha256, compilerVersion: 'test', compilerSha256: sha( 'compiler' ) };
  const write = () => fs.writeFileSync( path.join( tmp, 'transpile-manifest.json' ), JSON.stringify( manifest ) );
  write(); assert.equal( verifyBundle( tmp ).compilerVersion, 'test' );
  fs.writeFileSync( path.join( tmp, 'kernel.js' ), 'changed' ); assert.throws( () => verifyBundle( tmp ), /hash mismatch/ );
  fs.writeFileSync( path.join( tmp, 'kernel.js' ), 'kernel.js' ); manifest.sourceNormalizedSha256 = { ...sources, 'shader.ts': 'bad' }; write();
  assert.throws( () => verifyBundle( tmp ), /Unpinned/ );
 } finally { fs.rmSync( tmp, { recursive: true, force: true } ); }
} );
test( 'budgets and seed namespace are constrained', () => {
 checkArguments( 10, 1 ); checkArguments( 1000, 4 );
 for ( const args of [ [ 11, 1 ], [ 10, 5 ], [ 10, 0 ] ] ) assert.throws( () => checkArguments( ...args ), /Unsupported/ );
} );


test( 'transport independently validates canonical LE volume, timing and adapter', () => {
 const bytes = Buffer.alloc( 128 * 128 * 32 * 4 );
 for ( let i = 0; i < bytes.length; i += 4 ) bytes.writeFloatLE( .5, i );
 const row = { budgetMs: 10, thresholdMs: 8, acceptedMs: 9, late: false, encoding: 'float32-le', adapter: { vendor: 'nvidia', isFallbackAdapter: false }, checkpoints: [ { step: 0, completedMs: 2 }, { step: 1, completedMs: 8 } ], result: { step: 1, completedMs: 8, float32BytesBase64: bytes.toString( 'base64' ) } };
 assert.equal( verifyTransport( row, 10 ).bytes.length, bytes.length );
 assert.throws( () => verifyTransport( { ...row, result: { ...row.result, float32BytesBase64: row.result.float32BytesBase64 + '\n' } }, 10 ), /base64/ );
 for ( const invalid of [ NaN, Infinity, - .5, 1 ] ) {
  const bad = Buffer.from( bytes ); bad.writeFloatLE( invalid, 0 );
  assert.throws( () => verifyTransport( { ...row, result: { ...row.result, float32BytesBase64: bad.toString( 'base64' ) } }, 10 ), /float32/ );
 }
 assert.throws( () => verifyTransport( { ...row, encoding: 'float32-be' }, 10 ), /metadata/ );
 assert.throws( () => verifyTransport( { ...row, adapter: { vendor: 'nvidia', isFallbackAdapter: true } }, 10 ), /adapter/ );
 assert.throws( () => verifyTransport( { ...row, checkpoints: [ { step: 0, completedMs: 8 }, { step: 1, completedMs: 9 } ] }, 10 ), /sequence/ );
 assert.throws( () => verifyTransport( { ...row, acceptedMs: 11 }, 10 ), /metadata/ );
 const late = { ...row, acceptedMs: 11, late: true, result: null };
 assert.equal( verifyTransport( late, 10 ).bytes, null );
 assert.throws( () => verifyTransport( { ...late, result: row.result }, 10 ), /Late/ );
} );
