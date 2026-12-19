import process from 'node:process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepare } from './prepare-gsa-factories.mjs';

const checkout = process.env.GSA_TEST_CHECKOUT, compiler = process.env.GSA_TEST_TYPESCRIPT;
test( 'pinned factories transpile, import and reject tampering without GPU', { skip: ! checkout || ! compiler }, async () => {
 const tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'gsa-prepare-' ) );
 try {
  const source = path.join( tmp, 'copy', 'packages', 'three-gsa', 'src' ); fs.mkdirSync( source, { recursive: true } );
  for ( const name of [ 'generator.ts', 'index.ts', 'kernel.ts', 'shader.ts' ] ) fs.copyFileSync( path.join( checkout, 'packages', 'three-gsa', 'src', name ), path.join( source, name ) );
  const result = prepare( path.join( tmp, 'copy' ), compiler, path.join( tmp, 'compiled' ) );
  assert.equal( Object.keys( result.outputSha256 ).length, 4 );
  // Node needs ESM interpretation for generated .js files.
  fs.writeFileSync( path.join( tmp, 'compiled', 'package.json' ), '{"type":"module"}' );
  const kernel = await import( pathToFileURL( path.join( tmp, 'compiled', 'kernel.js' ) ) );
  const shader = await import( pathToFileURL( path.join( tmp, 'compiled', 'shader.js' ) ) );
  const generator = await import( pathToFileURL( path.join( tmp, 'compiled', 'generator.js' ) ) );
  assert.equal( typeof generator.generateGSA, 'function' );
  const data = kernel.createKernel( 32 ); assert.ok( data.taps.length > 0 ); assert.equal( data.taps.length % 4, 0 );
  assert.match( shader.createShader( 128, 32, data.fs, 32, 2 ), /@compute/ );
  fs.appendFileSync( path.join( source, 'shader.ts' ), '\n// tampered' );
  assert.throws( () => prepare( path.join( tmp, 'copy' ), compiler, path.join( tmp, 'bad' ) ), /source differs/ );
  assert.equal( fs.existsSync( path.join( tmp, 'bad' ) ), false );
 } finally { fs.rmSync( tmp, { recursive: true, force: true } ); }
} );
