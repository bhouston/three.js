import { PHASE_DELTA_WGSL } from './phase3-phase-delta-wgsl.mjs';

function replaceOne( text, before, after ) {
 if ( text.split( before ).length !== 2 ) throw new Error( 'Serial delta shader changed; optimizer derivation must be reviewed.' );
 return text.replace( before, after );
}

/** One ordered dispatch per move; trace is indexed by the immutable per-move uniform. */
export function makeSerialOptimizerShader() {
 let source = PHASE_DELTA_WGSL;
 source = replaceOne( source, 'struct Params { size: u32, tile_a: u32, tile_b: u32, step: u32 }', 'struct Params { size: u32, tile_a: u32, tile_b: u32, step: u32, trace_index: u32, epsilon: f32 }' );
 source = replaceOne( source, 'var<storage, read> phases: array<u32>;', 'var<storage, read_write> phases: array<u32>;' );
 source = replaceOne( source, 'var<storage, read_write> result: Result;', 'var<storage, read_write> result: array<Result>;' );
 source = source.replaceAll( 'result.', 'result[params.trace_index].' );
 source = replaceOne( source, ' if (any(id != vec3u(0u))) { return; }', ' if (any(id != vec3u(0u)) || params.trace_index >= arrayLength(&result)) { return; }' );
 source = replaceOne( source, ' result[params.trace_index].status = 1u;', ' result[params.trace_index].status = 1u;\n result[params.trace_index].pad = 0u;' );
 source = replaceOne( source, ' result[params.trace_index].delta = delta / f32(size * size * 28u);\n result[params.trace_index].affected = affected;\n result[params.trace_index].status = 0u;', ` let normalized = delta / f32(size * size * 28u);
 if (normalized != normalized || abs(normalized) > 3.4e38) { return; }
 result[params.trace_index].delta = normalized;
 result[params.trace_index].affected = affected;
 if (normalized < -params.epsilon) {
  let temp = phases[params.tile_a];
  phases[params.tile_a] = phases[params.tile_b];
  phases[params.tile_b] = temp;
  result[params.trace_index].pad = 1u;
 }
 result[params.trace_index].status = 0u;` );
 return source;
}
