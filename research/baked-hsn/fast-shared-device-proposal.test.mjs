import test from 'node:test';
import assert from 'node:assert/strict';
import { proposedSharedDeviceSchedule, assertSharedDeviceStudyEnabled } from './fast-shared-device-proposal.mjs';

test( 'development blocks are complete, unique, and counterbalanced within each root and budget', () => {
 const blocks = proposedSharedDeviceSchedule();
 assert.equal( blocks.length, 48 );
 assert.equal( new Set( blocks.map( b => `${ b.root }/${ b.repetition }/${ b.budgetMs }` ) ).size, 48 );
 for ( const root of [ 1, 2, 3, 4 ] ) for ( const budget of [ 10, 30, 100, 1000 ] ) {
  const selected = blocks.filter( b => b.root === root && b.budgetMs === budget );
  assert.deepEqual( selected.map( b => b.repetition ), [ 0, 1, 2 ] );
  for ( let i = 0; i < 3; i ++ ) assert.deepEqual( selected.map( b => b.arms[ i ] ).sort(), [ 'hsn', 'stratified', 'white' ] );
 }
 assert.throws( assertSharedDeviceStudyEnabled, /not frozen/ );
} );
