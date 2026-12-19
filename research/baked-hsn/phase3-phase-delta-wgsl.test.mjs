import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhaseMask } from './phase3-phase-reference.mjs';
import { localPhaseSwapDelta, GAUSSIAN_1D } from './phase3-phase-energy.mjs';
import { PHASE_DELTA_WGSL, phaseDeltaParameters } from './phase3-phase-delta-wgsl.mjs';
import { GOLDEN_STEP } from './steps.js';

// CPU model of the shader's scalar f32 operations; this does not execute WGSL.
function model( mask, a, b, step ) {
 const { size, ranks, phases } = mask, side = size / 8, f = Math.fround, weights = GAUSSIAN_1D.map( f );
 const mod = v => ( ( v % size ) + size ) % size;
 const footprint = ( x, y, tile ) => mod( x - tile % side * 8 + 4 ) < 16 && mod( y - Math.floor( tile / side ) * 8 + 4 ) < 16;
 let sum = f( 0 ), affected = 0;
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
  if ( ! ( footprint( x, y, a ) || footprint( x, y, b ) ) ) continue;
  affected ++;
  for ( let frame = 0; frame < 4; frame ++ ) for ( let threshold = 1; threshold < 8; threshold ++ ) {
   let oldValue = f( 0 ), newValue = f( 0 ); const time = Math.imul( frame, step ) >>> 0, cutoff = threshold * 2097152;
   for ( let dy = - 4; dy <= 4; dy ++ ) for ( let dx = - 4; dx <= 4; dx ++ ) {
    const px = mod( x + dx ), py = mod( y + dy ), index = py * size + px, tile = ( py >>> 3 ) * side + ( px >>> 3 );
    const other = tile === a ? b : tile === b ? a : tile, weight = f( weights[ dx + 4 ] * weights[ dy + 4 ] );
    if ( ( ( ( ranks[ index ] + phases[ tile ] + time ) >>> 0 ) >>> 8 ) < cutoff ) oldValue = f( oldValue + weight );
    if ( ( ( ( ranks[ index ] + phases[ other ] + time ) >>> 0 ) >>> 8 ) < cutoff ) newValue = f( newValue + weight );
   }
   const before = f( oldValue - f( threshold * .125 ) ), after = f( newValue - f( threshold * .125 ) );
   sum = f( sum + f( f( after * after ) - f( before * before ) ) );
  }
 }
 return { delta: f( sum / f( size * size * 28 ) ), affected };
}

test( 'fixed WGSL exposes serial-only read-only move evaluation', () => {
 assert.match( PHASE_DELTA_WGSL, /@compute @workgroup_size\(1\)/ );
 assert.match( PHASE_DELTA_WGSL, /var<storage, read> ranks/ ); assert.match( PHASE_DELTA_WGSL, /var<storage, read> phases/ );
 assert.match( PHASE_DELTA_WGSL, /in_footprint\(x, y, params.tile_a\) \|\| in_footprint\(x, y, params.tile_b\)/ );
 assert.match( PHASE_DELTA_WGSL, /size \* size \* 28u/ );
} );
test( 'parameter words are little-endian, and invalid ranges fail', () => {
 const buffer = phaseDeltaParameters( 64, 0, 63, 0x9e3779b9 ), view = new DataView( buffer );
 assert.equal( buffer.byteLength, 16 ); assert.deepEqual( [ 0, 4, 8, 12 ].map( i => view.getUint32( i, true ) ), [ 64, 0, 63, 0x9e3779b9 ] );
 for ( const args of [ [ 32, 0, 1 ], [ 64, 1, 1 ], [ 64, 0, 64 ], [ 64, 0, 1, -1 ] ] ) assert.throws( () => phaseDeltaParameters( ...args ), RangeError );
} );
test( 'f32 CPU model agrees with double reference for disjoint, overlapping and wrapped swaps', () => {
 const mask = createPhaseMask( 64, 1 );
 for ( const [ a, b ] of [ [ 0, 4 ], [ 0, 1 ], [ 0, 7 ], [ 0, 63 ] ] ) {
  const gpuLike = model( mask, a, b, GOLDEN_STEP ), cpu = localPhaseSwapDelta( mask, a, b );
  assert.equal( gpuLike.affected, cpu.affectedPixels ); assert.ok( Math.abs( gpuLike.delta - cpu.delta ) < 2e-6 );
 }
} );
