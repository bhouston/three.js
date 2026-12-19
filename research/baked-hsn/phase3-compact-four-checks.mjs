import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { replayFullSchedule } from './phase3-full-schedule-replay.mjs';
import { checkTraceRow } from './phase3-color-preflight-checks.mjs';
import { GOLDEN_STEP } from './steps.js';
export function checkCompactFour( data ) {
 const expected = fullScheduleOptions( 128, 2, Math.fround( 2e-6 ), 4, GOLDEN_STEP );
 for ( const r of [ data?.color, data?.compact ] ) {
  if ( JSON.stringify( r?.config ) !== JSON.stringify( expected ) || ! Array.isArray( r.trace ) || r.trace.length !== expected.pairs.length || ! Array.isArray( r.finalPhases ) || r.finalPhases.length !== 256 || r.finalPhases.some( n => ! Number.isInteger( n ) || n < 0 || n > 0xffffffff ) ) throw new Error( 'Invalid four-pass coverage.' );
 }
 for ( let i = 0; i < expected.pairs.length; i ++ ) checkTraceRow( data.color.trace[ i ], data.compact.trace[ i ], expected.epsilon );
 if ( data.color.finalPhases.some( ( n, i ) => n !== data.compact.finalPhases[ i ] ) ) throw new Error( 'Final phases differ.' );
 const replays = [ data.color, data.compact ].map( r => replayFullSchedule( { ...r, finalPhases: Uint32Array.from( r.finalPhases ) }, 2e-6 ) );
 const perPass = Array.from( { length: 4 }, ( _, pass ) => ( { pass, moves: expected.pairsPerPass, accepted: data.color.trace.slice( pass * expected.pairsPerPass, ( pass + 1 ) * expected.pairsPerPass ).filter( row => row.accepted ).length } ) );
 return { exactTrace: true, exactPhases: true, replays, perPass };
}
