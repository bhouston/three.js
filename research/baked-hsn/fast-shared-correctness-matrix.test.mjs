import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedCorrectnessMatrix, assessSharedCorrectnessCoverage } from './fast-shared-correctness-matrix.mjs';
import { proposedSharedDeviceSchedule } from './fast-shared-device-proposal.mjs';

test( 'minimal fixed-work matrix covers every arm and position at both steps for each root', () => {
 const rows = sharedCorrectnessMatrix(), schedule = proposedSharedDeviceSchedule();
 assert.equal( rows.length, 24 ); assert.equal( new Set( rows.map( x => `${ x.block }:${ x.steps }` ) ).size, 24 );
 for ( let root = 1; root <= 4; root ++ ) for ( const steps of [ 0, root < 3 ? 100 : 2 ] ) {
  const group = rows.filter( x => x.root === root && x.steps === steps ); assert.equal( group.length, 3 );
  for ( const arm of [ 'hsn', 'white', 'stratified' ] ) assert.deepEqual( group.map( row => row.arms.indexOf( arm ) ).sort(), [ 0, 1, 2 ] );
  for ( const row of group ) assert.deepEqual( row.arms, schedule[ row.block ].arms );
 }
} );
test( 'coverage is explicit, rejects duplicates, unknowns and unaudited records', () => {
 const rows = sharedCorrectnessMatrix(), evidence = rows.map( row => ( { block: row.block, steps: row.steps, status: 'independently-audited-complete', auditSha256: 'a'.repeat( 64 ) } ) );
 assert.equal( assessSharedCorrectnessCoverage( evidence.slice( 1 ) ).coverageComplete, false );
 assert.equal( assessSharedCorrectnessCoverage( evidence ).coverageComplete, true );
 assert.throws( () => assessSharedCorrectnessCoverage( [ evidence[ 0 ], evidence[ 0 ] ] ), /duplicate/ );
 assert.throws( () => assessSharedCorrectnessCoverage( [ { ...evidence[ 0 ], steps: 999 } ] ), /Unexpected/ );
 assert.throws( () => assessSharedCorrectnessCoverage( [ { ...evidence[ 0 ], status: 'complete' } ] ), /unaudited/ );
 assert.throws( () => assessSharedCorrectnessCoverage( [ { ...evidence[ 0 ], auditSha256: 'bad' } ] ), /unaudited/ );
} );
