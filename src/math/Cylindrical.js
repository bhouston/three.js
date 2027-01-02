/**
 * This class can be used to represent points in 3D space as
 * [Cylindrical coordinates](https://en.wikipedia.org/wiki/Cylindrical_coordinate_system).
 */
class Cylindrical {

	/**
	 * Constructs a new cylindrical.
	 *
	 * @param {float64} [radius=1] - The distance from the origin to a point in the x-z plane.
	 * @param {float64} [theta=0] - A counterclockwise angle in the x-z plane measured in radians from the positive z-axis.
	 * @param {float64} [y=0] - The height above the x-z plane.
	 */
	constructor( radius = 1, theta = 0, y = 0 ) {

		/**
		 * The distance from the origin to a point in the x-z plane.
		 *
		 * @type {float64}
		 * @default 1
		 */
		this.radius = radius;

		/**
		 * A counterclockwise angle in the x-z plane measured in radians from the positive z-axis.
		 *
		 * @type {float64}
		 * @default 0
		 */
		this.theta = theta;

		/**
		 * The height above the x-z plane.
		 *
		 * @type {float64}
		 * @default 0
		 */
		this.y = y;

	}

	/**
	 * Sets the cylindrical components by copying the given values.
	 *
	 * @param {float64} radius - The radius.
	 * @param {float64} theta - The theta angle.
	 * @param {float64} y - The height value.
	 * @return {Cylindrical} A reference to this cylindrical.
	 * @ensures result === this
	 * @ensures Object.is( this.radius, radius )
	 * @ensures Object.is( this.theta, theta )
	 * @ensures Object.is( this.y, y )
	 */
	set( radius, theta, y ) {

		this.radius = radius;
		this.theta = theta;
		this.y = y;

		return this;

	}

	/**
	 * Copies the values of the given cylindrical to this instance.
	 *
	 * @param {Cylindrical} other - The cylindrical to copy.
	 * @return {Cylindrical} A reference to this cylindrical.
	 * @ensures result === this
	 * @ensures Object.is( this.radius, old( other.radius ) )
	 * @ensures Object.is( this.theta, old( other.theta ) )
	 * @ensures Object.is( this.y, old( other.y ) )
	 */
	copy( other ) {

		this.radius = other.radius;
		this.theta = other.theta;
		this.y = other.y;

		return this;

	}

	/**
	 * Sets the cylindrical components from the given vector which is assumed to hold
	 * Cartesian coordinates.
	 *
	 * @param {Vector3} v - The vector to set.
	 * @return {Cylindrical} A reference to this cylindrical.
	 * @requires !Number.isNaN( v.x ) && !Number.isNaN( v.z )
	 * @ensures result === this
	 * @ensures Object.is( this.radius, Math.sqrt( v.x * v.x + v.z * v.z ) )
	 * @ensures Object.is( this.y, v.y )
	 * @ensures Object.is( this.theta, Math.atan2( v.x, v.z ) )
	 * @ensures -4 < this.theta && this.theta < 4
	 */
	setFromVector3( v ) {

		return this.setFromCartesianCoords( v.x, v.y, v.z );

	}

	/**
	 * Sets the cylindrical components from the given Cartesian coordinates.
	 *
	 * @param {float64} x - The x value.
	 * @param {float64} y - The y value.
	 * @param {float64} z - The z value.
	 * @return {Cylindrical} A reference to this cylindrical.
	 * @requires !Number.isNaN( x ) && !Number.isNaN( z )
	 * @ensures result === this
	 * @ensures Object.is( this.radius, Math.sqrt( x * x + z * z ) )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.theta, Math.atan2( x, z ) )
	 * @ensures -4 < this.theta && this.theta < 4
	 */
	setFromCartesianCoords( x, y, z ) {

		this.radius = Math.sqrt( x * x + z * z );
		this.theta = Math.atan2( x, z );
		this.y = y;

		return this;

	}

	/**
	 * Returns a new cylindrical with copied values from this instance.
	 *
	 * @return {Cylindrical} A clone of this instance.
	 * @ensures result !== this
	 * @ensures Object.is( result.radius, old( this.radius ) )
	 * @ensures Object.is( result.theta, old( this.theta ) )
	 * @ensures Object.is( result.y, old( this.y ) )
	 * @ensures Object.is( this.radius, old( this.radius ) )
	 * @ensures Object.is( this.theta, old( this.theta ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 */
	clone() {

		return new this.constructor().copy( this );

	}

}

export { Cylindrical };
