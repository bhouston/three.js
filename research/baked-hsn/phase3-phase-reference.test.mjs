import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { createPhaseMask, swapTilePhases, materializePhaseMask } from './phase3-phase-reference.mjs';
import { hsnBits } from './hsn.js';
import { GOLDEN_STEP, R4_STEPS } from './steps.js';

function assertCircularSpacing( values, size ) {
 for ( const width of [ 2, 4, 8 ] ) {
  const expected = 0x100000000 / ( width * width );
  for ( let y = 0; y < size; y += width ) for ( let x = 0; x < size; x += width ) {
   const block = [];
   for ( let dy = 0; dy < width; dy ++ ) for ( let dx = 0; dx < width; dx ++ ) block.push( values[ ( y + dy ) * size + x + dx ] );
   block.sort( ( a, b ) => a - b );
   for ( let i = 0; i < block.length; i ++ ) assert.equal( ( block[ ( i + 1 ) % block.length ] - block[ i ] ) >>> 0, expected, `block=${ width } x=${ x } y=${ y }` );
  }
 }
}
const histogram = values => values.slice().sort();

test( 'reference HSN source matches the previously recorded normalized pin', async () => {
 const source = ( await readFile( new URL( './hsn.js', import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
 assert.equal( createHash( 'sha256' ).update( source ).digest( 'hex' ), 'c66152c28f2f8b60eaf44bed2b25182f7529cca7992d95d95eeacb85f41530c1' );
} );

test( 'rank and phase reproduce every pinned HSN value in the periodic domain', () => {
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2, 3, 4 ] ) {
  const mask = createPhaseMask( size, seed );
  for ( const frame of [ 0, 1, 4000000000, 0xffffffff, 0x100000000 ] ) {
   const result = materializePhaseMask( mask, frame );
   for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) assert.equal( result[ y * size + x ], hsnBits( x, y, frame, seed ), `size=${ size } seed=${ seed } frame=${ frame } x=${ x } y=${ y }` );
  }
 }
} );

test( 'aligned blocks remain circularly stratified and whole-mask histograms survive swaps at every tested frame', () => {
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2, 3, 4 ] ) {
  const mask = createPhaseMask( size, seed ), frames = [ 0, 1, 4000000000, 0xffffffff ];
  const before = frames.map( frame => materializePhaseMask( mask, frame ) );
  for ( const values of before ) assertCircularSpacing( values, size );
  const last = mask.phases.length - 1;
  for ( const [ a, b ] of [ [ 0, last ], [ 1, mask.phases.length - 2 ], [ 3, 17 ], [ 0, 1 ], [ 7, 15 ] ] ) swapTilePhases( mask, a, b );
  for ( let i = 0; i < frames.length; i ++ ) {
   const values = materializePhaseMask( mask, frames[ i ] );
   assertCircularSpacing( values, size );
   assert.deepEqual( histogram( values ), histogram( before[ i ] ) );
  }
 }
} );

test( 'integer time wraps at 2^32 and does not generally repeat at four billion', () => {
 const mask = createPhaseMask( 64, 1 );
 for ( const step of [ GOLDEN_STEP, ...R4_STEPS ] ) {
  assert.deepEqual( materializePhaseMask( mask, 0, step ), materializePhaseMask( mask, 0x100000000, step ) );
  assert.notEqual( materializePhaseMask( mask, 0, step )[ 0 ], materializePhaseMask( mask, 4000000000, step )[ 0 ] );
 }
 const evenStep = 0x80000000;
 assert.deepEqual( materializePhaseMask( mask, 0, evenStep ), materializePhaseMask( mask, 2, evenStep ) );
 assert.notEqual( materializePhaseMask( mask, 0, evenStep )[ 0 ], materializePhaseMask( mask, 1, evenStep )[ 0 ] );
 assert.notEqual( materializePhaseMask( mask, 0 )[ 0 ], hsnBits( 64, 0, 0, 1 ) );
} );

test( 'invalid inputs and self-swaps are rejected', () => {
 assert.throws( () => createPhaseMask( 32, 1 ) ); assert.throws( () => createPhaseMask( 64, 5 ) );
 const mask = createPhaseMask( 64, 1 );
 for ( const [ a, b ] of [ [ 0, 0 ], [ -1, 1 ], [ 0, mask.phases.length ], [ 0.5, 1 ] ] ) assert.throws( () => swapTilePhases( mask, a, b ) );
 assert.throws( () => materializePhaseMask( mask, -1 ) ); assert.throws( () => materializePhaseMask( mask, 1.5 ) ); assert.throws( () => materializePhaseMask( mask, 0, 0x100000000 ) );
} );
