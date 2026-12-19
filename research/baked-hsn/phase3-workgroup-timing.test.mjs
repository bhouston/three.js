import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureFixedWork, verifyPilotEvidence, validatePilotSamples, validateTimedResult, ORDER, WARMUP } from './phase3-workgroup-timing-contract.mjs';

test( 'warmups and counterbalanced samples drain before and after complete work', async () => {
 const events = []; let clock = 0;
 const rows = await measureFixedWork( { drain: async () => events.push( 'drain' ), now: () => { events.push( 'clock' ); return clock ++; }, run: async arm => events.push( arm ) } );
 assert.deepEqual( rows, ORDER.map( arm => ( { arm, elapsedMs: 1 } ) ) );
 assert.deepEqual( events, [ ...WARMUP, ...ORDER ].flatMap( arm => [ 'drain', 'clock', arm, 'drain', 'clock' ] ) );
 assert.deepEqual( validatePilotSamples( rows ), rows ); assert.throws( () => validatePilotSamples( rows.slice( 1 ) ), /order/ );
 await assert.rejects( () => measureFixedWork( { drain: async () => {}, run: async () => {}, now: () => --clock } ), /timing/ );
} );
test( 'correctness evidence gate fails closed', () => {
 const adapter = { vendor: 'nvidia', architecture: 'test', device: 'test', description: 'test', isFallbackAdapter: false }, pins = { x: 'hash' }, report = { status: 'complete', result: { size: 64, seed: 1, chromeSha256: 'chrome', adapter, sourcePins: pins, checks: { exactDecisions: true, exactPhases: true, audits: [ {}, {} ] } } };
 assert.equal( verifyPilotEvidence( report, 64, 1, pins, 'chrome' ), adapter );
 assert.throws( () => verifyPilotEvidence( report, 128, 1, pins, 'chrome' ), /correctness/ );
 assert.throws( () => verifyPilotEvidence( report, 64, 1, { x: 'different' }, 'chrome' ), /pin/ );
 assert.throws( () => verifyPilotEvidence( report, 64, 1, pins, 'different' ), /correctness/ );
 adapter.description = 'SwiftShader'; assert.throws( () => verifyPilotEvidence( report, 64, 1, pins, 'chrome' ), /correctness/ );
} );
test( 'each timed invocation must retain decisions, phases and tolerant deltas', () => {
 const result = { config: { epsilon: Math.fround( 2e-6 ) }, trace: [ { delta: 0, status: 0, affected: 512, accepted: false } ], finalPhases: [ 1, 2 ] };
 validateTimedResult( { ...result, finalPhases: Uint32Array.from( result.finalPhases ) }, result );
 assert.throws( () => validateTimedResult( { ...result, finalPhases: [ 2, 1 ] }, result ), /phases/ );
 assert.throws( () => validateTimedResult( { ...result, trace: [ { ...result.trace[ 0 ], accepted: true } ] }, result ) );
 assert.throws( () => validateTimedResult( { ...result, trace: [] }, result ), /coverage/ );
} );
