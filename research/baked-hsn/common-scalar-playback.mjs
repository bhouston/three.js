/** Common post-optimization scalar evaluation representation.
 * Frame-major z/y/x input; this does not change optimizer state or its loss.
 */
export const SCALAR_SIZE = 128;
export const SCALAR_DEPTH = 32;
export const SCALAR_COUNT = SCALAR_SIZE * SCALAR_SIZE * SCALAR_DEPTH;
const UINT32_MAX = 0xffffffff;

/** Floor each valid unit value to its 8-bit stratum. No clamping or NaN coercion. */
export function quantizeScalarVolume( values ) {
 if ( ! ( values instanceof Float32Array ) || values.length !== SCALAR_COUNT ) throw new RangeError( 'Expected a 128×128×32 Float32Array.' );
 const bytes = new Uint8Array( SCALAR_COUNT );
 for ( let i = 0; i < values.length; i ++ ) {
  const value = values[ i ];
  if ( ! Number.isFinite( value ) || value < 0 || value >= 1 ) throw new RangeError( `Invalid unit value at ${i}.` );
  bytes[ i ] = Math.floor( value * 256 );
 }
 return bytes;
}

/** Common FAST/GSA scalar addressing, with an explicit u32 frame domain. */
export function scalarAtlasIndex( x, y, frame ) {
 if ( ! Number.isSafeInteger( x ) || ! Number.isSafeInteger( y ) || ! Number.isInteger( frame ) || frame < 0 || frame > UINT32_MAX ) throw new RangeError( 'Expected safe integer coordinates and a u32 frame.' );
 const wrap = v => ( ( v % SCALAR_SIZE ) + SCALAR_SIZE ) % SCALAR_SIZE;
 const cycle = Math.floor( frame / SCALAR_DEPTH ) % SCALAR_SIZE;
 const xx = wrap( wrap( x ) + 37 * cycle ), yy = wrap( wrap( y ) + 71 * cycle );
 return ( frame % SCALAR_DEPTH * SCALAR_SIZE + yy ) * SCALAR_SIZE + xx;
}

/** Return the midpoint of the encoded stratum, not the raw optimizer value. */
export function sampleScalarVolume( bytes, x, y, frame ) {
 if ( ! ( bytes instanceof Uint8Array ) || bytes.length !== SCALAR_COUNT ) throw new RangeError( 'Expected a 128×128×32 Uint8Array.' );
 return ( bytes[ scalarAtlasIndex( x, y, frame ) ] + .5 ) / 256;
}
