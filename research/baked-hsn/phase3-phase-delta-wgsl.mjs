import { GAUSSIAN_1D } from './phase3-phase-energy.mjs';
import { GOLDEN_STEP } from './steps.js';

/** Uniform buffer: four little-endian u32 words, 16 bytes. */
export function phaseDeltaParameters( size, tileA, tileB, step = GOLDEN_STEP ) {
 const tiles = ( size / 8 ) ** 2;
 if ( ! [ 64, 128 ].includes( size ) || ! Number.isInteger( tileA ) || ! Number.isInteger( tileB ) || tileA < 0 || tileB < 0 || tileA >= tiles || tileB >= tiles || tileA === tileB || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid serial phase-delta parameters.' );
 const buffer = new ArrayBuffer( 16 ), view = new DataView( buffer );
 [ size, tileA, tileB, step ].forEach( ( value, index ) => view.setUint32( index * 4, value, true ) );
 return buffer;
}

// One invocation only. Result has f32 delta, u32 affected count, u32 status, u32 padding.
// Reduction is deliberately serial and f32: no greedy accept or mutation is performed.
export const PHASE_DELTA_WGSL = /* wgsl */`
struct Params { size: u32, tile_a: u32, tile_b: u32, step: u32 }
struct Result { delta: f32, affected: u32, status: u32, pad: u32 }
@group(0) @binding(0) var<storage, read> ranks: array<u32>;
@group(0) @binding(1) var<storage, read> phases: array<u32>;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var<storage, read_write> result: Result;
const weights = array<f32, 9>( ${GAUSSIAN_1D.map( value => value.toPrecision( 17 ) ).join( ', ' )} );

fn wrap(value: i32) -> u32 {
 let n = i32(params.size);
 return u32(((value % n) + n) % n);
}
fn in_footprint(x: u32, y: u32, tile: u32) -> bool {
 let count = params.size / 8u;
 let ox = (tile % count) * 8u;
 let oy = (tile / count) * 8u;
 let px = (x + params.size - ox + 4u) % params.size;
 let py = (y + params.size - oy + 4u) % params.size;
 return px < 16u && py < 16u;
}
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (any(id != vec3u(0u))) { return; }
 result.delta = 0.0;
 result.affected = 0u;
 result.status = 1u;
 let size = params.size;
 if ((size != 64u && size != 128u) || params.tile_a == params.tile_b) { return; }
 let side = size / 8u;
 if (params.tile_a >= side * side || params.tile_b >= side * side || arrayLength(&ranks) != size * size || arrayLength(&phases) != side * side) { return; }
 var delta = 0.0;
 var affected = 0u;
 for (var y = 0u; y < size; y++) {
  for (var x = 0u; x < size; x++) {
   if (!(in_footprint(x, y, params.tile_a) || in_footprint(x, y, params.tile_b))) { continue; }
   affected++;
   for (var frame = 0u; frame < 4u; frame++) {
    let time = frame * params.step;
    for (var threshold = 1u; threshold < 8u; threshold++) {
     let cutoff = threshold * 2097152u;
     let expected = f32(threshold) * 0.125;
     var old_blur = 0.0;
     var new_blur = 0.0;
     for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
       let px = wrap(i32(x) + dx);
       let py = wrap(i32(y) + dy);
       let index = py * size + px;
       let tile = (py / 8u) * side + (px / 8u);
       var other = tile;
       if (tile == params.tile_a) { other = params.tile_b; }
       if (tile == params.tile_b) { other = params.tile_a; }
       let old_u = (ranks[index] + phases[tile] + time) >> 8u;
       let new_u = (ranks[index] + phases[other] + time) >> 8u;
       let weight = weights[u32(dx + 4)] * weights[u32(dy + 4)];
       if (old_u < cutoff) { old_blur += weight; }
       if (new_u < cutoff) { new_blur += weight; }
      }
     }
     let before = old_blur - expected;
     let after = new_blur - expected;
     delta += after * after - before * before;
    }
   }
  }
 }
 result.delta = delta / f32(size * size * 28u);
 result.affected = affected;
 result.status = 0u;
}
`;
