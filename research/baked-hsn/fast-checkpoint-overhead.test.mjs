import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { fixedWorkOrder, validateOverheadPair } from './fast-checkpoint-overhead-contract.mjs';
import { makeFastOverheadPage } from './fast-checkpoint-overhead-page.mjs';

test( 'fresh-arm order alternates and repeat counts are bounded', () => {
 assert.deepEqual( fixedWorkOrder( 3 ), [ [ 'direct', 'controller' ], [ 'controller', 'direct' ], [ 'direct', 'controller' ] ] );
 for ( const n of [ 2, 17, 3.5 ] ) assert.throws( () => fixedWorkOrder( n ) );
} );

test( 'requires valid 100-step state, physical adapter and equal output', () => {
 const direct = { elapsedMs: 100, externalMs: 150, sha256: 'a', optimizerState: { step: 100, suppression: 4, intervalSwaps: 0 }, adapter: { vendor: 'nvidia', architecture: 'pascal', device: '', isFallbackAdapter: false } };
 const controller = { ...direct, elapsedMs: 120 };
 assert.equal( validateOverheadPair( direct, controller ).differenceMs, 20 );
 assert.throws( () => validateOverheadPair( direct, { ...controller, sha256: 'b' } ) );
 assert.throws( () => validateOverheadPair( direct, { ...controller, optimizerState: { ...controller.optimizerState, intervalSwaps: 1 } } ) );
 assert.throws( () => validateOverheadPair( direct, { ...controller, adapter: { ...controller.adapter, isFallbackAdapter: true } } ) );
 assert.throws( () => validateOverheadPair( direct, { ...controller, elapsedMs: NaN } ) );
} );

test( 'generated comparison page applies monitored bridge to direct arm and reflects enabled study guard', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const page = makeFastOverheadPage( source );
 assert.match( page, /const approved = true/ );
 assert.match( page, /const backend = await open\( value => \{ registered = value; \} \)/ );
 assert.match( page, /await fixedWork\( mode, 100 \)/ );
 assert.throws( () => makeFastOverheadPage( source + 'x' ), /Unreviewed/ );
} );
