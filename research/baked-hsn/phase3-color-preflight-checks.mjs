import { GOLDEN_STEP } from './steps.js';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { replayFullSchedule } from './phase3-full-schedule-replay.mjs';

export function checkTraceRow( a, b, epsilon, historical = false ) {
 if ( ! a || ! b || ( historical ? ( a.status !== undefined || b.status !== undefined ) : ( a.status !== 0 || b.status !== 0 ) ) || ! Number.isFinite( a.delta ) || ! Object.is( Math.fround( a.delta ), a.delta ) || ! Number.isInteger( a.affected ) || a.affected < 1 || typeof a.accepted !== 'boolean' || a.accepted !== ( a.delta < -epsilon ) || ! Object.is( a.delta, b.delta ) || a.affected !== b.affected || a.accepted !== b.accepted ) throw new Error( 'Trace differs or invalid.' );
}
export function checkSerialColor( size, seed, serial, color, { historical = false } = {} ) {
 const expected = fullScheduleOptions( size, seed, 2e-6, 1, GOLDEN_STEP );
 for ( const result of [ serial, color ] ) {
  if ( JSON.stringify( result?.config ) !== JSON.stringify( expected ) || ! Array.isArray( result.trace ) || result.trace.length !== expected.pairs.length || ! Array.isArray( result.finalPhases ) || result.finalPhases.length !== ( size / 8 ) ** 2 || result.finalPhases.some( n => ! Number.isInteger( n ) || n < 0 || n > 0xffffffff ) ) throw new Error( 'Invalid config, trace or phase coverage.' );
 }
 let nearest = Infinity, nearBoundary = 0;
 for ( let i = 0; i < serial.trace.length; i ++ ) {
  const a = serial.trace[ i ], b = color.trace[ i ];
  try { checkTraceRow( a, b, expected.epsilon, historical ); } catch ( error ) { throw new Error( `Trace differs or invalid at ${i}.`, { cause: error } ); }
  const distance = Math.abs( a.delta + expected.epsilon ); nearest = Math.min( nearest, distance ); if ( distance <= 2e-7 ) nearBoundary ++;
 }
 if ( serial.finalPhases.some( ( n, i ) => n !== color.finalPhases[ i ] ) ) throw new Error( 'Final phases differ.' );
 const replays = [ serial, color ].map( result => replayFullSchedule( { ...result, finalPhases: Uint32Array.from( result.finalPhases ) }, 2e-6 ) );
 return { historicalStatusUnavailable: historical, moves: serial.trace.length, exactTrace: true, exactPhases: true, epsilon: expected.epsilon, boundaryWindow: 2e-7, nearBoundary, nearestBoundary: nearest, replays };
}
