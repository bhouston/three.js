import { makeColorOptimizerShader } from './phase3-color-optimizer-shader.mjs';
function replaceOne( source, before, after ) {
 if ( source.split( before ).length !== 2 ) throw new Error( 'Color shader changed; compact traversal requires review.' );
 return source.replace( before, after );
}
/** Keep per-pair f32 contribution order by traversing sorted row-major indices. */
export function makeCompactOptimizerShader() {
 let source = makeColorOptimizerShader();
 source = replaceOne( source, 'struct Move { tile_a: u32, tile_b: u32 }', `struct Move { tile_a: u32, tile_b: u32, footprint_start: u32, footprint_count: u32 }
@group(0) @binding(6) var<storage, read> footprint_indices: array<u32>;` );
 source = replaceOne( source, ' for (var y = 0u; y < size; y++) {\n  for (var x = 0u; x < size; x++) {\n   if (!(in_footprint(x, y, candidate.tile_a) || in_footprint(x, y, candidate.tile_b))) { continue; }', ` if (candidate.footprint_start > arrayLength(&footprint_indices) || candidate.footprint_count > arrayLength(&footprint_indices) - candidate.footprint_start) { return; }
 for (var k = 0u; k < candidate.footprint_count; k++) {
   let pixel = footprint_indices[candidate.footprint_start + k];
   if (pixel >= size * size) { return; }
   let x = pixel % size; let y = pixel / size;` );
 source = replaceOne( source, '   }\n  }\n }\n let normalized', '   }\n }\n let normalized' );
 return source;
}
