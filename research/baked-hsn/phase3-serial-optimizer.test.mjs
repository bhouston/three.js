import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSerialOptimizerShader } from './phase3-serial-optimizer-shader.mjs';
import { optimizerOptions, packMove, decodeTrace } from './phase3-serial-optimizer-contract.mjs';
import { runSerialPhaseOptimizer } from './phase3-serial-optimizer.mjs';
import { replaySerialOptimizer } from './phase3-serial-optimizer-replay.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'derived shader writes one indexed trace and swaps only after a finite negative margin', () => {
 const shader = makeSerialOptimizerShader();
 assert.match( shader, /var<storage, read_write> phases/ ); assert.match( shader, /array<Result>/ );
 assert.match( shader, /params.trace_index >= arrayLength\(&result\)/ ); assert.match( shader, /normalized < -params.epsilon/ );
 assert.match( shader, /phases\[params.tile_a\] = phases\[params.tile_b\]/ );
} );

test( 'registered schedule is deterministic, uniform records and trace fail closed', () => {
 const config = optimizerOptions( 64, 1, 0.00001, undefined, 32 );
 assert.deepEqual( config, optimizerOptions( 64, 1, 0.00001, undefined, 32 ) ); assert.equal( config.pairs.length, 32 );
 const buffer = packMove( config, config.pairs[ 0 ], 7 ), view = new DataView( buffer );
 assert.equal( view.getUint32( 16, true ), 7 ); assert.equal( view.getFloat32( 20, true ), config.epsilon );
 assert.throws( () => optimizerOptions( 64, 5, 1 ) ); assert.throws( () => optimizerOptions( 64, 1, 0 ) );
 const trace = new ArrayBuffer( 16 ), v = new DataView( trace ); v.setFloat32( 0, -0.5, true ); v.setUint32( 4, 5, true ); v.setUint32( 12, 1, true );
 assert.equal( decodeTrace( trace, 1, config.epsilon )[ 0 ].accepted, true );
 v.setUint32( 12, 0, true ); assert.throws( () => decodeTrace( trace, 1, config.epsilon ) );
 v.setUint32( 8, 1, true ); assert.throws( () => decodeTrace( trace, 1, config.epsilon ) );
} );

function globals( values ) {
 const old = new Map(); for ( const [ key, value ] of Object.entries( values ) ) { old.set( key, Object.getOwnPropertyDescriptor( globalThis, key ) ); Object.defineProperty( globalThis, key, { configurable: true, writable: true, value } ); }
 return () => { for ( const [ key, descriptor ] of old ) { if ( descriptor ) Object.defineProperty( globalThis, key, descriptor ); else delete globalThis[ key ]; } };
}
function fakeGpu( failScope = false ) {
 let destroyed = false, maps = 0, submissions = 0, passes = 0, bufferCount = 0, destroyedBuffers = 0;
 const queue = { writeBuffer( b, offset, data ) { const bytes = data instanceof ArrayBuffer ? new Uint8Array( data ) : new Uint8Array( data.buffer, data.byteOffset, data.byteLength ); b.bytes.set( bytes, offset ); }, async onSubmittedWorkDone() {}, submit( commands ) { submissions ++; for ( const command of commands ) for ( const op of command.ops ) { if ( op.type === 'copy' ) op.dest.bytes.set( op.source.bytes.subarray( 0, op.size ) ); else { const view = new DataView( op.trace.bytes.buffer ); view.setUint32( op.index * 16 + 4, 1, true ); } } } };
 let pops = 0;
 const device = { limits: { maxStorageBufferBindingSize: 1000000, maxBufferSize: 1000000 }, queue, lost: new Promise( () => {} ), addEventListener() {}, removeEventListener() {}, pushErrorScope() {}, async popErrorScope() { pops ++; return failScope && pops === 1 ? { message: 'scope failure' } : null; },
  createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ), createComputePipelineAsync: async () => ( { getBindGroupLayout: () => ( {} ) } ),
  createBuffer: desc => { bufferCount ++; return { bytes: new Uint8Array( desc.size ), async mapAsync() { maps ++; }, getMappedRange() { return this.bytes.buffer; }, unmap() {}, destroy() { destroyedBuffers ++; } }; },
  createBindGroup: desc => ( { uniform: desc.entries[ 2 ].resource.buffer, trace: desc.entries[ 3 ].resource.buffer } ),
  createCommandEncoder: () => { const ops = []; return { beginComputePass() { passes ++; return { setPipeline() {}, setBindGroup( _, bind ) { ops.push( { type: 'pass', trace: bind.trace, index: new DataView( bind.uniform.bytes.buffer ).getUint32( 16, true ) } ); }, dispatchWorkgroups() {}, end() {} }; }, copyBufferToBuffer( source, _, dest, __, size ) { ops.push( { type: 'copy', source, dest, size } ); }, finish: () => ( { ops } ) }; },
  destroy() { destroyed = true; } };
 return { device, get destroyed() { return destroyed; }, get maps() { return maps; }, get submissions() { return submissions; }, get passes() { return passes; }, get bufferCount() { return bufferCount; }, get destroyedBuffers() { return destroyedBuffers; } };
}

