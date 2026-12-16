import { float, Fn, uint, uvec2, uvec3, uvec4, vec2, vec3, vec4 } from 'three/tsl';

/**
 * Per-dimension steps (0.32 fixed point) of the R1, R2, R3 and R4 generalized golden ratio
 * low-discrepancy sequences: `round( fract( 1 / phi_d ** k ) * 2 ** 32 )`, where `phi_d` is the
 * real root of `x ** ( d + 1 ) = x + 1`. Multiply by a sample index as a `uint` and scale by
 * `2 ** - 32` for the sample in [0, 1). See
 * {@link https://web.archive.org/web/20250301162105/https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/}.
 */
export const R1_STEPS = [ 2654435769 ];
export const R2_STEPS = [ 3242174889, 2447445414 ];
export const R3_STEPS = [ 3518319155, 2882110345, 2360945575 ];
export const R4_STEPS = [ 3679390609, 3152041523, 2700274806, 2313257605 ];

/**
 * Returns the sample of the R1, R2, R3 or R4 sequence at an index, in [0, 1) per dimension.
 *
 * @param {Node<uint>} index - The sample index.
 * @param {number} dimensions - The number of dimensions, 1 to 4.
 * @return {Node<float>|Node<vec2>|Node<vec3>|Node<vec4>} The sample.
 */
export const rSequence = ( index, dimensions ) => {

	const steps = [ R1_STEPS, R2_STEPS, R3_STEPS, R4_STEPS ][ dimensions - 1 ];
	const unsignedType = [ uint, uvec2, uvec3, uvec4 ][ dimensions - 1 ];
	const floatType = [ float, vec2, vec3, vec4 ][ dimensions - 1 ];
	const values = unsignedType( ...steps ).mul( uint( index ) ).shiftRight( unsignedType( 8 ) );

	return floatType( values ).mul( 2 ** - 24 );

};

/**
 * Returns a TSL function that samples texture-free analytic noise with four independent dimensions.
 * Each pixel gets a hashed offset per dimension, and each dimension advances with the sample index
 * by its own step of the R4 sequence.
 *
 * @param {UniformNode<Vector2>} resolution
 * @param {number} [seed=0] - Hashed with the pixel so each pass gets independent noise.
 * @return {Function} Takes a uv and a frame or sample index, returns a `vec4` of samples in [0,1).
 */
export function bindAnalyticNoise( resolution, seed = 0 ) {

	return Fn( ( [ uvCoord, sampleIndex ] ) => {

		const pixel = uvec2( uvCoord.mul( resolution ).floor() );

		// pcg4d, Jarzynski and Olano 2020, "Hash Functions for GPU Rendering"

		const v = uvec4( pixel.x, pixel.y, uint( seed ), uint( 0x9e3779b9 ) ).mul( uint( 1664525 ) ).add( uint( 1013904223 ) ).toVar();

		const mix = () => {

			v.x.addAssign( v.y.mul( v.w ) );
			v.y.addAssign( v.z.mul( v.x ) );
			v.z.addAssign( v.x.mul( v.y ) );
			v.w.addAssign( v.y.mul( v.z ) );

		};

		mix();
		v.assign( v.bitXor( v.shiftRight( uvec4( 16 ) ) ) );
		mix();

		const values = v.add( uvec4( ...R4_STEPS ).mul( uint( sampleIndex ) ) );

		return vec4( values.shiftRight( uvec4( 8 ) ) ).mul( 2 ** - 24 );

	} );

}
