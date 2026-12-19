import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTraceRow, checkSerialColor } from './phase3-color-preflight-checks.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'strict acceptance at adjacent f32 epsilon boundary and mismatches', () => {
 const epsilon = Math.fround( 2e-6 ), bits = new Uint32Array( new Float32Array( [ -epsilon ] ).buffer );
 const at = new Float32Array( bits.buffer )[ 0 ]; bits[ 0 ] ++; const below = new Float32Array( bits.buffer )[ 0 ]; bits[ 0 ] -= 2; const above = new Float32Array( bits.buffer )[ 0 ];
 for ( const delta of [ above, at, below ] ) { const row = { delta, affected: 256, status: 0, accepted: delta < -epsilon }; checkTraceRow( row, { ...row }, epsilon ); assert.throws( () => checkTraceRow( row, { ...row, accepted: ! row.accepted }, epsilon ), /Trace/ ); }
 const absent = { delta: at, affected: 256, accepted: false };
 assert.throws( () => checkTraceRow( absent, absent, epsilon ), /Trace/ );
 checkTraceRow( absent, absent, epsilon, true );
 assert.throws( () => checkTraceRow( { ...absent, status: 1 }, { ...absent, status: 1 }, epsilon ), /Trace/ );
 assert.throws( () => checkTraceRow( { ...absent, status: 0 }, { ...absent, status: 0 }, epsilon, true ), /Trace/ );
 assert.equal( at < -epsilon, false ); assert.equal( below < -epsilon, true ); assert.equal( above < -epsilon, false );
} );
test( 'complete serial/color trace and independent CPU replays reject mismatches', () => {
 const config = fullScheduleOptions( 64, 1, 2e-6, 1 ), mask = createPhaseMask( 64, 1 ), trace = [];
 for ( const pair of config.pairs ) { const local = localPhaseSwapDelta( mask, ...pair ), delta = Math.fround( local.delta ), accepted = delta < -config.epsilon; trace.push( { delta, affected: local.affectedPixels, status: 0, accepted } ); if ( accepted ) swapTilePhases( mask, ...pair ); }
 const serial = { config, trace, finalPhases: Array.from( mask.phases ) }, color = { config, trace: trace.map( row => ( { ...row } ) ), finalPhases: Array.from( mask.phases ) };
 const result = checkSerialColor( 64, 1, serial, color ); assert.equal( result.replays.length, 2 );
 color.trace[ 0 ].delta = Math.fround( color.trace[ 0 ].delta + 1 ); assert.throws( () => checkSerialColor( 64, 1, serial, color ), /Trace/ );
 color.trace[ 0 ] = { ...trace[ 0 ] }; color.finalPhases[ 0 ] ^= 1; assert.throws( () => checkSerialColor( 64, 1, serial, color ), /phases/ );
} );
