import test from 'node:test';
import assert from 'node:assert/strict';
import { caseForPasses, validateFullPreflight } from './phase3-epsilon-preflight-checks.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
test( 'preflight accepts only registered 128-square 16-pass f32 epsilon case', () => {
 const c = caseForPasses( 16 );
 assert.deepEqual( [ c.size, c.seed, c.passes, c.epsilon ], [ 128, 2, 16, Math.fround( 2e-6 ) ] );
 const config = fullScheduleOptions( c.size, c.seed, c.epsilon, c.passes, c.step );
 assert.equal( config.pairs.length, 2048 );
 assert.throws( () => caseForPasses( 4 ) );
 assert.throws( () => validateFullPreflight( { config: { ...config, epsilon: Math.fround( 1e-5 ) }, trace: [], finalPhases: [] }, 16 ), /Unexpected correctness case/ );
 assert.throws( () => validateFullPreflight( { config, trace: [], finalPhases: [] }, 16 ) );
} );
