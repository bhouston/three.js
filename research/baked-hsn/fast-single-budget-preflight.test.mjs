import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL, URLSearchParams } from 'node:url';
import { Buffer } from 'node:buffer';
import vm from 'node:vm';
import { makeFastCorrectnessPage } from './fast-single-budget-preflight-page.mjs';
import { validateOptimizerState, compareFixedWork } from './fast-preflight-comparison.mjs';
import { makeSyntheticClock } from './fast-preflight-clock.mjs';
import { runSingleBudget } from './single-budget-control.mjs';
import { referenceFastInitialVolume } from './fast-preflight-reference.mjs';
import { makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH } from './volume-initializers.js';

test( 'preflight derives pinned page and reflects enabled study guard', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const page = makeFastCorrectnessPage( source );
 assert.match( page, /const approved = true/ );
 assert.match( page, /const now = \( function makeSyntheticClock/ );
 assert.match( page, /controllerState = \{ step: state.step, suppression: state.suppression, intervalSwaps: state.intervalSwaps \}/ );
 assert.match( page, /generator\.device !== actualDevice/ );
 assert.throws( () => makeFastCorrectnessPage( source + 'x' ), /Unreviewed/ );
} );

test( 'CPU reference reproduces pinned initializer bytes for development cases', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const fragment = source.split( 'const initialize = async () => {' )[ 1 ].split( 'const adapter = await navigator.gpu.requestAdapter();' )[ 0 ];
 for ( const seed of [ 1, 4 ] ) for ( const initializer of [ 'stratified', 'hsn', 'white' ] ) {
  const context = { URLSearchParams, location: { search: `?size=128&depth=32&seed=${ seed }&initializer=${ initializer }` }, document: { getElementById: () => ( { textContent: '' } ) }, makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH };
  const actual = vm.runInNewContext( `( () => { ${ fragment }\n return values; } )()`, context );
  const expected = referenceFastInitialVolume( initializer, seed );
  assert.deepEqual( Buffer.from( actual.buffer ), Buffer.from( expected.buffer ) );
 }
 assert.throws( () => referenceFastInitialVolume( 'hsn', 5 ) );
} );


test( 'synthetic clocks drive exactly 100 and 107 completed iterations', async () => {
 for ( const steps of [ 2, 100, 107 ] ) {
  let step = 0, closed = false;
  const values = new Float32Array( 128 * 128 * 32 );
  const backend = { queue: { onSubmittedWorkDone: async () => {} }, advance: async () => { step ++; }, snapshot: async () => ( { step, values } ), close: async () => { closed = true; } };
  const result = await runSingleBudget( { budgetMs: 10, now: makeSyntheticClock( steps ), open: async register => { register( backend ); return backend; } } );
  assert.equal( result.result.step, steps ); assert.equal( result.checkpoints.length, steps + 1 );
  assert.equal( result.checkpoints.at( - 1 ).completedMs, 8 ); assert.equal( result.acceptedMs, 9 ); assert.ok( closed );
 }
 assert.throws( () => makeSyntheticClock( 101 ) );
} );


test( 'suppression and interval-swap boundary mismatches are rejected', () => {
 const a = validateOptimizerState( { step: 100, suppression: 4, intervalSwaps: 0 }, 100 );
 const b = validateOptimizerState( { step: 107, suppression: 4, intervalSwaps: 12 }, 107 );
 assert.throws( () => validateOptimizerState( { ...a, intervalSwaps: 1 }, 100 ) );
 assert.throws( () => validateOptimizerState( { ...b, suppression: 3 }, 107 ) );
 assert.doesNotThrow( () => compareFixedWork( { sha256: 'x', optimizerState: b }, { sha256: 'x', optimizerState: { ...b } } ) );
 assert.throws( () => compareFixedWork( { sha256: 'x', optimizerState: b }, { sha256: 'x', optimizerState: { ...b, intervalSwaps: 13 } } ) );
 assert.throws( () => compareFixedWork( { sha256: 'x', optimizerState: a }, { sha256: 'y', optimizerState: a } ) );
} );
