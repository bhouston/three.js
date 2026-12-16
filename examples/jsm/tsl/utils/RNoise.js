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

// Per-dimension pixel steps (0.32 fixed point): each dimension is a lattice over the screen with its own direction.
const PIXEL_X_STEPS = [ R2_STEPS[ 0 ], R2_STEPS[ 1 ], R3_STEPS[ 0 ], R3_STEPS[ 2 ] ];
const PIXEL_Y_STEPS = [ R2_STEPS[ 1 ], R2_STEPS[ 0 ], R3_STEPS[ 1 ], R1_STEPS[ 0 ] ];
const SEED_STEPS = [ R4_STEPS[ 1 ], R4_STEPS[ 2 ], R4_STEPS[ 3 ], R4_STEPS[ 0 ] ];

/**
 * Returns a TSL function that samples texture-free analytic noise with four independent dimensions.
 * Each dimension is a low-discrepancy lattice over the pixels with its own direction, and advances
 * with the sample index by its own step of the R4 sequence.
 *
 * @param {UniformNode<Vector2>} resolution
 * @param {number} [seed=0] - Shifts the phase of each dimension so each pass gets its own noise.
 * @return {Function} Takes a uv and a frame or sample index, returns a `vec4` of samples in [0,1).
 */
export function bindAnalyticNoise( resolution, seed = 0 ) {

	return Fn( ( [ uvCoord, sampleIndex ] ) => {

		const pixel = uvec2( uvCoord.mul( resolution ).floor() );

		const values = uvec4( ...PIXEL_X_STEPS ).mul( pixel.x )
			.add( uvec4( ...PIXEL_Y_STEPS ).mul( pixel.y ) )
			.add( uvec4( ...R4_STEPS ).mul( uint( sampleIndex ) ) )
			.add( uvec4( ...SEED_STEPS ).mul( uint( seed ) ) );

		return vec4( values.shiftRight( uvec4( 8 ) ) ).mul( 2 ** - 24 );

	} );

}
