import { Interpolant } from '../Interpolant.js';

/**
 * Interpolant that evaluates to the sample value at the position preceding
 * the parameter.
 *
 * @augments Interpolant
 */
class DiscreteInterpolant extends Interpolant {

	/**
	 * Constructs a new discrete interpolant.
	 *
	 * @param {TypedArray} parameterPositions - The ascending parameter positions of the samples, e.g. keyframe times.
	 * @param {TypedArray} sampleValues - The sample values.
	 * @param {NonNegativeInteger} sampleSize - The sample size
	 * @param {TypedArray} [resultBuffer] - The result buffer.
	 */
	constructor( parameterPositions, sampleValues, sampleSize, resultBuffer ) {

		super( parameterPositions, sampleValues, sampleSize, resultBuffer );

	}

	/**
	 * @param {NonNegativeInteger} i1
	 * @return {TypedArray} The result buffer.
	 * @requires disjointFloat64( this.sampleValues, this.resultBuffer )
	 * @requires this.sampleValues.length === 6
	 * @requires this.resultBuffer.length === 3
	 * @requires this.valueSize === 3
	 * @requires i1 === 1
	 * @ensures result === this.resultBuffer
	 * @ensures Object.is( result[ 0 ], this.sampleValues[ 0 ] )
	 * @ensures Object.is( result[ 1 ], this.sampleValues[ 1 ] )
	 * @ensures Object.is( result[ 2 ], this.sampleValues[ 2 ] )
	 */
	interpolate_( i1 /*, t0, t, t1 */ ) {

		return this.copySampleValue_( i1 - 1 );

	}

}


export { DiscreteInterpolant };
