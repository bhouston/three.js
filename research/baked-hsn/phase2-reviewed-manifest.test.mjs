import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, inventory, fastRunnerHashes, LOCAL_FILES, verifyEqual } from './phase2-reviewed-manifest.mjs';
import { checkSource } from './fast-single-budget-transport.mjs';

const here = path.dirname( fileURLToPath( import.meta.url ) );

test( 'required manifest inputs exist and file hashing is deterministic', () => {
 const first = inventory( here, LOCAL_FILES );
 assert.deepEqual( first, inventory( here, LOCAL_FILES ) );
 assert.match( first[ 'phase2_scalar_volume.py' ], /^[0-9a-f]{64}$/ );
 assert.match( first[ 'phase2-concrete-freeze-draft.md' ], /^[0-9a-f]{64}$/ );
} );

test( 'missing and modified files fail verification', () => {
 const temp = fs.mkdtempSync( path.join( os.tmpdir(), 'phase2-manifest-' ) );
 try {
  fs.writeFileSync( path.join( temp, 'input.txt' ), 'before' );
  const frozen = inventory( temp, [ 'input.txt' ] );
  fs.writeFileSync( path.join( temp, 'input.txt' ), 'after' );
  assert.throws( () => verifyEqual( frozen, inventory( temp, [ 'input.txt' ] ) ), /mismatch/ );
  assert.throws( () => inventory( temp, [ 'missing.txt' ] ), /ENOENT/ );
  assert.throws( () => inventory( temp, [ '../unsafe' ] ), /Unsafe/ );
  assert.throws( () => inventory( temp, [ 'input.txt', 'input.txt' ] ), /Invalid/ );
 } finally { fs.rmSync( temp, { recursive: true, force: true } ); }
} );

test( 'FAST served source tampering and incomplete config fail closed', () => {
 const source = fs.readFileSync( path.join( here, 'fast-checkpoint-adapter.html' ), 'utf8' );
 assert.doesNotThrow( () => checkSource( 'fast-checkpoint-adapter.html', source ) );
 assert.throws( () => checkSource( 'fast-checkpoint-adapter.html', source + '\nmodified' ), /Unreviewed/ );
 assert.throws( () => buildManifest( {} ), /Missing python/ );
} );

test( 'FAST importer inventory includes the browser serializer recorded by the runner', () => {
 const hashes = fastRunnerHashes( here );
 assert.deepEqual( Object.keys( hashes ), [ 'fast-single-budget-run.mjs', 'fast-single-budget-transport.mjs', 'fast-single-budget-browser.mjs' ] );
 assert.equal( hashes[ 'fast-single-budget-browser.mjs' ], inventory( here, [ 'fast-single-budget-browser.mjs' ] )[ 'fast-single-budget-browser.mjs' ] );
} );
