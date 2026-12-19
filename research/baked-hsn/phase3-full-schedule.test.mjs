import test from 'node:test';
import assert from 'node:assert/strict';
import { fullScheduleOptions, planBuffers, packSchedule } from './phase3-full-schedule-contract.mjs';
import { runFullScheduleOptimizer } from './phase3-full-schedule-optimizer.mjs';
import { replayFullSchedule } from './phase3-full-schedule-replay.mjs';
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

const limits = { minUniformBufferOffsetAlignment: 256, maxUniformBufferBindingSize: 65536, maxDynamicUniformBuffersPerPipelineLayout: 8, maxStorageBufferBindingSize: 1048576, maxBufferSize: 1048576 };
test( 'registered pass counts repeat the exact full schedule in order', () => {
 for ( const size of [ 64, 128 ] ) for ( const passes of [ 0, 1, 4, 16 ] ) {
  const config = fullScheduleOptions( size, 1, 1e-5, passes ), perPass = size * size / 128;
  assert.equal( config.pairsPerPass, perPass ); assert.equal( config.pairs.length, perPass * passes );
  for ( let p = 1; p < passes; p ++ ) assert.deepEqual( config.pairs.slice( p * perPass, ( p + 1 ) * perPass ), config.pairs.slice( 0, perPass ) );
 }
 for ( const passes of [ -1, 2, 3, 17 ] ) assert.throws( () => fullScheduleOptions( 64, 1, 1e-5, passes ) );
 assert.throws( () => fullScheduleOptions( 64, 5, 1e-5, 1 ) );
} );

test( 'single aligned uniform buffer encodes each distinct trace index and respects limits', () => {
 const config = fullScheduleOptions( 64, 2, 1e-5, 4 ), plan = planBuffers( config, limits ), bytes = packSchedule( config, plan );
 assert.equal( plan.stride, 256 ); assert.equal( bytes.length, 128 * 256 );
 for ( const i of [ 0, 31, 32, 127 ] ) {
  const view = new DataView( bytes.buffer, i * plan.stride, 32 );
  assert.equal( view.getUint32( 16, true ), i ); assert.equal( view.getUint32( 4, true ), config.pairs[ i ][ 0 ] ); assert.equal( view.getUint32( 8, true ), config.pairs[ i ][ 1 ] );
 }
 assert.throws( () => planBuffers( config, { ...limits, maxBufferSize: 100 } ) );
 assert.throws( () => planBuffers( config, { ...limits, maxUniformBufferBindingSize: 16 } ) );
 assert.equal( planBuffers( fullScheduleOptions( 64, 1, 1e-5, 0 ), limits ).uniformBytes, 0 );
} );

function globals( values ) {
 const old = new Map(); for ( const [ key, value ] of Object.entries( values ) ) { old.set( key, Object.getOwnPropertyDescriptor( globalThis, key ) ); Object.defineProperty( globalThis, key, { configurable: true, writable: true, value } ); }
 return () => { for ( const [ key, descriptor ] of old ) { if ( descriptor ) Object.defineProperty( globalThis, key, descriptor ); else delete globalThis[ key ]; } };
}
function fakeGpu( failScope = false ) {
 let destroyed = false, maps = 0, submissions = 0, passes = 0, bufferCount = 0, destroyedBuffers = 0, bindCount = 0;
 const queue = { writeBuffer( b, offset, data ) { const bytes = data instanceof ArrayBuffer ? new Uint8Array( data ) : new Uint8Array( data.buffer, data.byteOffset, data.byteLength ); b.bytes.set( bytes, offset ); }, async onSubmittedWorkDone() {}, submit( commands ) { submissions ++; for ( const command of commands ) for ( const op of command.ops ) { if ( op.type === 'copy' ) op.dest.bytes.set( op.source.bytes.subarray( 0, op.size ) ); else { const view = new DataView( op.trace.bytes.buffer ); view.setUint32( op.index * 16 + 4, 1, true ); } } } };
 let pops = 0;
 const device = { limits, queue, lost: new Promise( () => {} ), addEventListener() {}, removeEventListener() {}, pushErrorScope() {}, async popErrorScope() { pops ++; return failScope && pops === 1 ? { message: 'scope failure' } : null; },
  createShaderModule: () => ( { getCompilationInfo: async () => ( { messages: [] } ) } ), createComputePipelineAsync: async () => ( {} ), createBindGroupLayout: () => ( {} ), createPipelineLayout: () => ( {} ),
  createBuffer: desc => { bufferCount ++; return { bytes: new Uint8Array( desc.size ), async mapAsync() { maps ++; }, getMappedRange() { return this.bytes.buffer; }, unmap() {}, destroy() { destroyedBuffers ++; } }; },
  createBindGroup: desc => { bindCount ++; return { uniform: desc.entries[ 2 ].resource.buffer, trace: desc.entries[ 3 ].resource.buffer }; },
  createCommandEncoder: () => { const ops = []; return { beginComputePass() { passes ++; return { setPipeline() {}, setBindGroup( _, bind, offsets ) { const index = new DataView( bind.uniform.bytes.buffer ).getUint32( offsets[ 0 ] + 16, true ); ops.push( { type: 'pass', trace: bind.trace, index } ); }, dispatchWorkgroups() {}, end() {} }; }, copyBufferToBuffer( source, _, dest, __, size ) { ops.push( { type: 'copy', source, dest, size } ); }, finish: () => ( { ops } ) }; },
  destroy() { destroyed = true; } };
 return { device, get destroyed() { return destroyed; }, get maps() { return maps; }, get submissions() { return submissions; }, get passes() { return passes; }, get bindCount() { return bindCount; }, get bufferCount() { return bufferCount; }, get destroyedBuffers() { return destroyedBuffers; } };
}

