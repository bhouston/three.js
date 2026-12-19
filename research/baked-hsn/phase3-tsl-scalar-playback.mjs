import { RGBAIntegerFormat, UnsignedIntType } from '../../src/constants.js';
import { ivec2, uvec2, uint, textureLoad } from '../../src/Three.TSL.js';

/** Experimental TSL scalar playback over a Three.js unsigned integer texture. */
export function experimentalScalarHSN24( texture, pixel, frame, size, step ) {
 if ( ! texture?.isTexture || texture.format !== RGBAIntegerFormat || texture.type !== UnsignedIntType ) throw new TypeError( 'Expected a Three.js RGBA unsigned-int texture.' );
 if ( ! [ 64, 128 ].includes( size ) || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Expected size 64/128 and unsigned step.' );
 // Size is a power of two; pixel is a nonnegative uvec2 in texel coordinates.
 const coordinate = ivec2( uvec2( pixel ).bitAnd( uvec2( size - 1 ) ) );
 const value = textureLoad( texture, coordinate ).r;
 return uint( value ).add( uint( frame ).mul( uint( step ) ) ).shiftRight( uint( 8 ) );
}
