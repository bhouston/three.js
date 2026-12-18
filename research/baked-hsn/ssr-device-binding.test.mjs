/* global navigator, window, URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instrumentSsrScene, instrumentNoise4kScene, trackRendererDevices, requiresRendererDevice, validateRendererAdapter, referenceSeed, referenceJobsForMode } from './ssr-device-binding.mjs';

test( 'scene instrumentation requires one exact initialization marker', () => {
 const marker = '\tawait renderer.init();';
 assert.match( instrumentSsrScene( marker ), /renderer\.backend\.device/ );
 assert.throws( () => instrumentSsrScene( 'await renderer.init();' ) );
 assert.throws( () => instrumentSsrScene( `${ marker }\n${ marker }` ) );
} );

test( '4K page instrumentation requires exactly one initialization marker', () => {
 const marker = 'await renderer.init();';
 assert.match( instrumentNoise4kScene( `const renderer = {}; ${ marker }` ), /renderer\.backend\.device/ );
 assert.match( instrumentNoise4kScene( readFileSync( new URL( './measure_noise_4k.html', import.meta.url ), 'utf8' ) ), /__adapterForDevice\( renderer\.backend\.device \)/ );
 assert.throws( () => instrumentNoise4kScene( 'renderer.init();' ) );
 assert.throws( () => instrumentNoise4kScene( `${ marker } ${ marker }` ) );
} );

test( 'tracking binds actual device to creating adapter rather than a later adapter', async () => {
 const physical = { info: { vendor: 'nvidia', architecture: 'pascal', device: 'gpu0', description: '', isFallbackAdapter: false }, async requestDevice() { return {}; } };
 const other = { info: { vendor: 'other', architecture: 'x', device: 'gpu1', description: '', isFallbackAdapter: false }, async requestDevice() { return {}; } };
 const queue = [ physical, other ];
 Object.defineProperty( globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', gpu: { async requestAdapter() { return queue.shift(); } } } } );
 globalThis.window = {};
 try {
  trackRendererDevices();
  const firstAdapter = await navigator.gpu.requestAdapter();
  const rendererDevice = await firstAdapter.requestDevice();
  const nextAdapter = await navigator.gpu.requestAdapter();
  await nextAdapter.requestDevice();
  assert.equal( window.__adapterForDevice( rendererDevice ).device, 'gpu0' );
  assert.equal( window.__adapterForDevice( rendererDevice ).binding, 'renderer-device-requested-from-adapter-v1' );
  assert.throws( () => window.__adapterForDevice( {} ) );
 } finally { delete globalThis.navigator; delete globalThis.window; }
} );


test( 'reference mode requires renderer binding; old capture metadata fails the bound check', () => {
 assert.equal( requiresRendererDevice( '--reference-4096' ), true );
 for ( const mode of [ '--candidate-hsn', '--candidate-fast', '--noise4k', '--noise4k-smoke' ] ) assert.equal( requiresRendererDevice( mode ), true );
 for ( const mode of [ '--throughput', '--smoke', undefined, '--reference' ] ) assert.equal( requiresRendererDevice( mode ), false );
 const bound = { vendor: 'nvidia', architecture: 'pascal', isFallbackAdapter: false, binding: 'renderer-device-requested-from-adapter-v1' };
 assert.doesNotThrow( () => validateRendererAdapter( bound ) );
 assert.throws( () => validateRendererAdapter( undefined ), /binding/ );
 assert.throws( () => validateRendererAdapter( { ...bound, binding: undefined } ), /binding/ );
 assert.throws( () => validateRendererAdapter( { ...bound, isFallbackAdapter: true } ), /Hardware/ );
 assert.throws( () => validateRendererAdapter( { ...bound, isFallbackAdapter: null } ), /Hardware/ );
 assert.throws( () => validateRendererAdapter( { ...bound, vendor: 'unknown' } ), /Hardware/ );
 assert.throws( () => validateRendererAdapter( { ...bound, description: 'SwiftShader' } ), /Hardware/ );
} );


test( 'single-reference modes admit only canonical development seeds and require binding', () => {
 for ( let seed = 1; seed <= 4; seed ++ ) {
  const mode = `--reference-4096-seed=${ seed }`;
  assert.equal( referenceSeed( mode ), seed );
  assert.equal( requiresRendererDevice( mode ), true );
  assert.deepEqual( referenceJobsForMode( mode ), [ { name: `white_4096_s${ seed }`, query: `noise=white&seed=${ seed }`, warmup: 128, frames: 4096 } ] );
 }
 for ( const mode of [ '--reference-4096-seed=0', '--reference-4096-seed=5', '--reference-4096-seed=01', '--reference-4096-seed=1&seed=5', '--reference-4096-seed', '--reference-4096-seed=' ] ) {
  assert.throws( () => referenceSeed( mode ) );
  assert.throws( () => requiresRendererDevice( mode ) );
 }
 assert.equal( referenceJobsForMode( '--reference-4096' ).length, 4 );
 assert.equal( referenceSeed( '--reference-4096' ), null );
 assert.equal( requiresRendererDevice( '--reference-4096' ), true );
} );
