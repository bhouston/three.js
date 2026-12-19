/* global structuredClone */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { TEXTURE_WRITE_WGSL, TEXTURE_READ_WGSL } from './phase3-texture-io.mjs';
import { verifyTexturePreflight } from './phase3-texture-preflight.mjs';
import { runTextureIoPreflight } from './phase3-texture-preflight-page.mjs';
import { describeTextureError } from './phase3-texture-errors.mjs';

function synthetic() {
 const rows = [];
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2 ] ) for ( const frame of [ 0, 4000000000 ] ) {
  const expected = materializePhaseMask( createPhaseMask( size, seed ), frame ), bytes = Buffer.alloc( expected.length * 16 );
  expected.forEach( ( value, i ) => bytes.writeUInt32LE( value, i * 16 ) );
  rows.push( { size, seed, frame, rgbaBytesBase64: bytes.toString( 'base64' ) } );
 }
 return { adapter: { vendor: 'nvidia', isFallbackAdapter: false }, rows };
}
test( 'both shader stages use integer texture store/load', () => {
 assert.match( TEXTURE_WRITE_WGSL, /texture_storage_2d<rgba32uint, write>/ ); assert.match( TEXTURE_WRITE_WGSL, /textureStore/ );
 assert.match( TEXTURE_READ_WGSL, /texture_2d<u32>/ ); assert.match( TEXTURE_READ_WGSL, /textureLoad/ );
} );
test( 'independent CPU checker detects corrupted words, channels and cases', () => {
 const data = synthetic(); assert.equal( verifyTexturePreflight( data ).rows.length, 8 );
 for ( const offset of [ 0, 4, 8, 12 ] ) {
  const bad = structuredClone( data ), bytes = Buffer.from( bad.rows[ 0 ].rgbaBytesBase64, 'base64' ); bytes[ offset ] ^= 1;
  bad.rows[ 0 ].rgbaBytesBase64 = bytes.toString( 'base64' ); assert.throws( () => verifyTexturePreflight( bad ), /mismatch/ );
 }
 const badBase64 = structuredClone( data ); badBase64.rows[ 0 ].rgbaBytesBase64 += '\n'; assert.throws( () => verifyTexturePreflight( badBase64 ), /base64/ );
 const missing = structuredClone( data ); missing.rows.pop(); assert.throws( () => verifyTexturePreflight( missing ), /coverage/ );
 const duplicate = structuredClone( data ); duplicate.rows[ 0 ] = duplicate.rows[ 1 ]; assert.throws( () => verifyTexturePreflight( duplicate ), /Duplicate/ );
 const fallback = structuredClone( data ); fallback.adapter.isFallbackAdapter = true; assert.throws( () => verifyTexturePreflight( fallback ), /Physical/ );
} );
test( 'mock shader compile failure closes scopes and destroys device', async () => {
 const old = Object.getOwnPropertyDescriptor( globalThis, 'navigator' ), events = [];
 const device = { lost: new Promise( () => {} ), queue: { async onSubmittedWorkDone() { events.push( 'drain' ); } },
  addEventListener() {}, removeEventListener() {}, pushErrorScope() { events.push( 'push' ); }, async popErrorScope() { events.push( 'pop' ); return null; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: [ { type: 'error', lineNum: 1, linePos: 1, message: 'synthetic failure' } ] }; } }; },
  destroy() { events.push( 'destroy' ); } };
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => ( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } ) } } } );
 try { await assert.rejects( runTextureIoPreflight(), /synthetic failure/ ); assert.equal( events.filter( v => v === 'pop' ).length, 3 ); assert.equal( events.at( -1 ), 'destroy' ); }
 finally { if ( old ) Object.defineProperty( globalThis, 'navigator', old ); else delete globalThis.navigator; }
} );


test( 'nested browser errors preserve compiler, validation and cleanup causes', async () => {
 const old = Object.getOwnPropertyDescriptor( globalThis, 'navigator' ); let pops = 0, destroyed = false;
 const device = { lost: new Promise( () => {} ), queue: { async onSubmittedWorkDone() {} },
  addEventListener() {}, removeEventListener() {}, pushErrorScope() {}, async popErrorScope() { pops ++; return pops === 1 ? { message: 'invalid texture format' } : null; },
  createShaderModule() { return { async getCompilationInfo() { return { messages: [ { type: 'error', lineNum: 4, linePos: 2, message: 'bad shader token' } ] }; } }; },
  destroy() { destroyed = true; } };
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { gpu: { requestAdapter: async () => ( { info: { vendor: 'nvidia', isFallbackAdapter: false }, requestDevice: async () => device } ) } } } );
 try {
  let caught; try { await runTextureIoPreflight(); } catch ( error ) { caught = error; }
  assert.ok( caught instanceof AggregateError );
  const text = JSON.stringify( describeTextureError( caught ) );
  assert.match( text, /shader compilation/ ); assert.match( text, /bad shader token/ ); assert.match( text, /validation scope/ ); assert.match( text, /invalid texture format/ );
  assert.equal( pops, 3 ); assert.ok( destroyed );
 } finally { if ( old ) Object.defineProperty( globalThis, 'navigator', old ); else delete globalThis.navigator; }
} );
