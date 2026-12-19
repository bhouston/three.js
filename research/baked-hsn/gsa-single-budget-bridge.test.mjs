import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { runBridge, verifyBundle, checkArguments } from './gsa-single-budget-bridge.mjs';

const sha = b => crypto.createHash( 'sha256' ).update( b ).digest( 'hex' );
const sources = { 'generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27', 'index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256', 'kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c', 'shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078' };

test( 'guard rejects before any filesystem or browser activity', async () => {
 await assert.rejects( runBridge( { generated: 'does-not-exist', chrome: 'does-not-exist', output: 'none', budget: 10, seed: 1 } ), /disabled/ );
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
