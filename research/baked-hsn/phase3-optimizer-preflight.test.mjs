import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { parsePreflightCase, checkOptimizerResult, PREFLIGHT_DELTA_TOLERANCE } from './phase3-optimizer-preflight-checks.mjs';
import { SOURCE_PINS } from './phase3-optimizer-preflight-pins.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { optimizerOptions } from './phase3-serial-optimizer-contract.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'only registered development cases and fixed f32 margins are accepted', () => {
 assert.equal( parsePreflightCase( '128', '4', '4' ).moveLimit, 4 );
 for ( const args of [ [ '32', '1', '1' ], [ '64', '5', '1' ], [ '64', '1', '2' ], [ '064', '1', '1' ] ] ) assert.throws( () => parsePreflightCase( ...args ) );
 assert.equal( PREFLIGHT_DELTA_TOLERANCE, 2e-6 );
} );

test( 'CPU oracle replay, whole histogram, spacing and float thresholds reject corrupted results', () => {
 const expected = parsePreflightCase( '64', '2', '1' ), config = optimizerOptions( expected.size, expected.seed, expected.epsilon, expected.step, expected.moveLimit );
 const mask = createPhaseMask( config.size, config.seed ), [ a, b ] = config.pairs[ 0 ], cpu = localPhaseSwapDelta( mask, a, b );
 const delta = Math.fround( cpu.delta ), accepted = delta < -config.epsilon;
 if ( accepted ) swapTilePhases( mask, a, b );
 const data = { config, trace: [ { delta, affected: cpu.affectedPixels, accepted } ], finalPhases: Array.from( mask.phases ) };
 const checks = checkOptimizerResult( data, expected );
 assert.equal( checks.replayPassed, true ); assert.equal( checks.accepted, Number( accepted ) ); assert.equal( checks.thresholdChecks, 64 * 64 * 5 * 7 );
 const phases = [ ...data.finalPhases ]; phases[ 0 ] ^= 1;
 assert.throws( () => checkOptimizerResult( { ...data, finalPhases: phases }, expected ) );
 assert.throws( () => checkOptimizerResult( { ...data, trace: [ { ...data.trace[ 0 ], delta: NaN } ] }, expected ) );
 assert.throws( () => checkOptimizerResult( { ...data, config: { ...config, seed: 3 } }, expected ) );
} );

test( 'preflight source pins match checked in input bytes', async () => {
 for ( const [ name, expected ] of Object.entries( SOURCE_PINS ) ) {
  const text = ( await readFile( new URL( './' + name, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  assert.equal( createHash( 'sha256' ).update( text ).digest( 'hex' ), expected, name );
 }
} );
