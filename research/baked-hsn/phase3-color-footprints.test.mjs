import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorPlan } from './phase3-color-optimizer-contract.mjs';
import { tileInfluence } from './phase3-tile-schedule.mjs';

test( 'all development schedules have disjoint periodic footprints within each color', () => {
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2, 3, 4 ] ) {
  const plan = colorPlan( size, seed, 2e-6, 1 );
  for ( const { offset, count } of plan.commands ) {
   const seen = new Set();
   for ( const pair of plan.config.pairs.slice( offset, offset + count ) ) {
    const own = new Set( [ ...tileInfluence( size, 4, pair[ 0 ] ), ...tileInfluence( size, 4, pair[ 1 ] ) ] );
    for ( const pixel of own ) assert.equal( seen.has( pixel ), false );
    for ( const pixel of own ) seen.add( pixel );
   }
  }
 }
} );
