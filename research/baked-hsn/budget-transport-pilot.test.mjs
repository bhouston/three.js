import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { makePilotPages, normalizedPinned } from './budget-transport-pilot-page.mjs';
import { installPilotWitness } from './budget-transport-pilot-witness.mjs';
import { captureFastSingleBudgetTransport } from './fast-single-budget-browser.mjs';

const setGlobals = values => {
 const old = new Map();
 for ( const [ key, value ] of Object.entries( values ) ) { old.set( key, Object.getOwnPropertyDescriptor( globalThis, key ) ); Object.defineProperty( globalThis, key, { configurable: true, writable: true, value } ); }
 return () => { for ( const [ key, descriptor ] of old ) { if ( descriptor ) Object.defineProperty( globalThis, key, descriptor ); else delete globalThis[ key ]; } };
};

test( 'in-memory pages allow only fixed synthetic pilot with explicitly enabled source guards', async () => {
 const fast = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const gsa = await readFile( new URL( './gsa-single-budget-bridge.html', import.meta.url ), 'utf8' );
 const pages = makePilotPages( fast, gsa );
 assert.match( pages.fast, /Pilot accepts only HSN seed 1/ ); assert.match( pages.gsa, /Pilot accepts only GSA seed 1/ );
 for ( const page of [ pages.fast, pages.gsa ] ) assert.match( page, /ticks = \[ 0, 0, 4, 8, 9 \]/ );
 assert.match( gsa, /const EXECUTION_ENABLED = true/ );
 assert.throws( () => makePilotPages( fast + 'x', gsa ) );
 assert.throws( () => normalizedPinned( 'gsa-single-budget-bridge.html', gsa + 'x' ) );
} );

test( 'witness binds device, rejects fallback and observes failure teardown', async () => {
 const device = { queue: { onSubmittedWorkDone: async () => {} }, destroy() {} };
 const adapter = { info: { vendor: 'nvidia', architecture: 'pascal', device: '', description: '', isFallbackAdapter: false }, requestDevice: async () => device };
 const fakeWindow = {}, restore = setGlobals( { window: fakeWindow, navigator: { gpu: { requestAdapter: async () => adapter } } } );
 try {
  installPilotWitness( true );
  const acquired = await ( await globalThis.navigator.gpu.requestAdapter() ).requestDevice();
  await assert.rejects( acquired.queue.onSubmittedWorkDone(), /synthetic pilot queue failure/ ); acquired.destroy();
  assert.equal( fakeWindow.__pilotTrace.adapters, 1 ); assert.equal( fakeWindow.__pilotTrace.devices, 1 ); assert.equal( fakeWindow.__pilotTrace.destroyed, 1 ); assert.equal( fakeWindow.__pilotTrace.injected, true );
 } finally { restore(); }
 const fallback = setGlobals( { window: {}, navigator: { gpu: { requestAdapter: async () => ( { info: { vendor: 'nvidia', isFallbackAdapter: true } } ) } } } );
 try { installPilotWitness( false ); await assert.rejects( globalThis.navigator.gpu.requestAdapter(), /Physical adapter/ ); } finally { fallback(); }
} );

test( 'actual shared FAST browser transport produces canonical complete bytes', async () => {
 const values = new Float32Array( 128 * 128 * 32 );
 const restore = setGlobals( { window: { btoa: globalThis.btoa, runFASTSingleBudget: async () => ( { result: { values } } ) } } );
 try {
  const output = await captureFastSingleBudgetTransport( 10 );
  assert.equal( output.result.values, undefined ); assert.deepEqual( Buffer.from( output.result.base64, 'base64' ), Buffer.from( values.buffer ) );
 } finally { restore(); }
} );
