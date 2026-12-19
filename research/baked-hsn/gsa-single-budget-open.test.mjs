import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gsaSingleBudgetOpen } from './gsa-single-budget-open.mjs';
import { runSingleBudget } from './single-budget-control.mjs';

function fake( options = {} ) {
 const events = []; let resolveLost, handler;
 const device = { queue: { async onSubmittedWorkDone() { events.push( 'drain' ); } }, lost: new Promise( resolve => { resolveLost = resolve; } ),
  addEventListener( name, fn ) { assert.equal( name, 'uncapturederror' ); handler = fn; events.push( 'listen' ); },
  removeEventListener() { events.push( 'unlisten' ); }, destroy() { events.push( 'device-destroy' ); } };
 let step = 0;
 const makeAdapter = args => { events.push( 'construct' ); assert.equal( args.maxBatch, 1 ); assert.equal( args.seed, 9 ); return {
  async initialize() { events.push( 'init' ); if ( options.initFails ) throw new Error( 'init fail' ); },
  async advance() { events.push( 'advance' ); step ++; if ( options.lose ) { resolveLost( { message: 'lost' } ); await Promise.resolve(); } if ( options.uncaptured ) handler( { error: { message: 'bad shader' } } ); },
  async snapshot() { events.push( 'snapshot' ); return { iteration: step, values: new Float32Array( 128 * 128 * 32 ).fill( .5 ) }; },
  async destroy() { events.push( 'adapter-destroy' ); if ( options.closeFails ) throw new Error( 'close fail' ); }
 }; };
 const open = gsaSingleBudgetOpen( { acquire: async () => device, verifyDevice: async d => { assert.equal( d, device ); events.push( 'verify' ); }, createKernel() {}, createShader() {}, seed: 9, makeAdapter } );
 return { open, events };
}

test( 'controller integration registers ownership before setup and closes adapter and device', async () => {
 const { open, events } = fake(); let clock = 0;
 const result = await runSingleBudget( { budgetMs: 10, open, now: () => ( clock += 3 ) } );
 assert.equal( result.checkpoints.length, 3 ); assert.equal( result.result, null ); assert.ok( result.late );
 assert.equal( events.filter( e => e === 'advance' ).length, 2 );
 assert.ok( events.indexOf( 'adapter-destroy' ) < events.indexOf( 'device-destroy' ) );
} );

test( 'initialization failure still destroys registered resources', async () => {
 const { open, events } = fake( { initFails: true } );
 await assert.rejects( runSingleBudget( { budgetMs: 10, open, now: () => 0 } ), /init fail/ );
 assert.ok( events.includes( 'adapter-destroy' ) ); assert.ok( events.includes( 'device-destroy' ) );
} );

test( 'device loss and uncaptured errors reject, then release device', async () => {
 for ( const options of [ { lose: true }, { uncaptured: true } ] ) {
  const { open, events } = fake( options ); let clock = 0;
  await assert.rejects( runSingleBudget( { budgetMs: 10, open, now: () => clock ++ } ), /failed|lost|shader/i );
  assert.ok( events.includes( 'adapter-destroy' ) ); assert.ok( events.includes( 'device-destroy' ) );
 }
} );

test( 'step-limit and cleanup failures release the device', async () => {
 const { events, open } = fake( { closeFails: true } );
 await assert.rejects( runSingleBudget( { budgetMs: 10, open, now: () => 10, maxSteps: 1 } ), /Step limit|failed|close fail/i );
 assert.ok( events.includes( 'device-destroy' ) );
} );

