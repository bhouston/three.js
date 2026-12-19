import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL, URLSearchParams } from 'node:url';
import { Buffer } from 'node:buffer';
import vm from 'node:vm';
import { makeFastCorrectnessPage } from './fast-single-budget-preflight-page.mjs';
import { referenceFastInitialVolume } from './fast-preflight-reference.mjs';
import { makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH } from './volume-initializers.js';

test( 'preflight derives pinned page and leaves study guard locked', async () => {
 const source = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const page = makeFastCorrectnessPage( source );
 assert.match( page, /const approved = false/ );
 assert.match( page, /ticks = \[ 0, 0, 4, 8, 9 \]/ );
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
