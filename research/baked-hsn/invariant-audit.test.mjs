import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { hsnBits, hsnPhase, hsnRank } from './hsn.js';
import { GOLDEN_STEP } from './steps.js';

const UINT32 = 2 ** 32;
const ROTATIONS = [ 0, 1, 255, 256, 0x40000000, 0x7fffffff, 0xffffffff, 0x9e3779b9 ];

function inspectBlock( x0, y0, size, seed, rotation ) {

 const q = size * size, stride = UINT32 / q;
 const values = [];
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {

  const rank = hsnRank( x0 + x, y0 + y, seed );
  const phase = hsnPhase( x0 + x, y0 + y, seed );
  values.push( ( rank + phase + rotation ) >>> 0 );

 }
 const residues = new Set( values.map( value => value % stride ) );
 const strata = new Set( values.map( value => Math.floor( value / stride ) ) );
 assert.equal( residues.size, 1, 'equal residues imply exact cyclic spacing' );
 assert.equal( strata.size, q, 'one value in each fixed interval' );
 const truncated = values.map( value => value >>> 8 );
 assert.equal( new Set( truncated.map( value => value % ( stride / 256 ) ) ).size, 1, '24-bit cyclic spacing' );
 assert.equal( new Set( truncated.map( value => Math.floor( value / ( stride / 256 ) ) ) ).size, q, '24-bit occupancy' );

}

test( 'all aligned development blocks preserve exact cyclic spacing under chosen u32 rotations', () => {

 for ( const seed of [ 1, 2, 3, 4 ] ) for ( const rotation of ROTATIONS ) {

  for ( const size of [ 2, 4, 8 ] ) for ( let y = 0; y < 128; y += size ) for ( let x = 0; x < 128; x += size ) inspectBlock( x, y, size, seed, rotation );

 }

} );

test( 'integer playback equals shared rotation and wraps at 2^32 frames', () => {

 for ( const seed of [ 1, 2, 3, 4 ] ) for ( const frame of [ 0, 1, 13, 4000000000, 0xffffffff ] ) {

  for ( const [ x, y ] of [ [ 0, 0 ], [ 7, 7 ], [ 127, 127 ], [ 128, 0 ] ] ) {

   const expected = ( hsnBits( x, y, 0, seed ) + Math.imul( frame, GOLDEN_STEP ) ) >>> 0;
   assert.equal( hsnBits( x, y, frame, seed ), expected );
   assert.equal( hsnBits( x, y, frame + UINT32, seed ), expected );

  }

 }
 assert.notEqual( hsnBits( 0, 0, 4000000000, 1 ), hsnBits( 0, 0, 0, 1 ) );

} );

test( 'a repeated 128-square mask matches inside its tile but not in the neighboring tile', () => {

 for ( const seed of [ 1, 2, 3, 4 ] ) {

  let mismatches = 0;
  for ( let y = 0; y < 128; y ++ ) for ( let x = 0; x < 128; x ++ ) {

   const baked = hsnBits( x, y, 0, seed );
   assert.equal( baked, hsnBits( x % 128, y % 128, 0, seed ) );
   if ( ( baked >>> 8 ) !== ( hsnBits( x + 128, y, 0, seed ) >>> 8 ) ) mismatches ++;

  }
  assert.equal( mismatches, 128 * 128 );

 }

} );

test( 'matching top 24 bits at one frame does not imply matching after arbitrary rotation', () => {

 const a = 0, b = 1, rotation = 255;
 assert.equal( a >>> 8, b >>> 8 );
 assert.notEqual( ( ( a + rotation ) >>> 0 ) >>> 8, ( ( b + rotation ) >>> 0 ) >>> 8 );

} );
