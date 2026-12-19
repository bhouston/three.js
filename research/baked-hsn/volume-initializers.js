import { hsnBits } from './hsn.js';
import { GOLDEN_STEP } from './steps.js';

export const VOLUME_SIZE = 128;
export const VOLUME_DEPTH = 32;

function validateSeed( seed ) {

	if ( ! Number.isInteger( seed ) || seed < 0 || seed > 0x3fffffff ) throw new RangeError( 'Root seed must be an integer in [0, 2^30 - 1].' );

}

// Same PCG permutation as the pinned temporal white-noise sampler.
function pcg( value ) {

	const state = ( Math.imul( value, 747796405 ) + 2891336453 ) >>> 0;
	const word = Math.imul( ( state >>> ( ( state >>> 28 ) + 4 ) ) ^ state, 277803737 ) >>> 0;
	return ( ( word >>> 22 ) ^ word ) >>> 0;

}

/** Frame-major 128x128x32 raw uint32 samples; offset = (frame * 128 + y) * 128 + x.
 * HSN uses the pinned 1-value helper's derived seed 4 * rootSeed + 1 and golden step.
 * White uses the pinned temporal PCG sampler's dimension-zero seed salt.
 */
export function makeInitialVolumeU32( method, rootSeed ) {

	validateSeed( rootSeed );
	if ( method !== 'hsn' && method !== 'white' ) throw new RangeError( 'Unknown initializer.' );
	const volume = new Uint32Array( VOLUME_SIZE * VOLUME_SIZE * VOLUME_DEPTH );
	const dimensionSeed = rootSeed * 4 + 1;
	const whiteSalt = ( 1 + Math.imul( 1000, rootSeed ) ) >>> 0;
	for ( let frame = 0; frame < VOLUME_DEPTH; frame ++ ) {

		for ( let y = 0; y < VOLUME_SIZE; y ++ ) {

			for ( let x = 0; x < VOLUME_SIZE; x ++ ) {

				const offset = ( frame * VOLUME_SIZE + y ) * VOLUME_SIZE + x;
				volume[ offset ] = method === 'hsn' ? hsnBits( x, y, frame, dimensionSeed, GOLDEN_STEP ) : pcg( x ^ pcg( y ^ pcg( frame ^ pcg( whiteSalt ) ) ) );

			}

		}

	}

	return volume;

}

/** Convert top 24 bits to exactly representable float32 multiples of 2^-24. */
export function volumeToFloat24( raw ) {

	if ( ! ( raw instanceof Uint32Array ) ) throw new TypeError( 'Expected a Uint32Array.' );
	const result = new Float32Array( raw.length );
	for ( let i = 0; i < raw.length; i ++ ) result[ i ] = ( raw[ i ] >>> 8 ) / 16777216;
	return result;

}
