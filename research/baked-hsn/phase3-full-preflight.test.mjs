import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { CASE, DELTA_TOLERANCE, validateFullPreflight } from './phase3-full-preflight-checks.mjs';
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'fixed one-pass case replays CPU-generated f32 trace and rejects corruption', () => {
 const config = fullScheduleOptions( CASE.size, CASE.seed, CASE.epsilon, CASE.passes, CASE.step ), mask = createPhaseMask( CASE.size, CASE.seed );
 const trace = [];
 for ( const [ a, b ] of config.pairs ) {
  const row = localPhaseSwapDelta( mask, a, b, { step: config.step } ), delta = Math.fround( row.delta ), accepted = delta < -config.epsilon;
  trace.push( { delta, affected: row.affectedPixels, accepted } );
  if ( accepted ) swapTilePhases( mask, a, b );
 }
 const data = { config, trace, finalPhases: Array.from( mask.phases ) }, result = validateFullPreflight( data );
 assert.equal( config.pairs.length, 32 ); assert.equal( result.replayPassed, true ); assert.equal( result.thresholdChecks, 64 * 64 * 5 * 7 );
 const corrupted = [ ...data.finalPhases ]; corrupted[ 0 ] ^= 1;
 assert.throws( () => validateFullPreflight( { ...data, finalPhases: corrupted } ) );
 assert.throws( () => validateFullPreflight( { ...data, config: { ...config, passes: 4 } } ) );
 assert.throws( () => validateFullPreflight( { ...data, trace: [] } ) );
 assert.equal( DELTA_TOLERANCE, 2e-6 );
} );

test( 'all pinned source bytes agree with checked-in dependencies', async () => {
 for ( const [ name, expected ] of Object.entries( SOURCE_PINS ) ) {
  const text = ( await readFile( new URL( './' + name, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  assert.equal( createHash( 'sha256' ).update( text ).digest( 'hex' ), expected, name );
 }
} );
