export const HSN_WGSL = /* wgsl */ `
struct Params { size: u32, seed: u32, frame: u32, step: u32 }
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> phaseSource: array<u32>;
@group(0) @binding(2) var<storage, read_write> output: array<u32>;
fn hashUint(input: u32) -> u32 {
 var v = input;
 v = (v ^ (v >> 16u)) * 0x21f0aaadu;
 v = (v ^ (v >> 15u)) * 0x735a2d97u;
 return v ^ (v >> 15u);
}
fn pixelHash(x: u32, y: u32, seed: u32) -> u32 {
 return hashUint((x * 0x9e3779b1u) ^ (y * 0x85ebca77u) ^ seed);
}
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
 let x = id.x; let y = id.y;
 if (x >= params.size || y >= params.size) { return; }
 var rank = 0u;
 for (var level = 0u; level < 3u; level++) {
  let scramble = pixelHash(x >> (level + 1u), y >> (level + 1u), params.seed ^ ((level + 1u) * 0x632be5abu));
  let a = (x >> level) & 1u; let b = (y >> level) & 1u;
  let low = select(b, a, (scramble & 4u) != 0u);
  let child = ((a ^ b) << 1u) | low;
  rank = rank | ((child ^ (scramble & 3u)) << (30u - 2u * level));
 }
 let width = params.size / 8u;
 let source = phaseSource[(y / 8u) * width + x / 8u];
 let phase = pixelHash(source % width, source / width, params.seed ^ 0x02e5be93u);
 output[y * params.size + x] = rank + phase + params.frame * params.step;
}
`;
