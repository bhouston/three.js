import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { makeSchedule } from './phase3-tile-schedule.mjs';
import { replayPhaseTrace } from './phase3-trace-replay.mjs';

function fixture( passes ) {
 const mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pass of passes ) {
  const colors = [];
  for ( const color of pass ) {
   const rows = color.map( pair => {
    const local = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( local.delta );
    return { pair: [ ...pair ], status: 0, delta, affectedPixels: local.affectedPixels, accepted: delta < -2e-6 };
   } );
   for ( const entry of rows ) if ( entry.accepted ) swapTilePhases( mask, ...entry.pair );
   colors.push( rows );
  }
  trace.push( colors );
 }
 return { size: 64, root: 1, passes, trace, outputRanks: mask.ranks, outputPhases: mask.phases };
}

test( 'replays wrapped and overlapping single-pair colors and checks full invariants', () => {
 const state = fixture( [ [ [ [ 0, 1 ] ], [ [ 0, 7 ] ], [ [ 0, 63 ] ] ] ] );
 const result = replayPhaseTrace( state );
 assert.equal( result.proposals, 3 );
 assert.ok( result.finalEnergy <= result.initialEnergy + 1e-12 );
 assert.deepEqual( result.framesChecked, [ 0, 1, 3, 4294967296 ] );
} );

test( 'validates a disjoint multi-pair color against independent full energies', () => {
 const color = makeSchedule( 64, 4, 1 ).find( item => item.length > 1 );
 assert.ok( color );
 const state = fixture( [ [ color.slice( 0, 2 ) ] ] );
 const result = replayPhaseTrace( state );
 assert.equal( result.proposals, 2 );
} );

test( 'replays an accepted move into the exact final state', () => {
 const state = fixture( [ [ [ [ 1, 21 ] ] ] ] );
 assert.equal( replayPhaseTrace( state ).acceptedCount, 1 );
} );

test( 'rejects wrong delta, count, status, acceptance, coverage and output state', () => {
 const make = () => fixture( [ [ [ [ 0, 1 ] ] ] ] );
 let state = make(); state.trace[ 0 ][ 0 ][ 0 ].delta = Math.fround( .1 );
 assert.throws( () => replayPhaseTrace( state ), /delta/ );
 state = make(); state.trace[ 0 ][ 0 ][ 0 ].affectedPixels ++;
 assert.throws( () => replayPhaseTrace( state ), /count/ );
 state = make(); state.trace[ 0 ][ 0 ][ 0 ].status = 1;
 assert.throws( () => replayPhaseTrace( state ), /Invalid trace/ );
 state = make(); state.trace[ 0 ][ 0 ][ 0 ].accepted = ! state.trace[ 0 ][ 0 ][ 0 ].accepted;
 assert.throws( () => replayPhaseTrace( state ), /strict threshold/ );
 state = make(); state.trace[ 0 ][ 0 ].pop();
 assert.throws( () => replayPhaseTrace( state ), /coverage/ );
 state = make(); state.outputRanks[ 0 ] ^= 1;
 assert.throws( () => replayPhaseTrace( state ), /ranks/ );
 state = make(); state.outputPhases[ 0 ] ^= 1;
 assert.throws( () => replayPhaseTrace( state ), /phases/ );
} );

test( 'rejects duplicate, conflicting and reordered trace pairs', () => {
 let state = fixture( [ [ [ [ 0, 1 ] ] ] ] );
 state.trace[ 0 ][ 0 ][ 0 ].pair.reverse();
 assert.throws( () => replayPhaseTrace( state ), /pair order/ );
 state = fixture( [ [ [ [ 0, 1 ] ] ] ] );
 state.passes[ 0 ] = [ [ [ 0, 1 ], [ 7, 20 ] ] ];
 assert.throws( () => replayPhaseTrace( state ), /Conflicting/ );
 state = fixture( [ [ [ [ 0, 1 ] ] ] ] );
 state.passes[ 0 ] = [ [ [ 0, 1 ] ], [ [ 1, 0 ] ] ];
 assert.throws( () => replayPhaseTrace( state ), /Duplicate/ );
} );
