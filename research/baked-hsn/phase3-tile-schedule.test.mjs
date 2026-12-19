import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSchedule, tileInfluence, validateSchedule } from './phase3-tile-schedule.mjs';

// Independent brute force: each output pixel is affected if any source pixel
// in the tile lies within periodic Chebyshev distance radius.
function brute( size, radius, tile ) {
 const side = size / 8, tx = tile % side * 8, ty = Math.floor( tile / side ) * 8;
 const result = new Set();
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
  let hit = false;
  for ( let sy = ty; sy < ty + 8 && ! hit; sy ++ ) for ( let sx = tx; sx < tx + 8; sx ++ ) {
   const dx = Math.abs( x - sx ), dy = Math.abs( y - sy );
   if ( Math.min( dx, size - dx ) <= radius && Math.min( dy, size - dy ) <= radius ) { hit = true; break; }
  }
  if ( hit ) result.add( y * size + x );
 }
 return result;
}

function overlap( a, b ) { return [ ...a ].some( v => b.has( v ) ); }

test( 'periodic influence agrees with independent pixel brute force at edges and corners', () => {
 for ( const radius of [ 0, 1, 4, 8, 64 ] ) for ( const tile of [ 0, 1, 7, 8, 27, 56, 63 ] ) {
  assert.deepEqual( tileInfluence( 64, radius, tile ), brute( 64, radius, tile ) );
 }
} );

test( 'all generated colors are pairwise disjoint under brute-force toroidal footprints', () => {
 for ( const size of [ 64, 128 ] ) for ( const root of [ 1, 2, 3, 4 ] ) {
  const colors = makeSchedule( size, 4, root ), tiles = colors.flat( 2 );
  assert.deepEqual( colors, makeSchedule( size, 4, root ) );
  assert.equal( tiles.length, ( size / 8 ) ** 2 );
  assert.equal( new Set( tiles ).size, tiles.length );
  const cache = new Map();
  for ( const tile of tiles ) cache.set( tile, brute( size, 4, tile ) );
  for ( const color of colors ) for ( let i = 0; i < color.length; i ++ ) for ( let j = i + 1; j < color.length; j ++ ) {
   for ( const a of color[ i ] ) for ( const b of color[ j ] ) assert.equal( overlap( cache.get( a ), cache.get( b ) ), false );
  }
  assert.equal( validateSchedule( size, 4, colors ), true );
 }
} );

test( 'validator rejects wrap conflicts, self pairs, duplicates and malformed inputs', () => {
 // Tile 0 and tile 7 touch across the left/right seam. Tile 0 and 63 touch at the corner.
 assert.throws( () => validateSchedule( 64, 4, [ [ [ 0, 20 ], [ 7, 36 ] ] ] ), /Conflicting/ );
 assert.throws( () => validateSchedule( 64, 4, [ [ [ 0, 20 ], [ 63, 36 ] ] ] ), /Conflicting/ );
 assert.throws( () => validateSchedule( 64, 4, [ [ [ 1, 1 ] ] ] ), /distinct/ );
 assert.throws( () => validateSchedule( 64, 4, [ [ [ 1, 2 ] ], [ [ 2, 1 ] ] ] ), /Duplicate/ );
 for ( const pair of [ [ -1, 1 ], [ 0, 64 ], [ 0, 1.5 ], [ 0 ], null ] ) assert.throws( () => validateSchedule( 64, 4, [ [ pair ] ] ) );
 assert.throws( () => makeSchedule( 64, -1, 1 ), /nonnegative/ );
 assert.throws( () => makeSchedule( 64, 4, 5 ), /root/ );
 assert.throws( () => makeSchedule( 24, 4, 1 ), /even/ );
 assert.throws( () => validateSchedule( 64, 4, [ [] ] ), /nonempty/ );
} );

test( 'overlap within a single pair is allowed and endpoint reuse in different colors is serial', () => {
 assert.equal( validateSchedule( 64, 4, [ [ [ 0, 1 ] ], [ [ 0, 2 ] ] ] ), true );
 assert.throws( () => validateSchedule( 64, 4, [ [ [ 0, 1 ], [ 0, 2 ] ] ] ), /Conflicting/ );
} );
