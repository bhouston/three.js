import { createPhaseMask } from './phase3-phase-reference.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { makeSchedule } from './phase3-tile-schedule.mjs';
import { replayPhaseTrace } from './phase3-trace-replay.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Adapt a raw full-schedule trace to the independent color/full-energy oracle. */
export function prepareColorAudit( result ) {
 const { config, trace, finalPhases } = result || {};
 const expected = fullScheduleOptions( config?.size, config?.seed, config?.epsilon, config?.passes, config?.step );
 if ( expected.epsilon !== Math.fround( 2e-6 ) || expected.step !== GOLDEN_STEP ) throw new Error( 'Color audit requires the registered epsilon and golden step.' );
 if ( config.pairsPerPass !== expected.pairsPerPass || JSON.stringify( config.pairs ) !== JSON.stringify( expected.pairs ) || ! Array.isArray( trace ) || trace.length !== expected.pairs.length ) throw new Error( 'Schedule or trace order/coverage differs.' );
 const initial = createPhaseMask( expected.size, expected.seed );
 if ( ! ( finalPhases instanceof Uint32Array ) || finalPhases.length !== initial.phases.length ) throw new Error( 'Invalid final phases.' );
 const colors = makeSchedule( expected.size, 4, expected.seed );
 const passes = [], nestedTrace = []; let index = 0;
 for ( let pass = 0; pass < expected.passes; pass ++ ) {
  const passColors = [], passTrace = [];
  for ( const color of colors ) {
   const pairs = [], rows = [];
   for ( const pair of color ) {
    if ( JSON.stringify( expected.pairs[ index ] ) !== JSON.stringify( pair ) ) throw new Error( 'Unexpected deterministic pair order.' );
    const row = trace[ index ++ ];
    if ( ! row || ! Number.isFinite( row.delta ) || ! Object.is( Math.fround( row.delta ), row.delta ) || row.status !== 0 || ! Number.isSafeInteger( row.affected ) || row.affected < 1 || typeof row.accepted !== 'boolean' || row.accepted !== ( row.delta < -expected.epsilon ) ) throw new Error( 'Invalid trace row or strict acceptance.' );
    pairs.push( [ ...pair ] ); rows.push( { pair: [ ...pair ], delta: row.delta, affectedPixels: row.affected, status: row.status, accepted: row.accepted } );
   }
   passColors.push( pairs ); passTrace.push( rows );
  }
  passes.push( passColors ); nestedTrace.push( passTrace );
 }
 return { size: expected.size, root: expected.seed, passes, trace: nestedTrace, outputRanks: initial.ranks, outputPhases: finalPhases.slice() };
}

export function auditFullScheduleColors( result ) {
 return replayPhaseTrace( prepareColorAudit( result ) );
}
