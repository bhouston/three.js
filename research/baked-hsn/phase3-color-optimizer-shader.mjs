import { makeSerialOptimizerShader } from './phase3-serial-optimizer-shader.mjs';

function replaceOne( text, before, after ) {
 if ( text.split( before ).length !== 2 ) throw new Error( 'Serial shader changed; parallel derivation requires review.' );
 return text.replace( before, after );
}
/** Each invocation reads one immutable color snapshot and owns two destination phases. */
export function makeColorOptimizerShader() {
 let source = makeSerialOptimizerShader();
 source = replaceOne( source, 'struct Params { size: u32, tile_a: u32, tile_b: u32, step: u32, trace_index: u32, epsilon: f32 }', `struct Params { size: u32, step: u32, offset: u32, count: u32, epsilon: f32 }
struct Move { tile_a: u32, tile_b: u32 }
@group(0) @binding(4) var<storage, read> moves: array<Move>;
@group(0) @binding(5) var<storage, read_write> destination: array<u32>;` );
 source = replaceOne( source, 'var<storage, read_write> phases: array<u32>;', 'var<storage, read> phases: array<u32>;' );
 source = replaceOne( source, ' if (any(id != vec3u(0u)) || params.trace_index >= arrayLength(&result)) { return; }', ` if (id.y != 0u || id.z != 0u || id.x >= params.count) { return; }
 let trace_index = params.offset + id.x;
 if (trace_index < params.offset || trace_index >= arrayLength(&moves) || trace_index >= arrayLength(&result)) { return; }
 let candidate = moves[trace_index];` );
 source = source.replaceAll( 'params.trace_index', 'trace_index' ).replaceAll( 'params.tile_a', 'candidate.tile_a' ).replaceAll( 'params.tile_b', 'candidate.tile_b' );
 source = replaceOne( source, 'arrayLength(&phases) != side * side', 'arrayLength(&phases) != side * side || arrayLength(&destination) != side * side' );
 source = replaceOne( source, '  phases[candidate.tile_a] = phases[candidate.tile_b];\n  phases[candidate.tile_b] = temp;', '  destination[candidate.tile_a] = phases[candidate.tile_b];\n  destination[candidate.tile_b] = temp;' );
 return source;
}