test( 'mock device uses one submission, one dynamic binding and final-only readbacks', async () => {
 for ( const [ passes, fail ] of [ [ 0, false ], [ 1, false ], [ 4, false ], [ 16, false ], [ 1, true ] ] ) {
  const fake = fakeGpu( fail ), restore = globals( { GPUBufferUsage: { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, MAP_READ: 8, UNIFORM: 16 }, GPUMapMode: { READ: 1 }, GPUShaderStage: { COMPUTE: 1 } } );
  try {
   const args = { size: 64, seed: 1, epsilon: 1e-5, passes, acquire: async () => ( { device: fake.device, adapter: { vendor: 'nvidia', isFallbackAdapter: false } } ), verifyDevice: async device => assert.equal( device, fake.device ) };
   if ( fail ) await assert.rejects( runFullScheduleOptimizer( args ), /optimizer failed/ );
   else { const result = await runFullScheduleOptimizer( args ); assert.equal( result.trace.length, passes * 32 ); assert.ok( result.trace.every( row => ! row.accepted ) ); }
   assert.equal( fake.maps, passes ? 2 : 1 ); assert.equal( fake.submissions, 1 ); assert.equal( fake.passes, passes * 32 ); assert.equal( fake.bindCount, passes ? 1 : 0 ); assert.equal( fake.destroyedBuffers, fake.bufferCount ); assert.ok( fake.destroyed );
  } finally { restore(); }
 }
} );

test( 'independent oracle replay rejects reordered schedules and corrupted final state', () => {
 const config = fullScheduleOptions( 64, 1, 1, 1 ), mask = createPhaseMask( 64, 1 );
 const trace = config.pairs.map( ( [ a, b ] ) => { const row = localPhaseSwapDelta( mask, a, b, { step: config.step } ); return { delta: Math.fround( row.delta ), affected: row.affectedPixels, accepted: false }; } );
 const result = { config, trace, finalPhases: mask.phases.slice() };
 assert.equal( replayFullSchedule( result, 1e-9 ).accepted, 0 );
 const pairs = config.pairs.map( pair => [ ...pair ] ); [ pairs[ 0 ], pairs[ 1 ] ] = [ pairs[ 1 ], pairs[ 0 ] ];
 assert.throws( () => replayFullSchedule( { ...result, config: { ...config, pairs } }, 0 ), /schedule/ );
 result.finalPhases[ 0 ] ^= 1; assert.throws( () => replayFullSchedule( result, 1e-9 ), /Final phase/ );
 const empty = fullScheduleOptions( 64, 1, 1, 0 );
 assert.equal( replayFullSchedule( { config: empty, trace: [], finalPhases: createPhaseMask( 64, 1 ).phases }, 0 ).accepted, 0 );
} );
