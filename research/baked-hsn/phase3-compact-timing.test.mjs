import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureFixedWork, verifyPilotEvidence, validatePilotSamples, ORDER, WARMUP } from './phase3-compact-timing-contract.mjs';

test( 'warmups and counterbalanced fixed-work samples have queue drains around timing', async () => {
 const events = []; let clock = 0;
 const rows = await measureFixedWork( { drain: async () => events.push( 'drain' ), now: () => { events.push( 'clock' ); return clock ++; }, run: async arm => events.push( arm ) } );
 assert.deepEqual( rows, ORDER.map( arm => ( { arm, elapsedMs: 1 } ) ) );
 assert.deepEqual( events, [ ...WARMUP, ...ORDER ].flatMap( arm => [ 'drain', 'clock', arm, 'drain', 'clock' ] ) );
 assert.deepEqual( validatePilotSamples( rows ), rows ); assert.throws( () => validatePilotSamples( rows.slice( 1 ) ), /order/ );
 await assert.rejects( () => measureFixedWork( { drain: async () => {}, run: async () => {}, now: () => --clock } ), /timing/ );
} );
test( 'correctness gate rejects altered sources, browser and software adapter', () => {
 const adapter = { vendor: 'nvidia', architecture: 'test', device: 'test', description: 'test', isFallbackAdapter: false }, pins = { x: 'hash' }, report = { status: 'complete', result: { size: 64, seed: 1, chromeSha256: 'chrome', adapter, sourcePins: pins, checks: { color: { exactTrace: true, exactPhases: true, historicalStatusUnavailable: false, replays: [ {}, {} ] }, compact: { exactTrace: true, exactPhases: true, historicalStatusUnavailable: false, replays: [ {}, {} ] } } } };
 assert.equal( verifyPilotEvidence( report, 64, 1, pins, 'chrome' ), adapter );
 assert.throws( () => verifyPilotEvidence( report, 128, 1, pins, 'chrome' ), /correctness/ );
 assert.throws( () => verifyPilotEvidence( report, 64, 1, { x: 'different' }, 'chrome' ), /pin/ );
 assert.throws( () => verifyPilotEvidence( report, 64, 1, pins, 'different' ), /correctness/ );
 report.result.checks.compact.historicalStatusUnavailable = true; assert.throws( () => verifyPilotEvidence( report, 64, 1, pins, 'chrome' ), /correctness/ );
 report.result.checks.compact.historicalStatusUnavailable = false; adapter.description = 'SwiftShader'; assert.throws( () => verifyPilotEvidence( report, 64, 1, pins, 'chrome' ), /correctness/ );
} );
