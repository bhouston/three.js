import { Curve } from '../core/Curve.js';
import { QuadraticBezier } from '../core/Interpolations.js';
import { Vector3 } from '../../math/Vector3.js';

/**
 * A curve representing a 3D Quadratic Bezier curve.
 *
 * @augments Curve
 */
class QuadraticBezierCurve3 extends Curve {

	/**
	 * Constructs a new Quadratic Bezier curve.
	 *
	 * @param {Vector3} [v0] - The start point.
	 * @param {Vector3} [v1] - The control point.
	 * @param {Vector3} [v2] - The end point.
	 */
	constructor( v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3() ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isQuadraticBezierCurve3 = true;

		this.type = 'QuadraticBezierCurve3';

		/**
		 * The start point.
		 *
		 * @type {Vector3}
		 */
		this.v0 = v0;

		/**
		 * The control point.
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
	 * Returns a point on the curve.
	 *
	 * @param {NormalizedFloat} t - A interpolation factor representing a position on the curve. Must be in the range `[0,1]`.
	 * @param {Vector3} [optionalTarget] - The optional target vector the result is written to.
	 * @return {Vector3} The position on the curve.
	 * @ensures result === optionalTarget
	 * @ensures implies( t === 0, Object.is( result.x, old( this.v0.x ) ) )
	 * @ensures implies( t === 0, Object.is( result.y, old( this.v0.y ) ) )
	 * @ensures implies( t === 0, Object.is( result.z, old( this.v0.z ) ) )
	 * @ensures implies( t === 1, Object.is( result.x, old( this.v2.x ) ) )
	 * @ensures implies( t === 1, Object.is( result.y, old( this.v2.y ) ) )
	 * @ensures implies( t === 1, Object.is( result.z, old( this.v2.z ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.x, ( 1 - t ) * ( 1 - t ) * old( this.v0.x ) + 2 * ( 1 - t ) * t * old( this.v1.x ) + t * t * old( this.v2.x ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.y, ( 1 - t ) * ( 1 - t ) * old( this.v0.y ) + 2 * ( 1 - t ) * t * old( this.v1.y ) + t * t * old( this.v2.y ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.z, ( 1 - t ) * ( 1 - t ) * old( this.v0.z ) + 2 * ( 1 - t ) * t * old( this.v1.z ) + t * t * old( this.v2.z ) ) )
	 */
	getPoint( t, optionalTarget = new Vector3() ) {

		const point = optionalTarget;

		const v0 = this.v0, v1 = this.v1, v2 = this.v2;

		point.set(
			QuadraticBezier( t, v0.x, v1.x, v2.x ),
			QuadraticBezier( t, v0.y, v1.y, v2.y ),
			QuadraticBezier( t, v0.z, v1.z, v2.z )
		);

		return point;

	}

	/**
	 * @param {QuadraticBezierCurve3} source - The curve to copy.
	 * @return {QuadraticBezierCurve3} A reference to this curve.
	 * @ensures result === this
	 * @ensures this.arcLengthDivisions === source.arcLengthDivisions
	 * @ensures this.cacheArcLengths === null
	 * @ensures implies( this.v1 !== this.v0 && this.v1 !== source.v0 && this.v2 !== this.v0 && this.v2 !== source.v0, Object.is( this.v0.x, source.v0.x ) && Object.is( this.v0.y, source.v0.y ) && Object.is( this.v0.z, source.v0.z ) )
	 * @ensures implies( this.v2 !== this.v1 && this.v2 !== source.v1, Object.is( this.v1.x, source.v1.x ) && Object.is( this.v1.y, source.v1.y ) && Object.is( this.v1.z, source.v1.z ) )
	 * @ensures Object.is( this.v2.x, source.v2.x ) && Object.is( this.v2.y, source.v2.y ) && Object.is( this.v2.z, source.v2.z )
	 */
	copy( source ) {

		super.copy( source );

		this.v0.copy( source.v0 );
		this.v1.copy( source.v1 );
		this.v2.copy( source.v2 );

		return this;

	}

	toJSON() {

		const data = super.toJSON();

		data.v0 = this.v0.toArray();
		data.v1 = this.v1.toArray();
		data.v2 = this.v2.toArray();

		return data;

	}

	fromJSON( json ) {

		super.fromJSON( json );

		this.v0.fromArray( json.v0 );
		this.v1.fromArray( json.v1 );
		this.v2.fromArray( json.v2 );

		return this;

	}

}

export { QuadraticBezierCurve3 };
