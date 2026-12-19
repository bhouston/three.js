import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorPlan, packColorUniforms, encodeColorCommands } from './phase3-color-optimizer-contract.mjs';
import { makeColorOptimizerShader } from './phase3-color-optimizer-shader.mjs';
import { createPhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta } from './phase3-phase-energy.mjs';

test( 'shader uses immutable snapshot, indexed trace and separate destination', () => {
 const code = makeColorOptimizerShader();
 assert.match( code, /var<storage, read> phases/ ); assert.match( code, /destination\[candidate.tile_a\] = phases\[candidate.tile_b\]/ ); assert.match( code, /let trace_index = params.offset \+ id.x/ );
 assert.doesNotMatch( code, /\bmove\b/ );
 assert.doesNotMatch( code, /phases\[candidate.tile_a\] =/ );
} );
test( 'mock encoder copies before each separate color pass and packs matching slots', () => {
 const plan = colorPlan( 64, 1, 2e-6, 4 ), { stride, bytes } = packColorUniforms( plan, 256 ), view = new DataView( bytes ), calls = [];
 const pass = { setPipeline: () => calls.push( 'pipeline' ), setBindGroup: ( a, b, offsets ) => calls.push( offsets[ 0 ] ), dispatchWorkgroups: count => calls.push( count ), end: () => calls.push( 'end' ) };
 const encoder = { copyBufferToBuffer: () => calls.push( 'copy' ), beginComputePass: () => { calls.push( 'begin' ); return pass; } };
 encodeColorCommands( encoder, plan, {}, {}, {}, {}, 256, stride );
 assert.equal( calls.length, plan.commands.length * 6 );
 plan.commands.forEach( ( command, i ) => { assert.deepEqual( calls.slice( i * 6, i * 6 + 6 ), [ 'copy', 'begin', 'pipeline', i * stride, command.count, 'end' ] ); assert.equal( view.getUint32( i * stride + 8, true ), command.offset ); assert.equal( view.getUint32( i * stride + 12, true ), command.count ); } );
 assert.deepEqual( Array.from( plan.moves ), plan.config.pairs.flat() );
} );
test( 'independent sequential and color-snapshot CPU oracles agree per pair and final state', () => {
 const plan = colorPlan( 64, 1, 2e-6, 1 ), serial = createPhaseMask( 64, 1 ), parallel = createPhaseMask( 64, 1 ); let index = 0;
 for ( const command of plan.commands ) {
  const snapshot = { ...parallel, phases: parallel.phases.slice() }, pending = [];
  for ( let k = 0; k < command.count; k ++ ) {
   const pair = plan.config.pairs[ index ++ ], a = localPhaseSwapDelta( serial, ...pair ), b = localPhaseSwapDelta( snapshot, ...pair ), da = Math.fround( a.delta ), db = Math.fround( b.delta );
   assert.equal( a.affectedPixels, b.affectedPixels ); assert.ok( Math.abs( a.delta - b.delta ) < 1e-12 ); assert.equal( da < -plan.config.epsilon, db < -plan.config.epsilon );
   if ( da < -plan.config.epsilon ) { swapTilePhases( serial, ...pair ); pending.push( pair ); }
  }
  for ( const pair of pending ) swapTilePhases( parallel, ...pair );
 }
 assert.deepEqual( parallel.phases, serial.phases );
} );