test( 'mock backend submits ordered passes once and reads back only final buffers', async () => {
 for ( const fail of [ false, true ] ) {
  const fake = fakeGpu( fail ), restore = globals( { GPUBufferUsage: { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, MAP_READ: 8, UNIFORM: 16 }, GPUMapMode: { READ: 1 } } );
  try {
   const args = { size: 64, seed: 1, epsilon: 0.00001, moveLimit: 32, acquire: async () => ( { device: fake.device, adapter: { vendor: 'nvidia', isFallbackAdapter: false } } ), verifyDevice: async device => assert.equal( device, fake.device ) };
   if ( fail ) await assert.rejects( runSerialPhaseOptimizer( args ), /optimizer failed/ );
   else { const result = await runSerialPhaseOptimizer( args ); assert.equal( result.trace.length, 32 ); assert.ok( result.trace.every( row => ! row.accepted ) ); }
   assert.equal( fake.maps, 2 ); assert.equal( fake.submissions, 1 ); assert.equal( fake.passes, 32 ); assert.equal( fake.destroyedBuffers, fake.bufferCount ); assert.equal( fake.destroyed, true );
  } finally { restore(); }
 }
} );

test( 'double oracle replay checks deterministic schedule, deltas and final phases', () => {
 const config = optimizerOptions( 64, 1, 1, undefined, 32 ), mask = createPhaseMask( 64, 1 );
 const trace = config.pairs.map( ( [ a, b ] ) => { const row = localPhaseSwapDelta( mask, a, b, { step: config.step } ); return { delta: row.delta, affected: row.affectedPixels, accepted: false }; } );
 const result = { config, trace, finalPhases: mask.phases.slice() };
 assert.equal( replaySerialOptimizer( result, 0 ).accepted, 0 );
 result.finalPhases[ 0 ] ^= 1;
 assert.throws( () => replaySerialOptimizer( result, 0 ), /Final phase/ );
} );


test( 'accepted trace replays the actual swap and rejects tampering', () => {
 const config = optimizerOptions( 64, 2, 1e-9 ), mask = createPhaseMask( 64, 2 ), [ a, b ] = config.pairs[ 0 ];
 const cpu = localPhaseSwapDelta( mask, a, b, { step: config.step } );
 assert.ok( cpu.delta < -config.epsilon );
 swapTilePhases( mask, a, b );
 const result = { config, trace: [ { delta: Math.fround( cpu.delta ), affected: cpu.affectedPixels, accepted: true } ], finalPhases: mask.phases.slice() };
 assert.equal( replaySerialOptimizer( result, 1e-9 ).accepted, 1 );
 result.trace[ 0 ].affected ++; assert.throws( () => replaySerialOptimizer( result, 1e-9 ), /disagreement/ );
} );
