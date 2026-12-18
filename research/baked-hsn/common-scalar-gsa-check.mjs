import process from 'node:process';
import { Buffer } from 'node:buffer';
import console from 'node:console';
/** Compare the common scalar reference with pinned GSA CPU source directly.
 * Usage: node common-scalar-gsa-check.mjs THREE_GSA_CHECKOUT
 * Requires Node with built-in TypeScript stripping.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCALAR_COUNT, quantizeScalarVolume, scalarAtlasIndex, sampleScalarVolume } from './common-scalar-playback.mjs';

if ( process.argv.length !== 3 ) throw new Error( 'Expected THREE_GSA_CHECKOUT' );
const source = resolve( process.argv[ 2 ], 'packages/three-gsa/src/index.ts' );
const raw = readFileSync( source );
const digest = createHash( 'sha256' ).update( raw.toString( 'utf8' ).replaceAll( '\r\n', '\n' ) ).digest( 'hex' );
if ( digest !== '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256' ) throw new Error( 'GSA source hash differs.' );
const gsa = await import( pathToFileURL( source ).href );
const values = new Float32Array( SCALAR_COUNT );
for ( let i = 0; i < values.length; i ++ ) values[ i ] = ( ( i * 73 ) % 256 + .25 ) / 256;
values.set( [ 0, 1 / 256 - 2 ** -32, 1 / 256, .5, 1 - 2 ** -24 ] );
const expected = gsa.quantizeGSA( { size: 128, depth: 32, values } );
const actual = quantizeScalarVolume( values );
if ( ! Buffer.from( actual ).equals( Buffer.from( expected ) ) ) throw new Error( 'GSA quantization differs.' );
const vectors = [];
for ( const frame of [ 0, 1, 31, 32, 33, 63, 64, 127, 4095, 4096, 0xffffffff ] ) for ( const [ x, y ] of [ [ 0, 0 ], [ 127, 127 ], [ -1, -1 ], [ 128, 257 ], [ 37, 71 ] ] ) {
 const index = gsa.atlasIndex( 128, 32, x, y, frame );
 const value = gsa.sampleGSA( expected, 128, 32, x, y, frame );
 if ( scalarAtlasIndex( x, y, frame ) !== index || sampleScalarVolume( actual, x, y, frame ) !== value ) throw new Error( `GSA playback mismatch: ${frame}/${x}/${y}` );
 vectors.push( { frame, x, y, index, byte: expected[ index ], value } );
}
for ( const bad of [ -1, 1, NaN, Infinity, -Infinity ] ) {
 values[ 0 ] = bad;
 for ( const fn of [ () => gsa.quantizeGSA( { size: 128, depth: 32, values } ), () => quantizeScalarVolume( values ) ] ) {
  let rejected = false; try { fn(); } catch { rejected = true; }
  if ( ! rejected ) throw new Error( 'Invalid quantization input was accepted.' );
 }
}
console.log( JSON.stringify( { gsa_source: 'packages/three-gsa/src/index.ts', source_sha256_lf: digest,
 synthetic_volume_length: values.length, quantization_values_checked: expected.length,
 encoded_sha256: createHash( 'sha256' ).update( expected ).digest( 'hex' ), vector_count: vectors.length, vectors,
 invalid_values_rejected: [ '-1', '1', 'NaN', 'Infinity', '-Infinity' ],
 scope: 'Synthetic CPU GSA source check; no optimizer, GPU or quality evaluation' }, null, 2 ) );
