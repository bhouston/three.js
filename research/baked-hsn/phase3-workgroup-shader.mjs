import { makeCompactOptimizerShader } from './phase3-compact-shader.mjs';

function replaceOne( source, before, after ) {
 if ( source.split( before ).length !== 2 ) throw new Error( 'Compact shader changed; workgroup derivation requires review.' );
 return source.replace( before, after );
}

/** Experimental shader only: one 64-lane workgroup per candidate. No runner uses it. */
export function makeWorkgroupOptimizerShader() {
 let source = makeCompactOptimizerShader();
 source = replaceOne( source, '@compute @workgroup_size(1)\nfn main(@builtin(global_invocation_id) id: vec3u) {', `var<workgroup> sums: array<f32, 64>;
var<workgroup> counts: array<u32, 64>;
var<workgroup> errors: array<u32, 64>;
var<workgroup> expected_counts: array<u32, 64>;
@compute @workgroup_size(64)
fn main(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {` );
 const start = source.indexOf( ' if (id.y != 0u' );
 const end = source.indexOf( '   let x = pixel % size; let y = pixel / size;', start );
 if ( start < 0 || end < 0 ) throw new Error( 'Compact shader body changed; workgroup derivation requires review.' );
 source = source.slice( 0, start ) + ` // No lane returns: invalid metadata and pixels become reduced error flags.
 let size = params.size;
 let trace_index = params.offset + group.x;
 let trace_valid = group.y == 0u && group.z == 0u && group.x < params.count &&
  trace_index >= params.offset && trace_index < arrayLength(&moves) && trace_index < arrayLength(&result);
 var candidate = Move(0u, 0u, 0u, 0u);
 if (trace_valid) { candidate = moves[trace_index]; }
 let side = size / 8u;
 var valid = trace_valid && (size == 64u || size == 128u) &&
  candidate.tile_a != candidate.tile_b && candidate.tile_a < side * side && candidate.tile_b < side * side &&
  arrayLength(&ranks) == size * size && arrayLength(&phases) == side * side &&
  arrayLength(&destination) == side * side && params.epsilon == params.epsilon &&
  params.epsilon > 0.0 && params.epsilon <= 3.4e38;
 let indices_length = arrayLength(&footprint_indices);
 if (candidate.footprint_start > indices_length) { valid = false; }
 if (valid && (candidate.footprint_count == 0u || candidate.footprint_count > 512u ||
     candidate.footprint_count > indices_length - candidate.footprint_start)) { valid = false; }
 var delta = 0.0;
 var affected = 0u;
 var error = select(1u, 0u, valid);
 var expected_count = 0u;
 if (valid) { for (var pixel = lane; pixel < size * size; pixel += 64u) { if (in_footprint(pixel % size, pixel / size, candidate.tile_a) || in_footprint(pixel % size, pixel / size, candidate.tile_b)) { expected_count++; } } }
 if (valid) {
  for (var k = lane; k < candidate.footprint_count; k += 64u) {
   let pixel = footprint_indices[candidate.footprint_start + k];
   // Check bounds, membership and strict row-major ordering, including cross-lane neighbors.
   var pixel_valid = pixel < size * size;
   if (pixel_valid) { pixel_valid = in_footprint(pixel % size, pixel / size, candidate.tile_a) || in_footprint(pixel % size, pixel / size, candidate.tile_b); }
   if (k > 0u && footprint_indices[candidate.footprint_start + k - 1u] >= pixel) { pixel_valid = false; }
   if (!pixel_valid) { error = 1u; continue; }
` + source.slice( end );
 const finish = source.indexOf( ' let normalized = delta / f32(size * size * 28u);' );
 if ( finish < 0 ) throw new Error( 'Compact shader tail changed; workgroup derivation requires review.' );
 source = source.slice( 0, finish ) + ` }
 if (delta != delta || abs(delta) > 3.4e38) { error = 1u; }
 sums[lane] = delta;
 counts[lane] = affected;
 errors[lane] = error;
 expected_counts[lane] = expected_count;
 workgroupBarrier();
 for (var stride = 32u; stride > 0u; stride /= 2u) {
  if (lane < stride) {
   sums[lane] += sums[lane + stride];
   counts[lane] += counts[lane + stride];
   errors[lane] |= errors[lane + stride];
   expected_counts[lane] += expected_counts[lane + stride];
  }
  workgroupBarrier();
 }
 if (lane == 0u && trace_valid) {
  result[trace_index].delta = 0.0;
  result[trace_index].affected = 0u;
  result[trace_index].status = 1u;
  result[trace_index].pad = 0u;
  let normalized = sums[0] / f32(size * size * 28u);
  if (errors[0] == 0u && counts[0] == expected_counts[0] && normalized == normalized && abs(normalized) <= 3.4e38) {
   result[trace_index].delta = normalized;
   result[trace_index].affected = counts[0];
   if (normalized < -params.epsilon) {
    destination[candidate.tile_a] = phases[candidate.tile_b];
    destination[candidate.tile_b] = phases[candidate.tile_a];
    result[trace_index].pad = 1u;
   }
   result[trace_index].status = 0u;
  }
 }
}
`;
 return source;
}
