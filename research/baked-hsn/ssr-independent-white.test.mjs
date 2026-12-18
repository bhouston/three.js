import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { hashUint } from './hsn.js';

function whiteBits( x, y, frame, runSeed, dimensionSeed, k ) {

 const salt = Math.imul( runSeed, 0x9e3779b1 ) >>> 0;
 const frameHash = ( hashUint( frame ) ^ salt ) >>> 0;
 const dim = Math.imul( dimensionSeed * 4 + k + 1, 0x68bc21eb ) >>> 0;
 return hashUint( Math.imul( x, 0x9e3779b1 ) ^ Math.imul( y, 0x85ebca77 ) ^ ( ( frameHash + dim ) >>> 0 ) ) >>> 8;

}

test( 'captured shader uses an independent run salt, not a frame offset', () => {

 const source = readFileSync( new URL( './ssr-independent-white.js', import.meta.url ), 'utf8' );
 assert.match( source, /hashUint\( uint\( sampleIndex \) \)\.bitXor\( uint\( Math\.imul\( runSeed, 0x9e3779b1 \) >>> 0 \) \)/ );
 assert.doesNotMatch( source, /uint\( sampleIndex \)\.add\( uint\( runSeed \) \)/ );
 for ( const offset of [ - 3, - 2, - 1, 0, 1, 2, 3 ] ) {

  let identical = true;
  for ( let t = 4; t < 68; t ++ ) identical &&= whiteBits( 10, 11, t, 1, 47, 0 ) === whiteBits( 10, 11, t + offset, 2, 47, 0 );
  assert.equal( identical, false, `run seed 2 must not reproduce seed 1 with frame offset ${offset}` );

 }
 assert.notEqual( whiteBits( 10, 11, 128, 1, 47, 0 ), whiteBits( 10, 11, 128, 2, 47, 0 ) );

} );
