import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL, URLSearchParams } from 'node:url';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { optimizerSeedForRoot } from './fast-optimizer-seeds.mjs';
import { instrumentFastSingleBudget } from './fast-single-budget-instrument.mjs';
import { makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH } from './volume-initializers.js';

const expectedSeeds = [ 0x9e3779b9, 0x3c6ef372, 0xdaa66d2b, 0x78dde6e4 ];
const sha = values => createHash( 'sha256' ).update( Buffer.from( values.buffer, values.byteOffset, values.byteLength ) ).digest( 'hex' );
function cpuTrace( page, treatment, root ) {
 const start = 'const initialize = async () => {';
 const end = 'const adapter = await navigator.gpu.requestAdapter();';
 const fragment = page.split( start )[ 1 ]?.split( end )[ 0 ];
 if ( ! fragment ) throw new Error( 'Missing initializer fragment.' );
 const script = `( () => { ${ fragment }\n const seedAtStart = seed; const selected = []; for ( let iteration = 0; iteration <= 200; iteration ++ ) { const keys = []; for ( let k = 0; k < 4; k ++ ) keys.push( Math.floor( rand() * 4294967296 ) >>> 0 ); if ( [ 0, 99, 100, 199, 200 ].includes( iteration ) ) selected.push( keys ); } return { values, seedAtStart, selected }; } )()`;
 return vm.runInNewContext( script, { URLSearchParams, location: { search: `?size=128&depth=32&seed=${ root }&initializer=${ treatment }` }, document: { getElementById: () => ( { textContent: '' } ) }, optimizerSeedForRoot, makeInitialVolumeU32, volumeToFloat24, VOLUME_SIZE, VOLUME_DEPTH } );
}
function independentKeys( seed ) {
 let state = BigInt( seed ); const selected = [];
 for ( let iteration = 0; iteration <= 200; iteration ++ ) {
  const keys = [];
  for ( let k = 0; k < 4; k ++ ) { state = ( state * 1664525n + 1013904223n ) & 0xffffffffn; keys.push( Number( state ) ); }
  if ( [ 0, 99, 100, 199, 200 ].includes( iteration ) ) selected.push( keys );
 }
 return selected;
}

test( 'development seeds are explicit, distinct and reject all other roots', () => {
 assert.deepEqual( [ 1, 2, 3, 4 ].map( optimizerSeedForRoot ), expectedSeeds );
 for ( const root of [ 0, 5, 1.1, NaN, '1' ] ) assert.throws( () => optimizerSeedForRoot( root ) );
} );

test( 'actual instrumented initializer preserves initial bytes and isolates keys across treatments and boundaries', async () => {
 const original = await readFile( new URL( './fast-checkpoint-adapter.html', import.meta.url ), 'utf8' );
 const instrumented = instrumentFastSingleBudget( original );
 for ( const root of [ 1, 2, 3, 4 ] ) for ( const treatment of [ 'stratified', 'white', 'hsn' ] ) {
  const base = cpuTrace( original, treatment, root ); const changed = cpuTrace( instrumented, treatment, root );
  assert.equal( sha( changed.values ), sha( base.values ), `${ treatment } root ${ root } initial volume` );
  assert.equal( changed.seedAtStart, expectedSeeds[ root - 1 ] );
  assert.deepEqual( JSON.parse( JSON.stringify( changed.selected ) ), independentKeys( expectedSeeds[ root - 1 ] ) );
 }
} );
