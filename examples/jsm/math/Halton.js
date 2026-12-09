/** @module Halton */

/**
 * Returns an element of the Halton low-discrepancy sequence: the radical inverse of an index in a base.
 *
 * @param {number} index - The index, from 1.
 * @param {number} base - The base, a prime.
 * @return {number} The element, in [0, 1).
 */
function halton( index, base ) {

	let fraction = 1;
	let result = 0;

	while ( index > 0 ) {

		fraction /= base;
		result += fraction * ( index % base );
		index = Math.floor( index / base );

	}

	return result;

}

export { halton };
