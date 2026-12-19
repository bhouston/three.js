import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { fullPhaseEnergy, localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';

/** Independent CPU replay of all passes; never trusts a caller-supplied move ordering. */
export function replayFullSchedule( result, deltaTolerance ) {
 if ( ! Number.isFinite( deltaTolerance ) || deltaTolerance < 0 ) throw new RangeError( 'A reviewed finite delta tolerance is required.' );
 const { config, trace, finalPhases } = result || {};
 const expected = fullScheduleOptions( config?.size, config?.seed, config?.epsilon, config?.passes, config?.step );
 if ( config.pairsPerPass !== expected.pairsPerPass || JSON.stringify( config.pairs ) !== JSON.stringify( expected.pairs ) || ! Array.isArray( trace ) || trace.length !== expected.pairs.length || ! ( finalPhases instanceof Uint32Array ) ) throw new Error( 'Invalid full schedule or trace.' );
 const mask = createPhaseMask( expected.size, expected.seed ), initialEnergy = fullPhaseEnergy( mask, { step: expected.step } );
 let accepted = 0, deltaSum = 0, maxError = 0;
 for ( let i = 0; i < trace.length; i ++ ) {
  const row = trace[ i ], [ a, b ] = expected.pairs[ i ];
  if ( ! row || ! Number.isFinite( row.delta ) || ! Object.is( Math.fround( row.delta ), row.delta ) || ! Number.isSafeInteger( row.affected ) || typeof row.accepted !== 'boolean' || row.accepted !== ( row.delta < -expected.epsilon ) ) throw new Error( `Invalid trace row ${ i }.` );
  const cpu = localPhaseSwapDelta( mask, a, b, { step: expected.step } ), error = Math.abs( row.delta - cpu.delta );
  if ( cpu.affectedPixels !== row.affected || error > deltaTolerance ) throw new Error( `CPU/GPU delta disagreement at ${ i }.` );
  maxError = Math.max( maxError, error );
  if ( row.accepted ) {
   if ( ! ( cpu.delta < 0 ) ) throw new Error( `CPU oracle rejects accepted move ${ i }.` );
   swapTilePhases( mask, a, b ); accepted ++; deltaSum += cpu.delta;
  }
 }
 if ( finalPhases.length !== mask.phases.length || ! finalPhases.every( ( value, i ) => value === mask.phases[ i ] ) ) throw new Error( 'Final phase buffer differs from CPU trace replay.' );
 const finalEnergy = fullPhaseEnergy( mask, { step: expected.step } ), numericalTolerance = Math.max( 1e-12, deltaTolerance * Math.max( 1, accepted ) );
 if ( finalEnergy > initialEnergy + numericalTolerance || Math.abs( finalEnergy - initialEnergy - deltaSum ) > numericalTolerance ) throw new Error( 'Independent full-energy verification failed.' );
 return { initialEnergy, finalEnergy, accepted, maxDeltaError: maxError, numericalTolerance };
}
