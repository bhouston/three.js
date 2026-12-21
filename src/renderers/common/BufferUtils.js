import { GPU_CHUNK_BYTES } from './Constants.js';

/**
 * This function is usually called with the length in bytes of an array buffer.
 * It rounds the length up to the next chunk boundary, leaving aligned lengths unchanged.
 *
 * @function
 * @param {uint32} floatLength - The buffer length.
 * @return {NonNegativeInteger} The padded length.
 * @requires uintRange( floatLength, Uint32.MAX_VALUE )
 * @ensures result >= floatLength
 * @ensures result < floatLength + 16
 * @ensures result % 16 === 0
 * @ensures result <= Uint32.MAX_VALUE + 1
 */
function getFloatLength( floatLength ) {

	// ensure chunk size alignment (STD140 layout)

	return floatLength + ( ( GPU_CHUNK_BYTES - ( floatLength % GPU_CHUNK_BYTES ) ) % GPU_CHUNK_BYTES );

}

/**
 * Rounds each vector length up to a multiple of four, then rounds the total
 * up to a multiple of sixteen. The result uses the same unit as the input.
 * For a byte count, supply the length of each vector in bytes.
 *
 * @function
 * @param {uint32} count - The number of vectors.
 * @param {uint32} [vectorLength=4] - The length of one vector in the desired unit.
 * @return {NonNegativeInteger} The padded length.
 * @requires uintRange( count, 4000000 )
 * @requires uintRange( vectorLength, 1024 )
 * @ensures result >= count * ( vectorLength + ( 4 - vectorLength % 4 ) % 4 )
 * @ensures result < count * ( vectorLength + ( 4 - vectorLength % 4 ) % 4 ) + 16
 * @ensures result >= count * vectorLength
 * @ensures result < count * ( vectorLength + 3 ) + 16
 * @ensures result % 16 === 0
 * @ensures result <= Uint32.MAX_VALUE
 */
function getVectorLength( count, vectorLength = 4 ) {

	const strideLength = getStrideLength( vectorLength );

	const floatLength = strideLength * count;

	return getFloatLength( floatLength );

}

/**
 * This function is called with a vector length and ensure the computed length
 * matches a predefined stride (in this case `4`).
 *
 * @function
 * @param {uint32} vectorLength - The length of one vector in the desired unit.
 * @return {NonNegativeInteger} The padded length.
 * @requires uintRange( vectorLength, Uint32.MAX_VALUE )
 * @ensures result >= vectorLength
 * @ensures result < vectorLength + 4
 * @ensures result % 4 === 0
 * @ensures result <= Uint32.MAX_VALUE + 1
 */
function getStrideLength( vectorLength ) {

	const strideLength = 4;

	return vectorLength + ( ( strideLength - ( vectorLength % strideLength ) ) % strideLength );

}

export {
	getFloatLength,
	getVectorLength,
	getStrideLength
};
