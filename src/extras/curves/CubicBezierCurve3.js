import { Curve } from '../core/Curve.js';
import { CubicBezier } from '../core/Interpolations.js';
import { Vector3 } from '../../math/Vector3.js';

/**
 * A curve representing a 3D Cubic Bezier curve.
 *
 * @augments Curve
 */
class CubicBezierCurve3 extends Curve {

	/**
	 * Constructs a new Cubic Bezier curve.
	 *
	 * @param {Vector3} [v0] - The start point.
	 * @param {Vector3} [v1] - The first control point.
	 * @param {Vector3} [v2] - The second control point.
	 * @param {Vector3} [v3] - The end point.
	 */
	constructor( v0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3() ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isCubicBezierCurve3 = true;

		this.type = 'CubicBezierCurve3';

		/**
		 * The start point.
		 *
		 * @type {Vector3}
		 */
		this.v0 = v0;

		/**
		 * The first control point.
		 *
		 * @type {Vector3}
		 */
		this.v1 = v1;

		/**
		 * The second control point.
		 *
		 * @type {Vector3}
		 */
		this.v2 = v2;

		/**
		 * The end point.
		 *
		 * @type {Vector3}
		 */
		this.v3 = v3;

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
	 * @ensures implies( t === 1, Object.is( result.x, old( this.v3.x ) ) )
	 * @ensures implies( t === 1, Object.is( result.y, old( this.v3.y ) ) )
	 * @ensures implies( t === 1, Object.is( result.z, old( this.v3.z ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.x, ( 1 - t ) * ( 1 - t ) * ( 1 - t ) * old( this.v0.x ) + 3 * ( 1 - t ) * ( 1 - t ) * t * old( this.v1.x ) + 3 * ( 1 - t ) * t * t * old( this.v2.x ) + t * t * t * old( this.v3.x ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.y, ( 1 - t ) * ( 1 - t ) * ( 1 - t ) * old( this.v0.y ) + 3 * ( 1 - t ) * ( 1 - t ) * t * old( this.v1.y ) + 3 * ( 1 - t ) * t * t * old( this.v2.y ) + t * t * t * old( this.v3.y ) ) )
	 * @ensures implies( t !== 0 && t !== 1, Object.is( result.z, ( 1 - t ) * ( 1 - t ) * ( 1 - t ) * old( this.v0.z ) + 3 * ( 1 - t ) * ( 1 - t ) * t * old( this.v1.z ) + 3 * ( 1 - t ) * t * t * old( this.v2.z ) + t * t * t * old( this.v3.z ) ) )
	 */
	getPoint( t, optionalTarget = new Vector3() ) {

		const point = optionalTarget;

		const v0 = this.v0, v1 = this.v1, v2 = this.v2, v3 = this.v3;

		point.set(
			CubicBezier( t, v0.x, v1.x, v2.x, v3.x ),
			CubicBezier( t, v0.y, v1.y, v2.y, v3.y ),
			CubicBezier( t, v0.z, v1.z, v2.z, v3.z )
		);

		return point;

	}

	/**
	 * @param {CubicBezierCurve3} source - The curve to copy.
	 * @return {CubicBezierCurve3} A reference to this curve.
	 * @ensures result === this
	 * @ensures this.arcLengthDivisions === source.arcLengthDivisions
	 * @ensures this.cacheArcLengths === null
	 * @ensures implies( this.v1 !== this.v0 && this.v1 !== source.v0 && this.v2 !== this.v0 && this.v2 !== source.v0 && this.v3 !== this.v0 && this.v3 !== source.v0, Object.is( this.v0.x, source.v0.x ) && Object.is( this.v0.y, source.v0.y ) && Object.is( this.v0.z, source.v0.z ) )
	 * @ensures implies( this.v2 !== this.v1 && this.v2 !== source.v1 && this.v3 !== this.v1 && this.v3 !== source.v1, Object.is( this.v1.x, source.v1.x ) && Object.is( this.v1.y, source.v1.y ) && Object.is( this.v1.z, source.v1.z ) )
	 * @ensures implies( this.v3 !== this.v2 && this.v3 !== source.v2, Object.is( this.v2.x, source.v2.x ) && Object.is( this.v2.y, source.v2.y ) && Object.is( this.v2.z, source.v2.z ) )
	 * @ensures Object.is( this.v3.x, source.v3.x ) && Object.is( this.v3.y, source.v3.y ) && Object.is( this.v3.z, source.v3.z )
	 */
	copy( source ) {

		super.copy( source );

		this.v0.copy( source.v0 );
		this.v1.copy( source.v1 );
		this.v2.copy( source.v2 );
		this.v3.copy( source.v3 );

		return this;

	}

	toJSON() {

		const data = super.toJSON();

		data.v0 = this.v0.toArray();
		data.v1 = this.v1.toArray();
		data.v2 = this.v2.toArray();
		data.v3 = this.v3.toArray();

		return data;

	}

	fromJSON( json ) {

		super.fromJSON( json );

		this.v0.fromArray( json.v0 );
		this.v1.fromArray( json.v1 );
		this.v2.fromArray( json.v2 );
		this.v3.fromArray( json.v3 );

		return this;

	}

}

export { CubicBezierCurve3 };
