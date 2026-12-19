import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactFootprint, compactPlan } from './phase3-compact-contract.mjs';
import { makeCompactOptimizerShader } from './phase3-compact-shader.mjs';
import { encodeColorCommands } from './phase3-color-optimizer-contract.mjs';

function brute( size, a, b ) {
 const side = size / 8, hit = ( x, y, t ) => ( ( x + size - ( t % side ) * 8 + 4 ) % size < 16 ) && ( ( y + size - Math.floor( t / side ) * 8 + 4 ) % size < 16 );
 const result = []; for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) if ( hit( x, y, a ) || hit( x, y, b ) ) result.push( y * size + x ); return result;
}
test( 'compact footprints preserve exact full-scan order including overlap and toroidal wrap', () => {
 for ( const size of [ 64, 128 ] ) {
  const side = size / 8, count = side * side;
  for ( const [ a, b ] of [ [ 0, 1 ], [ 0, side - 1 ], [ 0, count - 1 ], [ 1, side + 1 ], [ 0, Math.floor( count / 2 ) ] ] ) {
   const result = compactFootprint( size, a, b ); assert.deepEqual( result, brute( size, a, b ) ); assert.equal( new Set( result ).size, result.length );
  }
  for ( const seed of [ 1, 2, 3, 4 ] ) for ( const [ a, b ] of compactPlan( size, seed, 2e-6, 1 ).config.pairs ) assert.deepEqual( compactFootprint( size, a, b ), brute( size, a, b ) );
 }
} );
test( 'packed ranges match schedule, repeated passes, and separate dispatches', () => {
 const plan = compactPlan( 64, 1, 2e-6, 4 ), calls = [];
 plan.config.pairs.forEach( ( pair, i ) => { const [ a, b, start, count ] = plan.moves.slice( i * 4, i * 4 + 4 ); assert.deepEqual( [ a, b ], pair ); assert.deepEqual( Array.from( plan.indices.slice( start, start + count ) ), brute( 64, a, b ) ); } );
 const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups( count ) { calls.push( count ); }, end() {} }, encoder = { copyBufferToBuffer() { calls.push( 'copy' ); }, beginComputePass() { return pass; } };
 encodeColorCommands( encoder, plan, {}, {}, {}, {}, 256, 256 ); assert.deepEqual( calls, plan.commands.flatMap( command => [ 'copy', command.count ] ) );
} );
test( 'generated shader bounds-checks sorted indices and preserves f32 reduction nesting', () => {
 const code = makeCompactOptimizerShader(); assert.match( code, /footprint_count > arrayLength/ ); assert.match( code, /if \(pixel >= size \* size\)/ ); assert.match( code, /for \(var k = 0u; k < candidate.footprint_count; k\+\+\)/ );
 assert.doesNotMatch( code, /for \(var y = 0u; y < size; y\+\+\)/ ); assert.match( code, /delta \+= after \* after - before \* before/ ); assert.doesNotMatch( code, /\bmove\b/ );
} );
