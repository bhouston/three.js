import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { scalarAtlasIndex } from './common-scalar-playback.mjs';

const report = JSON.parse( readFileSync( new URL( './common-scalar-fast-check.json', import.meta.url ), 'utf8' ) );

test( 'recorded fixed FAST scalar vectors cover stack seams and exact values', () => {
 assert.equal( report.scalar_length, 524288 );
 assert.equal( report.midpoint_roundtrip_count, 524288 );
 assert.equal( report.vector_count, 55 );
 assert.equal( report.vectors.length, 55 );
 assert.deepEqual( [ ...new Set( report.vectors.map( v => v.frame ) ) ], [ 0, 1, 31, 32, 33, 63, 64, 127, 4095, 4096, 0xffffffff ] );
 for ( const v of report.vectors ) {
  assert.equal( scalarAtlasIndex( v.x, v.y, v.frame ), ( v.z * 128 + v.py ) * 128 + v.px );
  assert.equal( v.value, ( v.byte + .5 ) / 256 );
 }
} );
