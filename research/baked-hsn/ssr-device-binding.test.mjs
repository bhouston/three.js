/* global navigator, window, URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instrumentSsrScene, instrumentNoise4kScene, trackRendererDevices } from './ssr-device-binding.mjs';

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
