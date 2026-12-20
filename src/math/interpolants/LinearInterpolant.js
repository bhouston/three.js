import { Interpolant } from '../Interpolant.js';

/**
 * A basic linear interpolant.
 *
 * @augments Interpolant
 */
class LinearInterpolant extends Interpolant {

	/**
	 * Constructs a new linear interpolant.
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
	 * @param {float64} t0
	 * @param {float64} t
	 * @param {float64} t1
	 * @return {TypedArray} The result buffer.
	 * @requires disjointFloat64( this.sampleValues, this.resultBuffer )
	 * @requires this.sampleValues.length === 6
	 * @requires this.resultBuffer.length === 3
	 * @requires this.valueSize === 3
	 * @requires i1 === 1
	 * @snapshot span = t1 - t0
	 * @snapshot weight = Number.isFinite( span ) ? ( t - t0 ) / span : ( t * 0.5 - t0 * 0.5 ) / ( t1 * 0.5 - t0 * 0.5 )
	 * @ensures result === this.resultBuffer
	 * @ensures Object.is( result[ 0 ], this.sampleValues[ 0 ] * ( 1 - weight ) + this.sampleValues[ 3 ] * weight )
	 * @ensures Object.is( result[ 1 ], this.sampleValues[ 1 ] * ( 1 - weight ) + this.sampleValues[ 4 ] * weight )
	 * @ensures Object.is( result[ 2 ], this.sampleValues[ 2 ] * ( 1 - weight ) + this.sampleValues[ 5 ] * weight )
	 */
	interpolate_( i1, t0, t, t1 ) {

		const result = this.resultBuffer,
			values = this.sampleValues,
			stride = this.valueSize,

			offset1 = i1 * stride,
			offset0 = offset1 - stride,

			// Halve the time coordinates when the difference of finite endpoints overflows.
			span = t1 - t0,
			weight1 = Number.isFinite( span ) ? ( t - t0 ) / span : ( t * 0.5 - t0 * 0.5 ) / ( t1 * 0.5 - t0 * 0.5 ),
			weight0 = 1 - weight1;

		for ( let i = 0; i !== stride; ++ i ) {

			result[ i ] =
					values[ offset0 + i ] * weight0 +
					values[ offset1 + i ] * weight1;

		}

		return result;

	}

}


export { LinearInterpolant };
