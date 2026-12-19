import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { HSN_WGSL } from './phase3-hsn-gpu-shader.mjs';
import { parseCaseFields, phaseSourceMap, STEPS, FRAMES } from './phase3-hsn-gpu-contract.mjs';
import { createPhaseMask, swapTilePhases, materializePhaseMask } from './phase3-phase-reference.mjs';
import { runPhase3HsnGpuCase } from './phase3-hsn-gpu-browser.mjs';

const mul = ( a, b ) => Math.imul( a, b ) >>> 0;
function hash( v ) { v = mul( v ^ v >>> 16, 0x21f0aaad ); v = mul( v ^ v >>> 15, 0x735a2d97 ); return ( v ^ v >>> 15 ) >>> 0; }
function pixel( x, y, seed ) { return hash( ( mul( x, 0x9e3779b1 ) ^ mul( y, 0x85ebca77 ) ^ seed ) >>> 0 ); }
function shaderModel( size, seed, frame, step, map ) {
 const width = size / 8, output = new Uint32Array( size * size );
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
  let rank = 0;
  for ( let level = 0; level < 3; level ++ ) {
   const s = pixel( x >>> ( level + 1 ), y >>> ( level + 1 ), ( seed ^ mul( level + 1, 0x632be5ab ) ) >>> 0 );
   const a = ( x >>> level ) & 1, b = ( y >>> level ) & 1, low = s & 4 ? a : b;
   rank = ( rank | ( ( ( ( a ^ b ) << 1 | low ) ^ ( s & 3 ) ) << ( 30 - 2 * level ) ) ) >>> 0;
  }
  const source = map[ ( y >>> 3 ) * width + ( x >>> 3 ) ];
  const phase = pixel( source % width, Math.floor( source / width ), ( seed ^ 0x02e5be93 ) >>> 0 );
  output[ y * size + x ] = ( rank + phase + mul( frame >>> 0, step ) ) >>> 0;
 }
 return output;
}

test( 'WGSL-equivalent independent scalar model matches CPU masks at all supported roots and indices', () => {
 assert.match( HSN_WGSL, /phaseSource/ );
 for ( const size of [ 64, 128 ] ) for ( const seed of [ 1, 2, 3, 4 ] ) for ( const swaps of [ 'none', 'selected' ] ) {
  const mask = createPhaseMask( size, seed ), count = mask.phases.length;
  if ( swaps === 'selected' ) for ( const [ a, b ] of [ [ 0, count - 1 ], [ 1, count - 2 ], [ 3, 17 ], [ 0, 1 ], [ 7, 15 ] ] ) swapTilePhases( mask, a, b );
  for ( const frame of FRAMES ) for ( const step of STEPS ) assert.deepEqual( shaderModel( size, seed, frame, step, phaseSourceMap( size, swaps ) ), materializePhaseMask( mask, frame, step ) );
 }
} );

test( 'case parsing and permutation reject unsupported and held-out inputs', () => {
 assert.equal( parseCaseFields( '128', '4', '4294967296', 'golden', 'selected' ).frame, 4294967296 );
 for ( const args of [ [ '64', '5', '0', 'golden', 'none' ], [ '32', '1', '0', 'golden', 'none' ], [ '64', '1', '3', 'golden', 'none' ], [ '64', '1', '0', 'golden', 'other' ], [ '064', '1', '0', 'golden', 'none' ] ] ) assert.throws( () => parseCaseFields( ...args ) );
 for ( const size of [ 64, 128 ] ) for ( const variant of [ 'none', 'selected' ] ) { const map = phaseSourceMap( size, variant ); assert.equal( new Set( map ).size, map.length ); }
} );

function setGlobals( values ) {
 const saved = new Map();
 for ( const [ key, value ] of Object.entries( values ) ) { saved.set( key, Object.getOwnPropertyDescriptor( globalThis, key ) ); Object.defineProperty( globalThis, key, { configurable: true, writable: true, value } ); }
 return () => { for ( const [ key, descriptor ] of saved ) { if ( descriptor ) Object.defineProperty( globalThis, key, descriptor ); else delete globalThis[ key ]; } };
}
function fakeGpu( badScope = false ) {
 let destroyed = false, buffersDestroyed = 0, pops = 0;
 const queue = { writeBuffer() {}, submit() {}, async onSubmittedWorkDone() {} };
 const device = { queue, lost: new Promise( () => {} ), addEventListener() {}, removeEventListener() {}, pushErrorScope() {}, async popErrorScope() { pops ++; return badScope && pops === 1 ? { message: 'synthetic validation' } : null; },
  createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ), createComputePipelineAsync: async () => ( { getBindGroupLayout: () => ( {} ) } ),
  createBuffer: desc => ( { destroy() { buffersDestroyed ++; }, async mapAsync() {}, getMappedRange() { return new ArrayBuffer( desc.size ); }, unmap() {} } ),
  createBindGroup: () => ( {} ), createCommandEncoder: () => ( { beginComputePass: () => ( { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} } ), copyBufferToBuffer() {}, finish: () => ( {} ) } ), destroy() { destroyed = true; } };
 const adapter = { info: { vendor: 'nvidia', architecture: 'pascal', device: '', description: '', isFallbackAdapter: false }, requestDevice: async () => device };
 return { adapter, get destroyed() { return destroyed; }, get buffersDestroyed() { return buffersDestroyed; }, get pops() { return pops; } };
}

test( 'browser lifecycle drains, checks scopes and destroys resources on success and error', async () => {
 for ( const bad of [ false, true ] ) {
  const fake = fakeGpu( bad );
  const restore = setGlobals( { navigator: { gpu: { requestAdapter: async () => fake.adapter } }, GPUBufferUsage: { UNIFORM: 1, COPY_DST: 2, STORAGE: 4, COPY_SRC: 8, MAP_READ: 16 }, GPUMapMode: { READ: 1 } } );
  try {
   const promise = runPhase3HsnGpuCase( { size: 64, seed: 1, frame: 0, step: STEPS[ 0 ], sourceMap: Array.from( phaseSourceMap( 64, 'selected' ) ) } );
   if ( bad ) await assert.rejects( promise, /preflight failed/ );
   else { const result = await promise; assert.equal( Buffer.from( result.base64, 'base64' ).length, 64 * 64 * 4 ); assert.equal( result.destroyed, true ); }
   assert.equal( fake.destroyed, true ); assert.equal( fake.buffersDestroyed, 4 ); assert.equal( fake.pops, 3 );
  } finally { restore(); }
 }
 const fake = fakeGpu(); fake.adapter.info.isFallbackAdapter = true;
 const restore = setGlobals( { navigator: { gpu: { requestAdapter: async () => fake.adapter } } } );
 try { await assert.rejects( runPhase3HsnGpuCase( {} ), /Physical GPU/ ); assert.equal( fake.destroyed, false ); } finally { restore(); }
} );


test( 'runner source pins match immutable inputs', async () => {
 const runner = await readFile( new URL( './phase3-hsn-gpu-preflight.mjs', import.meta.url ), 'utf8' );
 for ( const name of [ 'hsn.js', 'steps.js', 'phase3-phase-reference.mjs', 'phase3-hsn-gpu-shader.mjs', 'phase3-hsn-gpu-browser.mjs', 'phase3-hsn-gpu-contract.mjs' ] ) {
  const source = ( await readFile( new URL( './' + name, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  const digest = createHash( 'sha256' ).update( source ).digest( 'hex' );
  assert.ok( runner.includes( "'" + name + "': '" + digest + "'" ), name );
 }
} );
