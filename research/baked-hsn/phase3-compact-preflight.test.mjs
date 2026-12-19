import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCompactComparison } from './phase3-compact-preflight-checks.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'three complete traces retain status, match and independently replay', () => {
 const config = fullScheduleOptions( 64, 1, 2e-6, 1 ), mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pair of config.pairs ) { const value = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( value.delta ), accepted = delta < -config.epsilon; trace.push( { delta, affected: value.affectedPixels, status: 0, accepted } ); if ( accepted ) swapTilePhases( mask, ...pair ); }
 const make = () => ( { config, trace: trace.map( row => ( { ...row } ) ), finalPhases: Array.from( mask.phases ) } );
 const data = { serial: make(), color: make(), compact: make() }, checks = checkCompactComparison( 64, 1, data );
 assert.equal( checks.color.exactTrace, true ); assert.equal( checks.compact.replays.length, 2 );
 data.compact.trace[ 0 ].status = 1; assert.throws( () => checkCompactComparison( 64, 1, data ), /Trace/ );
 data.compact.trace[ 0 ].status = 0; data.compact.finalPhases[ 0 ] ^= 1; assert.throws( () => checkCompactComparison( 64, 1, data ), /phases/ );
} );
