/** Verify scalar atlas extraction and playback against the pinned HSN reference.
 * Usage: node common-scalar-fast-check.mjs PYTHON HSN_CHECKOUT
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { SCALAR_COUNT, quantizeScalarVolume, scalarAtlasIndex, sampleScalarVolume } from './common-scalar-playback.mjs';

const [ python, checkout ] = process.argv.slice( 2 );
if ( ! python || ! checkout || process.argv.length !== 4 ) throw new Error( 'Expected PYTHON HSN_CHECKOUT' );
const reference = JSON.parse( execFileSync( python, [ fileURLToPath( new URL( './fast_scalar_reference_vectors.py', import.meta.url ) ), checkout ], { maxBuffer: 2 * 1024 * 1024 } ).toString( 'utf8' ) );
const raw = Buffer.from( reference.scalar_base64, 'base64' );
const digest = createHash( 'sha256' ).update( raw ).digest( 'hex' );
if ( raw.length !== SCALAR_COUNT || digest !== reference.scalar_sha256 ) throw new Error( 'Extracted scalar bytes failed verification.' );
const bytes = new Uint8Array( raw );
const floatMidpoints = Float32Array.from( bytes, b => ( b + .5 ) / 256 );
const encoded = quantizeScalarVolume( floatMidpoints );
if ( ! Buffer.from( encoded ).equals( raw ) ) throw new Error( 'Scalar midpoint re-encoding differs.' );
for ( const v of reference.vectors ) {
 const actualIndex = scalarAtlasIndex( v.x, v.y, v.frame );
 const expectedIndex = ( v.z * 128 + v.py ) * 128 + v.px;
 if ( actualIndex !== expectedIndex || bytes[ actualIndex ] !== v.byte || sampleScalarVolume( bytes, v.x, v.y, v.frame ) !== v.value ) throw new Error( `FAST playback mismatch at ${JSON.stringify( v )}` );
}
console.log( JSON.stringify( { source_sha256: reference.source_sha256, scalar_sha256: digest,
 scalar_length: bytes.length, midpoint_roundtrip_count: bytes.length, vector_count: reference.vectors.length,
 vectors: reference.vectors, scope: 'CPU fixed FAST atlas and pinned scalar reference; no optimizer, GPU or quality evaluation' }, null, 2 ) );
