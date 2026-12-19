import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { makeFastBudgetOpen } from './fast-single-budget-bridge.mjs';
import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { runSingleBudget } from './single-budget-control.mjs';

function mock( fail = '' ) {
 let time = 0, step = 0, closed = 0, verified = 0;
 const values = new Float32Array( 128 * 128 * 32 );
 const device = { queue: { onSubmittedWorkDone: async () => {} }, pushErrorScope() {}, async popErrorScope() { return null; }, addEventListener() {}, removeEventListener() {}, lost: new Promise( () => {} ) };
 const options = { initialize: async acquire => { acquire( device ); if ( fail === 'setup' ) throw new Error( 'setup' ); return { device, advance: async () => { step ++; time += 4; }, snapshot: async () => ( { values, step } ) }; },
  verify: async () => { verified ++; time += 1; if ( fail === 'verify' ) throw new Error( 'verify' ); },
  cleanup: async () => { closed ++; if ( fail === 'cleanup' ) throw new Error( 'cleanup' ); } };
 return { options, now: () => time, get closed() { return closed; }, get verified() { return verified; } };
}

test( 'FAST lifecycle bridge composes with single-budget deadline', async () => {
 const h = mock(); const open = makeFastBudgetOpen( h.options );
 const result = await runSingleBudget( { budgetMs: 10, now: h.now, open } );
 assert.equal( result.result.step, 2 ); assert.equal( result.acceptedMs, 9 ); assert.equal( h.verified, 1 ); assert.equal( h.closed, 1 );
 await assert.rejects( runSingleBudget( { budgetMs: 10, now: h.now, open } ), /fresh FAST page/ );
} );

test( 'registered setup and validation failures cannot skip cleanup', async () => {
 for ( const fail of [ 'setup', 'verify', 'cleanup' ] ) {
  const h = mock( fail );
  await assert.rejects( runSingleBudget( { budgetMs: 10, now: h.now, open: makeFastBudgetOpen( h.options ) } ), new RegExp( fail ) );
  assert.equal( h.closed, 1 );
 }
} );

test( 'source instrumentation rejects mutations and reflects enabled study guard', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const page = instrumentFastSingleBudget( source );
 assert.match( page, /const approved = true/ );
 assert.match( page, /registerSingleDevice\( device \)/ );
 assert.match( page, /await runSingleBudget\( \{ budgetMs, open \} \)/ );
 assert.throws( () => instrumentFastSingleBudget( source + 'x' ), /Unreviewed/ );
 assert.equal( instrumentFastSingleBudget( source.replace( /\r?\n/g, '\r\n' ) ), page );
} );
