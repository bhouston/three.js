import { Vector3 } from '../../math/Vector3.js';
import { Curve } from '../core/Curve.js';

/**
 * A curve representing a 3D line segment.
 *
 * @augments Curve
 */
class LineCurve3 extends Curve {

	/**
	 * Constructs a new line curve.
	 *
	 * @param {Vector3} [v1] - The start point.
	 * @param {Vector3} [v2] - The end point.
	 */
	constructor( v1 = new Vector3(), v2 = new Vector3() ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isLineCurve3 = true;

		this.type = 'LineCurve3';

		/**
		 * The start point.
		 *
		 * @type {Vector3}
		 */
		this.v1 = v1;

		/**
		 * The end point.
		 *
		 * @type {Vector3}
		 */
		this.v2 = v2;

	}

	/**
	 * Returns a point on the line.
	 *
	 * @param {NormalizedFloat} t - A interpolation factor representing a position on the line. Must be in the range `[0,1]`.
	 * @param {Vector3} [optionalTarget] - The optional target vector the result is written to.
	 * @return {Vector3} The position on the line.
	 * @requires optionalTarget !== this.v1
	 * @ensures result === optionalTarget
	 * @ensures implies( t === 0 && Number.isFinite( old( this.v2.x ) - old( this.v1.x ) ), result.x === old( this.v1.x ) )
	 * @ensures implies( t === 0 && Number.isFinite( old( this.v2.y ) - old( this.v1.y ) ), result.y === old( this.v1.y ) )
	 * @ensures implies( t === 0 && Number.isFinite( old( this.v2.z ) - old( this.v1.z ) ), result.z === old( this.v1.z ) )
	 * @ensures implies( t === 1, Object.is( result.x, old( this.v2.x ) ) )
	 * @ensures implies( t === 1, Object.is( result.y, old( this.v2.y ) ) )
	 * @ensures implies( t === 1, Object.is( result.z, old( this.v2.z ) ) )
	 * @ensures implies( t !== 1, Object.is( result.x, ( old( this.v2.x ) - old( this.v1.x ) ) * t + old( this.v1.x ) ) )
	 * @ensures implies( t !== 1, Object.is( result.y, ( old( this.v2.y ) - old( this.v1.y ) ) * t + old( this.v1.y ) ) )
	 * @ensures implies( t !== 1, Object.is( result.z, ( old( this.v2.z ) - old( this.v1.z ) ) * t + old( this.v1.z ) ) )
	 */
	getPoint( t, optionalTarget = new Vector3() ) {

		const point = optionalTarget;

		if ( t === 1 ) {

			point.copy( this.v2 );

		} else {

			point.copy( this.v2 ).sub( this.v1 );
			point.multiplyScalar( t ).add( this.v1 );

		}

		return point;

	}

	// Line curve is linear, so we can overwrite default getPointAt
	/**
	 * @param {NormalizedFloat} u - Parameter along the line.
	 * @param {Vector3} [optionalTarget] - Target vector.
	 * @return {Vector3} The resulting vector.
	 * @requires optionalTarget !== undefined
	 * @requires optionalTarget !== this.v1
	 * @ensures result === optionalTarget
	 * @ensures implies( u === 1, Object.is( result.x, old( this.v2.x ) ) )
	 * @ensures implies( u === 1, Object.is( result.y, old( this.v2.y ) ) )
	 * @ensures implies( u === 1, Object.is( result.z, old( this.v2.z ) ) )
	 */
	getPointAt( u, optionalTarget ) {

		return this.getPoint( u, optionalTarget );

	}

	/**
	 * @param {NormalizedFloat} t - Parameter along the line.
	 * @param {Vector3} [optionalTarget] - Target vector.
	 * @return {Vector3} The resulting vector.
	 * @requires !Number.isNaN( this.v2.x - this.v1.x )
	 * @requires !Number.isNaN( this.v2.y - this.v1.y )
	 * @requires !Number.isNaN( this.v2.z - this.v1.z )
	 * @ensures result === optionalTarget
	 * @ensures Object.is( result.x, ( old( this.v2.x ) - old( this.v1.x ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( result.y, ( old( this.v2.y ) - old( this.v1.y ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( result.z, ( old( this.v2.z ) - old( this.v1.z ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 */
	getTangent( t, optionalTarget = new Vector3() ) {

		return optionalTarget.subVectors( this.v2, this.v1 ).normalize();

	}

	/**
	 * @param {NormalizedFloat} u - Parameter along the line.
	 * @param {Vector3} [optionalTarget] - Target vector.
	 * @return {Vector3} The resulting vector.
	 * @requires optionalTarget !== undefined
	 * @requires !Number.isNaN( this.v2.x - this.v1.x )
	 * @requires !Number.isNaN( this.v2.y - this.v1.y )
	 * @requires !Number.isNaN( this.v2.z - this.v1.z )
	 * @ensures result === optionalTarget
	 * @ensures Object.is( result.x, ( old( this.v2.x ) - old( this.v1.x ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( result.y, ( old( this.v2.y ) - old( this.v1.y ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( result.z, ( old( this.v2.z ) - old( this.v1.z ) ) * ( 1 / ( Math.sqrt( ( old( this.v2.x ) - old( this.v1.x ) ) * ( old( this.v2.x ) - old( this.v1.x ) ) + ( old( this.v2.y ) - old( this.v1.y ) ) * ( old( this.v2.y ) - old( this.v1.y ) ) + ( old( this.v2.z ) - old( this.v1.z ) ) * ( old( this.v2.z ) - old( this.v1.z ) ) ) || 1 ) ) )
	 */
	getTangentAt( u, optionalTarget ) {

		return this.getTangent( u, optionalTarget );

	}

	/**
	 * @param {LineCurve3} source - The curve to copy.
	 * @return {LineCurve3} A reference to this curve.
	 * @ensures result === this
	 * @ensures this.arcLengthDivisions === source.arcLengthDivisions
	 * @ensures this.cacheArcLengths === null
	 * @ensures implies( this.v2 !== this.v1 && this.v2 !== source.v1, Object.is( this.v1.x, source.v1.x ) && Object.is( this.v1.y, source.v1.y ) && Object.is( this.v1.z, source.v1.z ) )
	 * @ensures Object.is( this.v2.x, source.v2.x ) && Object.is( this.v2.y, source.v2.y ) && Object.is( this.v2.z, source.v2.z )
	 */
	copy( source ) {

		super.copy( source );

		this.v1.copy( source.v1 );
		this.v2.copy( source.v2 );

		return this;

	}

	toJSON() {

		const data = super.toJSON();

		data.v1 = this.v1.toArray();
		data.v2 = this.v2.toArray();

		return data;

	}

	fromJSON( json ) {

		super.fromJSON( json );

		this.v1.fromArray( json.v1 );
		this.v2.fromArray( json.v2 );

		return this;

	}

}

export { LineCurve3 };
