import { clamp } from './MathUtils.js';

/**
 * This class can be used to represent points in 3D space as
 * [Spherical coordinates](https://en.wikipedia.org/wiki/Spherical_coordinate_system).
 */
class Spherical {

	/**
	 * Constructs a new spherical.
	 *
	 * @param {float64} [radius=1] - The radius, or the Euclidean distance (straight-line distance) from the point to the origin.
	 * @param {float64} [phi=0] - The polar angle in radians from the y (up) axis.
	 * @param {float64} [theta=0] - The equator/azimuthal angle in radians around the y (up) axis, measured from the positive z-axis towards the positive x-axis.
	 */
	constructor( radius = 1, phi = 0, theta = 0 ) {

		/**
		 * The radius, or the Euclidean distance (straight-line distance) from the point to the origin.
		 *
		 * @type {float64}
		 * @default 1
		 */
		this.radius = radius;

		/**
		 * The polar angle in radians from the y (up) axis.
		 *
		 * @type {float64}
		 * @default 0
		 */
		this.phi = phi;

		/**
		 * The equator/azimuthal angle in radians around the y (up) axis, measured from
		 * the positive z-axis towards the positive x-axis.
		 *
		 * @type {float64}
		 * @default 0
		 */
		this.theta = theta;

	}

	/**
	 * Sets the spherical components by copying the given values.
	 *
	 * @param {float64} radius - The radius.
	 * @param {float64} phi - The polar angle.
	 * @param {float64} theta - The azimuthal angle.
	 * @return {Spherical} A reference to this spherical.
	 * @ensures result === this
	 * @ensures Object.is( this.radius, radius )
	 * @ensures Object.is( this.phi, phi )
	 * @ensures Object.is( this.theta, theta )
	 */
	set( radius, phi, theta ) {

		this.radius = radius;
		this.phi = phi;
		this.theta = theta;

		return this;

	}

	/**
	 * Copies the values of the given spherical to this instance.
	 *
	 * @param {Spherical} other - The spherical to copy.
	 * @return {Spherical} A reference to this spherical.
	 * @ensures result === this
	 * @ensures Object.is( this.radius, old( other.radius ) )
	 * @ensures Object.is( this.phi, old( other.phi ) )
	 * @ensures Object.is( this.theta, old( other.theta ) )
	 */
	copy( other ) {

		this.radius = other.radius;
		this.phi = other.phi;
		this.theta = other.theta;

		return this;

	}

	/**
	 * Restricts the polar angle {@link Spherical#phi} to be between `0.000001` and pi -
	 * `0.000001`.
	 *
	 * @return {Spherical} A reference to this spherical.
	 * @requires !Number.isNaN( this.phi )
	 * @ensures result === this
	 * @ensures 0.000001 <= this.phi && this.phi <= Math.PI - 0.000001
	 * @ensures implies( old( this.phi ) < 0.000001, this.phi === 0.000001 )
	 * @ensures implies( old( this.phi ) > Math.PI - 0.000001, this.phi === Math.PI - 0.000001 )
	 * @ensures implies( 0.000001 <= old( this.phi ) && old( this.phi ) <= Math.PI - 0.000001, this.phi === old( this.phi ) )
	 * @ensures Object.is( this.theta, old( this.theta ) )
	 * @ensures Object.is( this.radius, old( this.radius ) )
	 */
	makeSafe() {

		const EPS = 0.000001;
		this.phi = clamp( this.phi, EPS, Math.PI - EPS );

		return this;

	}

	/**
	 * Sets the spherical components from the given vector which is assumed to hold
	 * Cartesian coordinates.
	 *
	 * @param {Vector3} v - The vector to set.
	 * @return {Spherical} A reference to this spherical.
	 * @requires !Number.isNaN( v.x ) && Number.isFinite( v.y ) && !Number.isNaN( v.z )
	 * @ensures result === this
	 * @ensures Object.is( this.radius, Math.sqrt( v.x * v.x + v.y * v.y + v.z * v.z ) )
	 * @ensures Object.is( this.theta, this.radius === 0 ? 0 : Math.atan2( v.x, v.z ) )
	 * @ensures Object.is( this.phi, this.radius === 0 ? 0 : Math.acos( Math.max( - 1, Math.min( 1, v.y / this.radius ) ) ) )
	 */
	setFromVector3( v ) {

		return this.setFromCartesianCoords( v.x, v.y, v.z );

	}

	/**
	 * Sets the spherical components from the given Cartesian coordinates.
	 *
	 * @param {float64} x - The x value.
	 * @param {FiniteNumber} y - The y value.
	 * @param {float64} z - The z value.
	 * @return {Spherical} A reference to this spherical.
	 * @requires !Number.isNaN( x ) && !Number.isNaN( z )
	 * @ensures result === this
	 * @ensures Object.is( this.radius, Math.sqrt( x * x + y * y + z * z ) )
	 * @ensures Object.is( this.theta, this.radius === 0 ? 0 : Math.atan2( x, z ) )
	 * @ensures Object.is( this.phi, this.radius === 0 ? 0 : Math.acos( Math.max( - 1, Math.min( 1, y / this.radius ) ) ) )
	 */
	setFromCartesianCoords( x, y, z ) {

		this.radius = Math.sqrt( x * x + y * y + z * z );

		if ( this.radius === 0 ) {

			this.theta = 0;
			this.phi = 0;

		} else {

			this.theta = Math.atan2( x, z );
			this.phi = Math.acos( clamp( y / this.radius, - 1, 1 ) );

		}

		return this;

	}

	/**
	 * Returns a new spherical with copied values from this instance.
	 *
	 * @return {Spherical} A clone of this instance.
	 * @ensures result !== this
	 * @ensures Object.is( result.radius, old( this.radius ) )
	 * @ensures Object.is( result.theta, old( this.theta ) )
	 * @ensures Object.is( result.phi, old( this.phi ) )
	 * @ensures Object.is( this.radius, old( this.radius ) )
	 * @ensures Object.is( this.theta, old( this.theta ) )
	 * @ensures Object.is( this.phi, old( this.phi ) )
	 */
	clone() {

		return new this.constructor().copy( this );

	}

}

export { Spherical };
