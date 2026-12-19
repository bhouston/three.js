/** Compare the formatted modules against pinned TypeScript source, without a GPU. */
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createKernel } from './gsa-kernel.js';
import { createShader } from './gsa-shader.js';

const [ checkout, typescriptPath ] = process.argv.slice( 2 );
if ( ! checkout || ! typescriptPath ) throw new Error( 'Expected GSA_CHECKOUT TYPESCRIPT_MODULE_PATH' );
const require = createRequire( import.meta.url );
const ts = require( resolve( typescriptPath ) );
const hashes = { kernel: 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c', shader: 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078' };
const original = {};
for ( const name of [ 'kernel', 'shader' ] ) {
 const source = readFileSync( resolve( checkout, 'packages/three-gsa/src', `${ name }.ts` ), 'utf8' ).replace( /\r\n/g, '\n' );
 assert.equal( createHash( 'sha256' ).update( source ).digest( 'hex' ), hashes[ name ], `${ name } source hash` );
 const js = ts.transpileModule( source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } } ).outputText;
 original[ name ] = await import( `data:text/javascript;base64,${ Buffer.from( js ).toString( 'base64' ) }` );
}
for ( const depth of [ 2, 4, 32, 128 ] ) {
 const a = createKernel( depth ), b = original.kernel.createKernel( depth );
 assert.equal( a.fs, b.fs ); assert.deepEqual( a.weights, b.weights ); assert.deepEqual( a.taps, b.taps );
}
for ( const size of [ 8, 32, 128 ] ) for ( const depth of [ 2, 4, 32 ] ) for ( const fs of [ 0, 2, 4, 8 ] ) {
 const wx = size >= 32 ? 32 : 8, wy = size >= 32 ? 2 : 8;
 assert.equal( createShader( size, depth, fs, wx, wy ), original.shader.createShader( size, depth, fs, wx, wy ) );
}
console.log( 'PASS pinned GSA source hashes, four kernel depths and 36 exact WGSL strings' );
