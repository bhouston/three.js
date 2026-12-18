import test from 'node:test';
import assert from 'node:assert/strict';
import { SCALAR_COUNT, quantizeScalarVolume, scalarAtlasIndex, sampleScalarVolume } from './common-scalar-playback.mjs';

test( '8-bit output uses floor and midpoint, with fail-closed input checks', () => {
 const values = new Float32Array( SCALAR_COUNT );
 values.set( [ 0, 1 / 256 - 2 ** -32, 1 / 256, .5, 1 - 2 ** -24 ] );
 const bytes = quantizeScalarVolume( values );
 assert.deepEqual( Array.from( bytes.slice( 0, 5 ) ), [ 0, 0, 1, 128, 255 ] );
 assert.equal( sampleScalarVolume( bytes, 0, 0, 0 ), .5 / 256 );
 assert.equal( sampleScalarVolume( bytes, 2, 0, 0 ), 1.5 / 256 );
 assert.throws( () => quantizeScalarVolume( new Float32Array( 1 ) ) );
 assert.throws( () => quantizeScalarVolume( new Float64Array( SCALAR_COUNT ) ) );
 for ( const bad of [ -1, 1, NaN, Infinity, -Infinity ] ) {
  values[ 0 ] = bad;
  assert.throws( () => quantizeScalarVolume( values ) );
 }
} );

test( 'literal cycle, coordinate, and high-frame address vectors', () => {
 // frame, x, y, expected z/y/x volume index; manually derived modulo 128.
 const vectors = [
  [ 0, 0, 0, 0 ], [ 31, 0, 0, 507904 ], [ 32, 0, 0, 9125 ],
  [ 63, 0, 0, 517029 ], [ 64, 0, 0, 1866 ], [ 32, -1, -1, 8996 ],
  [ 4096, 0, 0, 0 ], [ 0xffffffff, 0, 0, 515291 ]
 ];
 for ( const [ frame, x, y, expected ] of vectors ) assert.equal( scalarAtlasIndex( x, y, frame ), expected );
 assert.equal( scalarAtlasIndex( Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, 32 ), scalarAtlasIndex( 127, -127, 32 ) );
 for ( const frame of [ -1, 0x100000000, 1.5, NaN, Infinity ] ) assert.throws( () => scalarAtlasIndex( 0, 0, frame ) );
 assert.throws( () => scalarAtlasIndex( Number.MAX_SAFE_INTEGER + 1, 0, 0 ) );
 assert.throws( () => sampleScalarVolume( new Uint8Array( 1 ), 0, 0, 0 ) );
} );
