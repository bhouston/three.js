/* global structuredClone */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { verifyPhaseDeltaResults } from './phase3-phase-delta-preflight.mjs';
import { runPhaseDeltaGpuPreflight } from './phase3-phase-delta-preflight-page.mjs';

function synthetic() {
 const rows = [];
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2 ] ) {
  const side = size / 8, mask = createPhaseMask( size, seed );
  for ( const [ label, b ] of [ [ 'disjoint', side / 2 ], [ 'adjacent', 1 ], [ 'wrap-edge', side - 1 ], [ 'wrap-corner', side * side - 1 ] ] ) {
   const value = localPhaseSwapDelta( mask, 0, b ); rows.push( { size, seed, label, a: 0, b, status: 0, delta: value.delta, affected: value.affectedPixels } );
  }
 }
 return { adapter: { vendor: 'nvidia', isFallbackAdapter: false }, rows, invalid: [ { mode: 'self', status: 1, affected: 0, delta: 0 }, { mode: 'short-ranks', status: 1, affected: 0, delta: 0 }, { mode: 'bad-tile', status: 1, affected: 0, delta: 0 } ] };
}
test( 'CPU verifier independently rejects delta, coverage and invalid-case corruption', () => {
 const data = synthetic(); assert.equal( verifyPhaseDeltaResults( data ).rows.length, 16 );
 const changed = structuredClone( data ); changed.rows[ 0 ].delta += 1e-3; assert.throws( () => verifyPhaseDeltaResults( changed ), /delta mismatch/ );
 const missing = structuredClone( data ); missing.rows.pop(); assert.throws( () => verifyPhaseDeltaResults( missing ), /coverage/ );
 const duplicate = structuredClone( data ); duplicate.rows[ 0 ] = duplicate.rows[ 1 ]; assert.throws( () => verifyPhaseDeltaResults( duplicate ), /Duplicate/ );
 const badInvalid = structuredClone( data ); badInvalid.invalid[ 0 ].status = 0; assert.throws( () => verifyPhaseDeltaResults( badInvalid ), /fail closed/ );
 const fallback = structuredClone( data ); fallback.adapter.isFallbackAdapter = true; assert.throws( () => verifyPhaseDeltaResults( fallback ), /Physical/ );
} );
test( 'physical adapter check rejects fallback before device request', async () => {
 const old = Object.getOwnPropertyDescriptor( globalThis, 'navigator' ); let requested = false;
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => ( { info: { vendor: 'nvidia', isFallbackAdapter: true }, requestDevice: async () => { requested = true; } } ) } } } );
 try { await assert.rejects( runPhaseDeltaGpuPreflight(), /Physical/ ); assert.equal( requested, false ); }
 finally { if ( old ) Object.defineProperty( globalThis, 'navigator', old ); else delete globalThis.navigator; }
} );

test( 'compilation failure drains scopes and destroys the mocked device', async () => {
 const old = Object.getOwnPropertyDescriptor( globalThis, 'navigator' ), events = [];
 const device = { lost: new Promise( () => {} ), queue: { async onSubmittedWorkDone() { events.push( 'drain' ); } },
  addEventListener() { events.push( 'listen' ); }, removeEventListener() { events.push( 'unlisten' ); },
  pushErrorScope( name ) { events.push( `push:${name}` ); }, async popErrorScope() { events.push( 'pop' ); return null; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: [ { type: 'error', lineNum: 1, linePos: 2, message: 'synthetic compiler error' } ] }; } }; },
  destroy() { events.push( 'destroy' ); } };
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => ( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } ) } } } );
 try {
  await assert.rejects( runPhaseDeltaGpuPreflight(), /synthetic compiler error/ );
  assert.equal( events.filter( event => event === 'pop' ).length, 3 );
  assert.equal( events.at( -1 ), 'destroy' );
 } finally { if ( old ) Object.defineProperty( globalThis, 'navigator', old ); else delete globalThis.navigator; }
} );
