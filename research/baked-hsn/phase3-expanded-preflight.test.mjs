import test from 'node:test';
import assert from 'node:assert/strict';
import { caseForPasses, validateFullPreflight } from './phase3-expanded-preflight-checks.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'zero and four passes replay and reject corrupted saved state', () => {
 for ( const passes of [ 0, 4 ] ) {
  const c = caseForPasses( passes ), config = fullScheduleOptions( c.size, c.seed, c.epsilon, c.passes, c.step ), mask = createPhaseMask( c.size, c.seed ), trace = [];
  for ( const [ a, b ] of config.pairs ) {
   const row = localPhaseSwapDelta( mask, a, b, { step: config.step } ), delta = Math.fround( row.delta ), accepted = delta < -config.epsilon;
   trace.push( { delta, affected: row.affectedPixels, accepted } );
   if ( accepted ) swapTilePhases( mask, a, b );
  }
  const data = { config, trace, finalPhases: Array.from( mask.phases ) };
  assert.equal( trace.length, passes * 128 );
  assert.equal( validateFullPreflight( JSON.parse( JSON.stringify( data ) ), passes ).replayPassed, true );
  const corrupted = [ ...data.finalPhases ]; corrupted[ 0 ] = ( corrupted[ 0 ] ^ 1 ) >>> 0;
  assert.throws( () => validateFullPreflight( { ...data, finalPhases: corrupted }, passes ) );
  assert.throws( () => validateFullPreflight( { ...data, config: { ...config, seed: 1 } }, passes ) );
  if ( passes ) assert.throws( () => validateFullPreflight( { ...data, trace: trace.slice( 1 ) }, passes ) );
 }
 assert.throws( () => caseForPasses( 1 ) );
} );
