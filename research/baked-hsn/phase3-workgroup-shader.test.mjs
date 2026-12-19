import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorkgroupOptimizerShader } from './phase3-workgroup-shader.mjs';
import { reducePhaseContributions, reductionAccept } from './phase3-parallel-reduction-reference.mjs';

test( 'barriers remain outside lane-dependent branches and every lane participates', () => {
 const shader = makeWorkgroupOptimizerShader();
 const main = shader.slice( shader.indexOf( '@compute @workgroup_size(64)' ) );
 assert.match( main, /@builtin\(workgroup_id\) group: vec3u/ );
 assert.doesNotMatch( main, /\breturn\b/ );
 const barriers = [ ...main.matchAll( /workgroupBarrier\(\)/g ) ];
 assert.equal( barriers.length, 2 );
 const depths = barriers.map( barrier => {
  let depth = 0; for ( const char of main.slice( 0, barrier.index ) ) { if ( char === '{' ) depth ++; if ( char === '}' ) depth --; } return depth;
 } );
 assert.deepEqual( depths, [ 1, 2 ] );
 assert.match( main, /for \(var stride = 32u; stride > 0u; stride \/= 2u\)/ );
 assert.match( main, /for \(var k = lane; k < candidate\.footprint_count; k \+= 64u\)/ );
 assert.match( main, /errors\[lane\] \|= errors\[lane \+ stride\]/ );
 assert.match( main, /counts\[0\] == expected_counts\[0\]/ );
 assert.match( main, /if \(lane == 0u && trace_valid\)/ );
 assert.match( main, /if \(normalized < -params\.epsilon\)/ );
 assert.equal( ( main.match( /destination\[candidate\.tile_[ab]\] =/g ) || [] ).length, 2 );
} );

test( 'CPU reduction models strict boundary and rejects invalid contributions', () => {
 const epsilon = Math.fround( 2e-6 );
 const threshold = reducePhaseContributions( 1, ( p, i ) => i === 0 ? -epsilon : 0, 1 );
 assert.equal( reductionAccept( threshold, epsilon ), false );
 assert.throws( () => reducePhaseContributions( 65, ( p, i ) => p === 64 && i === 0 ? Infinity : 0, 1 ) );
} );
