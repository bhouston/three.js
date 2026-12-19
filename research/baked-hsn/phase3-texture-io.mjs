import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';

export const TEXTURE_WRITE_WGSL = /* wgsl */`
struct Params { size: u32, pad0: u32, pad1: u32, pad2: u32 }
@group(0) @binding(0) var<storage, read> values: array<u32>;
@group(0) @binding(1) var outputTexture: texture_storage_2d<rgba32uint, write>;
@group(0) @binding(2) var<uniform> params: Params;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (id.x >= params.size || id.y >= params.size) { return; }
 let value = values[id.y * params.size + id.x];
 textureStore(outputTexture, vec2i(id.xy), vec4u(value, 0u, 0u, 0u));
}
`;
export const TEXTURE_READ_WGSL = /* wgsl */`
struct Params { size: u32, pad0: u32, pad1: u32, pad2: u32 }
@group(0) @binding(0) var source: texture_2d<u32>;
@group(0) @binding(1) var<storage, read_write> values: array<vec4u>;
@group(0) @binding(2) var<uniform> params: Params;
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (id.x >= params.size || id.y >= params.size) { return; }
 values[id.y * params.size + id.x] = textureLoad(source, vec2i(id.xy), 0);
}
`;

/** Independently check every RGBA uint32 word in a little-endian readback. */
export function verifyTextureWords( size, seed, frame, bytes ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2 ].includes( seed ) || ! [ 0, 4000000000 ].includes( frame ) || ! ( bytes instanceof Uint8Array ) || bytes.byteLength !== size * size * 16 ) throw new RangeError( 'Invalid texture preflight case or byte length.' );
 const expected = materializePhaseMask( createPhaseMask( size, seed ), frame );
 const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength );
 for ( let i = 0; i < expected.length; i ++ ) {
  if ( view.getUint32( i * 16, true ) !== expected[ i ] || view.getUint32( i * 16 + 4, true ) !== 0 || view.getUint32( i * 16 + 8, true ) !== 0 || view.getUint32( i * 16 + 12, true ) !== 0 ) throw new Error( `Texture readback mismatch at pixel ${i}.` );
 }
 return expected.length;
}
