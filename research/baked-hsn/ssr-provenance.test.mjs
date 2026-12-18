import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifySsrProvenance } from './ssr-provenance.mjs';

test( 'provenance detects changed bytes and accepts line-ending normalization', () => {
 const root = fs.mkdtempSync( path.join( os.tmpdir(), 'ssr-provenance-' ) );
 const file = path.join( root, 'asset.js' );
 try {
  const expected = createHash( 'sha256' ).update( 'a\nb\n' ).digest( 'hex' );
  const files = [ [ 'sample', 'asset.js', expected, true ] ];
  fs.writeFileSync( file, 'a\r\nb\r\n' );
  assert.equal( verifySsrProvenance( root, files ).sample.sha256, expected );
  assert.throws( () => verifySsrProvenance( root, [ [ 'binary', 'asset.js', expected, false ] ] ), /Unexpected binary SHA-256/ );
  fs.writeFileSync( file, 'a\nb!\n' );
  assert.throws( () => verifySsrProvenance( root, files ), /Unexpected sample SHA-256/ );
 } finally { fs.unlinkSync( file ); fs.rmdirSync( root ); }
} );
