import { clamp } from './MathUtils.js';
import { Quaternion } from './Quaternion.js';

/**
 * Class representing a 3D vector. A 3D vector is an ordered triplet of numbers
 * (labeled x, y and z), which can be used to represent a number of things, such as:
 *
 * - A point in 3D space.
 * - A direction and length in 3D space. In three.js the length will
 * always be the Euclidean distance(straight-line distance) from `(0, 0, 0)` to `(x, y, z)`
 * and the direction is also measured from `(0, 0, 0)` towards `(x, y, z)`.
 * - Any arbitrary ordered triplet of numbers.
 *
 * There are other things a 3D vector can be used to represent, such as
 * momentum vectors and so on, however these are the most
 * common uses in three.js.
 *
 * Iterating through a vector instance will yield its components `(x, y, z)` in
 * the corresponding order.
 * ```js
 * const a = new THREE.Vector3( 0, 1, 0 );
 *
 * //no arguments; will be initialised to (0, 0, 0)
 * const b = new THREE.Vector3( );
 *
 * const d = a.distanceTo( b );
 * ```
 */
class Vector3 {

	static {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.prototype.isVector3 = true;

	}

	/**
	 * Constructs a new 3D vector.
	 *
	 * @param {float64} [x=0] - The x value of this vector.
	 * @param {float64} [y=0] - The y value of this vector.
	 * @param {float64} [z=0] - The z value of this vector.
	 */
	constructor( x = 0, y = 0, z = 0 ) {

		/**
		 * The x value of this vector.
		 *
		 * @type {float64}
		 */
		this.x = x;

		/**
		 * The y value of this vector.
		 *
		 * @type {float64}
		 */
		this.y = y;

		/**
		 * The z value of this vector.
		 *
		 * @type {float64}
		 */
		this.z = z;

	}

	/**
	 * Sets the vector components.
	 *
	 * @param {float64} x - The value of the x component.
	 * @param {float64} y - The value of the y component.
	 * @param {float64} z - The value of the z component.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, x )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.z, z )
	 */
	set( x, y, z ) {

		if ( z === undefined ) z = this.z; // sprite.scale.set(x,y)

		this.x = x;
		this.y = y;
		this.z = z;

		return this;

	}

	/**
	 * Sets the vector components to the same value.
	 *
	 * @param {float64} scalar - The value to set for all vector components.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, scalar )
	 * @ensures Object.is( this.y, scalar )
	 * @ensures Object.is( this.z, scalar )
	 */
	setScalar( scalar ) {

		this.x = scalar;
		this.y = scalar;
		this.z = scalar;

		return this;

	}

	/**
	 * Sets the vector's x component to the given value.
	 *
	 * @param {float64} x - The value to set.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, x )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 */
	setX( x ) {

		this.x = x;

		return this;

	}

	/**
	 * Sets the vector's y component to the given value.
	 *
	 * @param {float64} y - The value to set.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.z, old( this.z ) )
	 */
	setY( y ) {

		this.y = y;

		return this;

	}

	/**
	 * Sets the vector's z component to the given value.
	 *
	 * @param {float64} z - The value to set.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, z )
	 */
	setZ( z ) {

		this.z = z;

		return this;

	}

	/**
	 * Allows to set a vector component with an index.
	 *
	 * @param {NonNegativeInteger} index - The component index. `0` equals to x, `1` equals to y, `2` equals to z.
	 * @param {float64} value - The value to set.
	 * @return {Vector3} A reference to this vector.
	 * @requires index === 0 || index === 1 || index === 2
	 * @ensures result === this
	 * @ensures Object.is( this.x, index === 0 ? value : old( this.x ) )
	 * @ensures Object.is( this.y, index === 1 ? value : old( this.y ) )
	 * @ensures Object.is( this.z, index === 2 ? value : old( this.z ) )
	 */
	setComponent( index, value ) {

		switch ( index ) {

			case 0: this.x = value; break;
			case 1: this.y = value; break;
			case 2: this.z = value; break;
			default: throw new Error( 'THREE.Vector3: index is out of range: ' + index );

		}

		return this;

	}

	/**
	 * Returns the value of the vector component which matches the given index.
	 *
	 * @param {NonNegativeInteger} index - The component index. `0` equals to x, `1` equals to y, `2` equals to z.
	 * @return {float64} A vector component value.
	 * @requires index === 0 || index === 1 || index === 2
	 * @ensures index !== 0 || Object.is( result, this.x )
	 * @ensures index !== 1 || Object.is( result, this.y )
	 * @ensures index !== 2 || Object.is( result, this.z )
	 */
	getComponent( index ) {

		switch ( index ) {

			case 0: return this.x;
			case 1: return this.y;
			case 2: return this.z;
			default: throw new Error( 'THREE.Vector3: index is out of range: ' + index );

		}

	}

	/**
	 * Returns a new vector with copied values from this instance.
	 *
	 * @return {Vector3} A clone of this instance.
	 * @ensures result !== this
	 * @ensures Object.is( result.x, old( this.x ) )
	 * @ensures Object.is( result.y, old( this.y ) )
	 * @ensures Object.is( result.z, old( this.z ) )
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 */
	clone() {

		return new this.constructor( this.x, this.y, this.z );

	}

	/**
	 * Copies the values of the given vector to this instance.
	 *
	 * @param {Vector3} v - The vector to copy.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( v.x ) )
	 * @ensures Object.is( this.y, old( v.y ) )
	 * @ensures Object.is( this.z, old( v.z ) )
	 */
	copy( v ) {

		this.x = v.x;
		this.y = v.y;
		this.z = v.z;

		return this;

	}

	/**
	 * Adds the given vector to this instance.
	 *
	 * @param {Vector3} v - The vector to add.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) + old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) + old( v.z ) )
	 */
	add( v ) {

		this.x += v.x;
		this.y += v.y;
		this.z += v.z;

		return this;

	}

	/**
	 * Adds the given scalar value to all components of this instance.
	 *
	 * @param {float64} s - The scalar to add.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + s )
	 * @ensures Object.is( this.y, old( this.y ) + s )
	 * @ensures Object.is( this.z, old( this.z ) + s )
	 */
	addScalar( s ) {

		this.x += s;
		this.y += s;
		this.z += s;

		return this;

	}

	/**
	 * Adds the given vectors and stores the result in this instance.
	 *
	 * @param {Vector3} a - The first vector.
	 * @param {Vector3} b - The second vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.x ) + old( b.x ) )
	 * @ensures Object.is( this.y, old( a.y ) + old( b.y ) )
	 * @ensures Object.is( this.z, old( a.z ) + old( b.z ) )
	 */
	addVectors( a, b ) {

		this.x = a.x + b.x;
		this.y = a.y + b.y;
		this.z = a.z + b.z;

		return this;

	}

	/**
	 * Adds the given vector scaled by the given factor to this instance.
	 *
	 * @param {Vector3|Vector4} v - The vector.
	 * @param {float64} s - The factor that scales `v`.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + old( v.x ) * s )
	 * @ensures Object.is( this.y, old( this.y ) + old( v.y ) * s )
	 * @ensures Object.is( this.z, old( this.z ) + old( v.z ) * s )
	 */
	addScaledVector( v, s ) {

		this.x += v.x * s;
		this.y += v.y * s;
		this.z += v.z * s;

		return this;

	}

	/**
	 * Subtracts the given vector from this instance.
	 *
	 * @param {Vector3} v - The vector to subtract.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) - old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) - old( v.z ) )
	 */
	sub( v ) {

		this.x -= v.x;
		this.y -= v.y;
		this.z -= v.z;

		return this;

	}

	/**
	 * Subtracts the given scalar value from all components of this instance.
	 *
	 * @param {float64} s - The scalar to subtract.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - s )
	 * @ensures Object.is( this.y, old( this.y ) - s )
	 * @ensures Object.is( this.z, old( this.z ) - s )
	 */
	subScalar( s ) {

		this.x -= s;
		this.y -= s;
		this.z -= s;

		return this;

	}

	/**
	 * Subtracts the given vectors and stores the result in this instance.
	 *
	 * @param {Vector3} a - The first vector.
	 * @param {Vector3} b - The second vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.x ) - old( b.x ) )
	 * @ensures Object.is( this.y, old( a.y ) - old( b.y ) )
	 * @ensures Object.is( this.z, old( a.z ) - old( b.z ) )
	 */
	subVectors( a, b ) {

		this.x = a.x - b.x;
		this.y = a.y - b.y;
		this.z = a.z - b.z;

		return this;

	}

	/**
	 * Multiplies the given vector with this instance.
	 *
	 * @param {Vector3} v - The vector to multiply.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) * old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) * old( v.z ) )
	 */
	multiply( v ) {

		this.x *= v.x;
		this.y *= v.y;
		this.z *= v.z;

		return this;

	}

	/**
	 * Multiplies the given scalar value with all components of this instance.
	 *
	 * @param {float64} scalar - The scalar to multiply.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * scalar )
	 * @ensures Object.is( this.y, old( this.y ) * scalar )
	 * @ensures Object.is( this.z, old( this.z ) * scalar )
	 */
	multiplyScalar( scalar ) {

		this.x *= scalar;
		this.y *= scalar;
		this.z *= scalar;

		return this;

	}

	/**
	 * Multiplies the given vectors and stores the result in this instance.
	 *
	 * @param {Vector3} a - The first vector.
	 * @param {Vector3} b - The second vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.x ) * old( b.x ) )
	 * @ensures Object.is( this.y, old( a.y ) * old( b.y ) )
	 * @ensures Object.is( this.z, old( a.z ) * old( b.z ) )
	 */
	multiplyVectors( a, b ) {

		this.x = a.x * b.x;
		this.y = a.y * b.y;
		this.z = a.z * b.z;

		return this;

	}

	/**
	 * Applies the given Euler rotation to this vector.
	 *
	 * @param {Euler} euler - The Euler angles.
	 * @return {Vector3} A reference to this vector.
	 */
	applyEuler( euler ) {

		return this.applyQuaternion( _quaternion.setFromEuler( euler ) );

	}

	/**
	 * Applies a rotation specified by an axis and an angle to this vector.
	 *
	 * @param {Vector3} axis - A normalized vector representing the rotation axis.
	 * @param {float64} angle - The angle in radians.
	 * @return {Vector3} A reference to this vector.
	 */
	applyAxisAngle( axis, angle ) {

		return this.applyQuaternion( _quaternion.setFromAxisAngle( axis, angle ) );

	}

	/**
	 * Multiplies this vector with the given 3x3 matrix.
	 *
	 * @param {Matrix3} m - The 3x3 matrix.
	 * @return {Vector3} A reference to this vector.
	 * @requires m.elements.length === 9
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * m.elements[ 0 ] + old( this.y ) * m.elements[ 3 ] + old( this.z ) * m.elements[ 6 ] )
	 * @ensures Object.is( this.y, old( this.x ) * m.elements[ 1 ] + old( this.y ) * m.elements[ 4 ] + old( this.z ) * m.elements[ 7 ] )
	 * @ensures Object.is( this.z, old( this.x ) * m.elements[ 2 ] + old( this.y ) * m.elements[ 5 ] + old( this.z ) * m.elements[ 8 ] )
	 */
	applyMatrix3( m ) {

		const x = this.x, y = this.y, z = this.z;
		const e = m.elements;

		this.x = e[ 0 ] * x + e[ 3 ] * y + e[ 6 ] * z;
		this.y = e[ 1 ] * x + e[ 4 ] * y + e[ 7 ] * z;
		this.z = e[ 2 ] * x + e[ 5 ] * y + e[ 8 ] * z;

		return this;

	}

	/**
	 * Multiplies this vector by the given normal matrix and normalizes
	 * the result.
	 *
	 * @param {Matrix3} m - The normal matrix.
	 * @return {Vector3} A reference to this vector.
	 * @requires m.elements.length === 9
	 * @requires !Number.isNaN( ( m.elements[ 0 ] * this.x + m.elements[ 3 ] * this.y + m.elements[ 6 ] * this.z ) )
	 * @requires !Number.isNaN( ( m.elements[ 1 ] * this.x + m.elements[ 4 ] * this.y + m.elements[ 7 ] * this.z ) )
	 * @requires !Number.isNaN( ( m.elements[ 2 ] * this.x + m.elements[ 5 ] * this.y + m.elements[ 8 ] * this.z ) )
	 * @ensures result === this
	 * @ensures Object.is( this.x, ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.y, ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.z, ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 3 ] * old( this.y ) + m.elements[ 6 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 7 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) ) || 1 ) ) )
	 */
	applyNormalMatrix( m ) {

		return this.applyMatrix3( m ).normalize();

	}

	/**
	 * Multiplies this vector (with an implicit 1 in the 4th dimension) by m, and
	 * divides by perspective.
	 *
	 * @param {Matrix4} m - The matrix to apply.
	 * @return {Vector3} A reference to this vector.
	 * @requires m.elements.length === 16
	 * @ensures result === this
	 * @ensures Object.is( this.x, ( old( this.x ) * m.elements[ 0 ] + old( this.y ) * m.elements[ 4 ] + old( this.z ) * m.elements[ 8 ] + m.elements[ 12 ] ) * ( 1 / ( old( this.x ) * m.elements[ 3 ] + old( this.y ) * m.elements[ 7 ] + old( this.z ) * m.elements[ 11 ] + m.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.y, ( old( this.x ) * m.elements[ 1 ] + old( this.y ) * m.elements[ 5 ] + old( this.z ) * m.elements[ 9 ] + m.elements[ 13 ] ) * ( 1 / ( old( this.x ) * m.elements[ 3 ] + old( this.y ) * m.elements[ 7 ] + old( this.z ) * m.elements[ 11 ] + m.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.z, ( old( this.x ) * m.elements[ 2 ] + old( this.y ) * m.elements[ 6 ] + old( this.z ) * m.elements[ 10 ] + m.elements[ 14 ] ) * ( 1 / ( old( this.x ) * m.elements[ 3 ] + old( this.y ) * m.elements[ 7 ] + old( this.z ) * m.elements[ 11 ] + m.elements[ 15 ] ) ) )
	 */
	applyMatrix4( m ) {

		const x = this.x, y = this.y, z = this.z;
		const e = m.elements;

		const w = 1 / ( e[ 3 ] * x + e[ 7 ] * y + e[ 11 ] * z + e[ 15 ] );

		this.x = ( e[ 0 ] * x + e[ 4 ] * y + e[ 8 ] * z + e[ 12 ] ) * w;
		this.y = ( e[ 1 ] * x + e[ 5 ] * y + e[ 9 ] * z + e[ 13 ] ) * w;
		this.z = ( e[ 2 ] * x + e[ 6 ] * y + e[ 10 ] * z + e[ 14 ] ) * w;

		return this;

	}

	/**
	 * Applies the given Quaternion to this vector.
	 *
	 * @param {Quaternion} q - The Quaternion (assumed to be normalized).
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + old( q.w ) * ( 2 * ( old( q.y ) * old( this.z ) - old( q.z ) * old( this.y ) ) ) + old( q.y ) * ( 2 * ( old( q.x ) * old( this.y ) - old( q.y ) * old( this.x ) ) ) - old( q.z ) * ( 2 * ( old( q.z ) * old( this.x ) - old( q.x ) * old( this.z ) ) ) )
	 * @ensures Object.is( this.y, old( this.y ) + old( q.w ) * ( 2 * ( old( q.z ) * old( this.x ) - old( q.x ) * old( this.z ) ) ) + old( q.z ) * ( 2 * ( old( q.y ) * old( this.z ) - old( q.z ) * old( this.y ) ) ) - old( q.x ) * ( 2 * ( old( q.x ) * old( this.y ) - old( q.y ) * old( this.x ) ) ) )
	 * @ensures Object.is( this.z, old( this.z ) + old( q.w ) * ( 2 * ( old( q.x ) * old( this.y ) - old( q.y ) * old( this.x ) ) ) + old( q.x ) * ( 2 * ( old( q.z ) * old( this.x ) - old( q.x ) * old( this.z ) ) ) - old( q.y ) * ( 2 * ( old( q.y ) * old( this.z ) - old( q.z ) * old( this.y ) ) ) )
	 */
	applyQuaternion( q ) {

		// quaternion q is assumed to have unit length

		const vx = this.x, vy = this.y, vz = this.z;
		const qx = q.x, qy = q.y, qz = q.z, qw = q.w;

		// t = 2 * cross( q.xyz, v );
		const tx = 2 * ( qy * vz - qz * vy );
		const ty = 2 * ( qz * vx - qx * vz );
		const tz = 2 * ( qx * vy - qy * vx );

		// v + q.w * t + cross( q.xyz, t );
		this.x = vx + qw * tx + qy * tz - qz * ty;
		this.y = vy + qw * ty + qz * tx - qx * tz;
		this.z = vz + qw * tz + qx * ty - qy * tx;

		return this;

	}

	/**
	 * Projects this vector from world space into the camera's normalized
	 * device coordinate (NDC) space.
	 *
	 * @param {Camera} camera - The camera.
	 * @return {Vector3} A reference to this vector.
	 */
	project( camera ) {

		return this.applyMatrix4( camera.matrixWorldInverse ).applyMatrix4( camera.projectionMatrix );

	}

	/**
	 * Unprojects this vector from the camera's normalized device coordinate (NDC)
	 * space into world space.
	 *
	 * @param {Camera} camera - The camera.
	 * @return {Vector3} A reference to this vector.
	 */
	unproject( camera ) {

		return this.applyMatrix4( camera.projectionMatrixInverse ).applyMatrix4( camera.matrixWorld );

	}

	/**
	 * Transforms this vector by the upper left 3x3 sub-matrix of the given 4x4 matrix,
	 * and normalizes the result.
	 *
	 * @param {Matrix4} m - The matrix.
	 * @return {Vector3} A reference to this vector.
	 * @requires m.elements.length === 16
	 * @requires !Number.isNaN( ( m.elements[ 0 ] * this.x + m.elements[ 4 ] * this.y + m.elements[ 8 ] * this.z ) )
	 * @requires !Number.isNaN( ( m.elements[ 1 ] * this.x + m.elements[ 5 ] * this.y + m.elements[ 9 ] * this.z ) )
	 * @requires !Number.isNaN( ( m.elements[ 2 ] * this.x + m.elements[ 6 ] * this.y + m.elements[ 10 ] * this.z ) )
	 * @ensures result === this
	 * @ensures Object.is( this.x, ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.y, ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.z, ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) * ( 1 / ( Math.sqrt( ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) * ( m.elements[ 0 ] * old( this.x ) + m.elements[ 4 ] * old( this.y ) + m.elements[ 8 ] * old( this.z ) ) + ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) * ( m.elements[ 1 ] * old( this.x ) + m.elements[ 5 ] * old( this.y ) + m.elements[ 9 ] * old( this.z ) ) + ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) * ( m.elements[ 2 ] * old( this.x ) + m.elements[ 6 ] * old( this.y ) + m.elements[ 10 ] * old( this.z ) ) ) || 1 ) ) )
	 */
	transformDirection( m ) {

		// input: THREE.Matrix4 affine matrix
		// vector interpreted as a direction

		const x = this.x, y = this.y, z = this.z;
		const e = m.elements;

		this.x = e[ 0 ] * x + e[ 4 ] * y + e[ 8 ] * z;
		this.y = e[ 1 ] * x + e[ 5 ] * y + e[ 9 ] * z;
		this.z = e[ 2 ] * x + e[ 6 ] * y + e[ 10 ] * z;

		return this.normalize();

	}

	/**
	 * Divides this instance by the given vector.
	 *
	 * @param {Vector3} v - The vector to divide.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) / old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) / old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) / old( v.z ) )
	 */
	divide( v ) {

		this.x /= v.x;
		this.y /= v.y;
		this.z /= v.z;

		return this;

	}

	/**
	 * Divides this vector by the given scalar.
	 *
	 * @param {float64} scalar - The scalar to divide.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / scalar ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / scalar ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / scalar ) )
	 */
	divideScalar( scalar ) {

		return this.multiplyScalar( 1 / scalar );

	}

	/**
	 * If this vector's x, y or z value is greater than the given vector's x, y or z
	 * value, replace that value with the corresponding min value.
	 *
	 * @param {Vector3} v - The vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.min( old( this.x ), old( v.x ) ) )
	 * @ensures Object.is( this.y, Math.min( old( this.y ), old( v.y ) ) )
	 * @ensures Object.is( this.z, Math.min( old( this.z ), old( v.z ) ) )
	 */
	min( v ) {

		this.x = Math.min( this.x, v.x );
		this.y = Math.min( this.y, v.y );
		this.z = Math.min( this.z, v.z );

		return this;

	}

	/**
	 * If this vector's x, y or z value is less than the given vector's x, y or z
	 * value, replace that value with the corresponding max value.
	 *
	 * @param {Vector3} v - The vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( old( this.x ), old( v.x ) ) )
	 * @ensures Object.is( this.y, Math.max( old( this.y ), old( v.y ) ) )
	 * @ensures Object.is( this.z, Math.max( old( this.z ), old( v.z ) ) )
	 */
	max( v ) {

		this.x = Math.max( this.x, v.x );
		this.y = Math.max( this.y, v.y );
		this.z = Math.max( this.z, v.z );

		return this;

	}

	/**
	 * If this vector's x, y or z value is greater than the max vector's x, y or z
	 * value, it is replaced by the corresponding value.
	 * If this vector's x, y or z value is less than the min vector's x, y or z value,
	 * it is replaced by the corresponding value.
	 *
	 * @param {Vector3} min - The minimum x, y and z values.
	 * @param {Vector3} max - The maximum x, y and z values in the desired range.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @requires min.x <= max.x && min.y <= max.y && min.z <= max.z
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( old( min.x ), Math.min( old( max.x ), old( this.x ) ) ) )
	 * @ensures Object.is( this.y, Math.max( old( min.y ), Math.min( old( max.y ), old( this.y ) ) ) )
	 * @ensures Object.is( this.z, Math.max( old( min.z ), Math.min( old( max.z ), old( this.z ) ) ) )
	 * @ensures old( min.x ) <= this.x && this.x <= old( max.x )
	 * @ensures implies( old( min.x ) <= old( this.x ) && old( this.x ) <= old( max.x ), this.x === old( this.x ) )
	 * @ensures old( min.y ) <= this.y && this.y <= old( max.y )
	 * @ensures implies( old( min.y ) <= old( this.y ) && old( this.y ) <= old( max.y ), this.y === old( this.y ) )
	 * @ensures old( min.z ) <= this.z && this.z <= old( max.z )
	 * @ensures implies( old( min.z ) <= old( this.z ) && old( this.z ) <= old( max.z ), this.z === old( this.z ) )
	 */
	clamp( min, max ) {

		// assumes min < max, componentwise

		this.x = clamp( this.x, min.x, max.x );
		this.y = clamp( this.y, min.y, max.y );
		this.z = clamp( this.z, min.z, max.z );

		return this;

	}

	/**
	 * If this vector's x, y or z values are greater than the max value, they are
	 * replaced by the max value.
	 * If this vector's x, y or z values are less than the min value, they are
	 * replaced by the min value.
	 *
	 * @param {float64} minVal - The minimum value the components will be clamped to.
	 * @param {float64} maxVal - The maximum value the components will be clamped to.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @requires minVal <= maxVal
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( minVal, Math.min( maxVal, old( this.x ) ) ) )
	 * @ensures Object.is( this.y, Math.max( minVal, Math.min( maxVal, old( this.y ) ) ) )
	 * @ensures Object.is( this.z, Math.max( minVal, Math.min( maxVal, old( this.z ) ) ) )
	 * @ensures minVal <= this.x && this.x <= maxVal
	 * @ensures implies( minVal <= old( this.x ) && old( this.x ) <= maxVal, this.x === old( this.x ) )
	 * @ensures minVal <= this.y && this.y <= maxVal
	 * @ensures implies( minVal <= old( this.y ) && old( this.y ) <= maxVal, this.y === old( this.y ) )
	 * @ensures minVal <= this.z && this.z <= maxVal
	 * @ensures implies( minVal <= old( this.z ) && old( this.z ) <= maxVal, this.z === old( this.z ) )
	 */
	clampScalar( minVal, maxVal ) {

		this.x = clamp( this.x, minVal, maxVal );
		this.y = clamp( this.y, minVal, maxVal );
		this.z = clamp( this.z, minVal, maxVal );

		return this;

	}

	/**
	 * If this vector's length is greater than the max value, it is replaced by
	 * the max value.
	 * If this vector's length is less than the min value, it is replaced by the
	 * min value.
	 *
	 * @param {float64} min - The minimum value the vector length will be clamped to.
	 * @param {float64} max - The maximum value the vector length will be clamped to.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @requires min <= max
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) ) ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) ) ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) ) ) )
	 */
	clampLength( min, max ) {

		const length = this.length();

		return this.divideScalar( length || 1 ).multiplyScalar( clamp( length, min, max ) );

	}

	/**
	 * The components of this vector are rounded down to the nearest integer value.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.floor( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.floor( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.floor( old( this.z ) ) )
	 */
	floor() {

		this.x = Math.floor( this.x );
		this.y = Math.floor( this.y );
		this.z = Math.floor( this.z );

		return this;

	}

	/**
	 * The components of this vector are rounded up to the nearest integer value.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.ceil( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.ceil( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.ceil( old( this.z ) ) )
	 */
	ceil() {

		this.x = Math.ceil( this.x );
		this.y = Math.ceil( this.y );
		this.z = Math.ceil( this.z );

		return this;

	}

	/**
	 * The components of this vector are rounded to the nearest integer value
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.round( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.round( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.round( old( this.z ) ) )
	 */
	round() {

		this.x = Math.round( this.x );
		this.y = Math.round( this.y );
		this.z = Math.round( this.z );

		return this;

	}

	/**
	 * The components of this vector are rounded towards zero (up if negative,
	 * down if positive) to an integer value.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.trunc( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.trunc( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.trunc( old( this.z ) ) )
	 */
	roundToZero() {

		this.x = Math.trunc( this.x );
		this.y = Math.trunc( this.y );
		this.z = Math.trunc( this.z );

		return this;

	}

	/**
	 * Inverts this vector - i.e. sets x = -x, y = -y and z = -z.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, - old( this.x ) )
	 * @ensures Object.is( this.y, - old( this.y ) )
	 * @ensures Object.is( this.z, - old( this.z ) )
	 */
	negate() {

		this.x = - this.x;
		this.y = - this.y;
		this.z = - this.z;

		return this;

	}

	/**
	 * Calculates the dot product of the given vector with this instance.
	 *
	 * @param {Vector3} v - The vector to compute the dot product with.
	 * @return {float64} The result of the dot product.
	 * @ensures Object.is( result, v.x * this.x + v.y * this.y + v.z * this.z )
	 */
	dot( v ) {

		return this.x * v.x + this.y * v.y + this.z * v.z;

	}

	/**
	 * Computes the square of the Euclidean length (straight-line length) from
	 * (0, 0, 0) to (x, y, z). If you are comparing the lengths of vectors, you should
	 * compare the length squared instead as it is slightly more efficient to calculate.
	 *
	 * @return {float64} The square length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, this.x * this.x + this.y * this.y + this.z * this.z )
	 */
	lengthSq() {

		return this.x * this.x + this.y * this.y + this.z * this.z;

	}

	/**
	 * Computes the  Euclidean length (straight-line length) from (0, 0, 0) to (x, y, z).
	 *
	 * @return {float64} The length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.sqrt( this.x * this.x + this.y * this.y + this.z * this.z ) )
	 */
	length() {

		return Math.sqrt( this.x * this.x + this.y * this.y + this.z * this.z );

	}

	/**
	 * Computes the Manhattan length of this vector.
	 *
	 * @return {float64} The length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.abs( this.x ) + Math.abs( this.y ) + Math.abs( this.z ) )
	 */
	manhattanLength() {

		return Math.abs( this.x ) + Math.abs( this.y ) + Math.abs( this.z );

	}

	/**
	 * Converts this vector to a unit vector - that is, sets it equal to a vector
	 * with the same direction as this one, but with a vector length of `1`.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) )
	 */
	normalize() {

		return this.divideScalar( this.length() || 1 );

	}

	/**
	 * Sets this vector to a vector with the same direction as this one, but
	 * with the specified length.
	 *
	 * @param {float64} length - The new length of this vector.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * length )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * length )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) ) || 1 ) ) * length )
	 */
	setLength( length ) {

		return this.normalize().multiplyScalar( length );

	}

	/**
	 * Linearly interpolates between the given vector and this instance, where
	 * alpha is the percent distance along the line - alpha = 0 will be this
	 * vector, and alpha = 1 will be the given one.
	 *
	 * @param {Vector3} v - The vector to interpolate towards.
	 * @param {float64} alpha - The interpolation factor, typically in the closed interval `[0, 1]`.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, alpha === 0 ? old( this.x ) : alpha === 1 ? old( v.x ) : old( this.x ) + ( old( v.x ) - old( this.x ) ) * alpha )
	 * @ensures Object.is( this.y, alpha === 0 ? old( this.y ) : alpha === 1 ? old( v.y ) : old( this.y ) + ( old( v.y ) - old( this.y ) ) * alpha )
	 * @ensures Object.is( this.z, alpha === 0 ? old( this.z ) : alpha === 1 ? old( v.z ) : old( this.z ) + ( old( v.z ) - old( this.z ) ) * alpha )
	 */
	lerp( v, alpha ) {

		this.x = alpha === 0 ? this.x : alpha === 1 ? v.x : this.x + ( v.x - this.x ) * alpha;
		this.y = alpha === 0 ? this.y : alpha === 1 ? v.y : this.y + ( v.y - this.y ) * alpha;
		this.z = alpha === 0 ? this.z : alpha === 1 ? v.z : this.z + ( v.z - this.z ) * alpha;

		return this;

	}

	/**
	 * Linearly interpolates between the given vectors, where alpha is the percent
	 * distance along the line - alpha = 0 will be first vector, and alpha = 1 will
	 * be the second one. The result is stored in this instance.
	 *
	 * @param {Vector3} v1 - The first vector.
	 * @param {Vector3} v2 - The second vector.
	 * @param {float64} alpha - The interpolation factor, typically in the closed interval `[0, 1]`.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, alpha === 0 ? old( v1.x ) : alpha === 1 ? old( v2.x ) : old( v1.x ) + ( old( v2.x ) - old( v1.x ) ) * alpha )
	 * @ensures Object.is( this.y, alpha === 0 ? old( v1.y ) : alpha === 1 ? old( v2.y ) : old( v1.y ) + ( old( v2.y ) - old( v1.y ) ) * alpha )
	 * @ensures Object.is( this.z, alpha === 0 ? old( v1.z ) : alpha === 1 ? old( v2.z ) : old( v1.z ) + ( old( v2.z ) - old( v1.z ) ) * alpha )
	 */
	lerpVectors( v1, v2, alpha ) {

		this.x = alpha === 0 ? v1.x : alpha === 1 ? v2.x : v1.x + ( v2.x - v1.x ) * alpha;
		this.y = alpha === 0 ? v1.y : alpha === 1 ? v2.y : v1.y + ( v2.y - v1.y ) * alpha;
		this.z = alpha === 0 ? v1.z : alpha === 1 ? v2.z : v1.z + ( v2.z - v1.z ) * alpha;

		return this;

	}

	/**
	 * Calculates the cross product of this vector and the given one (in that order)
	 * and stores the result in this instance.
	 *
	 * @param {Vector3} v - The vector to compute the cross product with.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.y ) * old( v.z ) - old( this.z ) * old( v.y ) )
	 * @ensures Object.is( this.y, old( this.z ) * old( v.x ) - old( this.x ) * old( v.z ) )
	 * @ensures Object.is( this.z, old( this.x ) * old( v.y ) - old( this.y ) * old( v.x ) )
	 */
	cross( v ) {

		return this.crossVectors( this, v );

	}

	/**
	 * Calculates the cross product of the given vectors and stores the result
	 * in this instance.
	 *
	 * @param {Vector3} a - The first vector.
	 * @param {Vector3} b - The second vector.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.y ) * old( b.z ) - old( a.z ) * old( b.y ) )
	 * @ensures Object.is( this.y, old( a.z ) * old( b.x ) - old( a.x ) * old( b.z ) )
	 * @ensures Object.is( this.z, old( a.x ) * old( b.y ) - old( a.y ) * old( b.x ) )
	 */
	crossVectors( a, b ) {

		const ax = a.x, ay = a.y, az = a.z;
		const bx = b.x, by = b.y, bz = b.z;

		this.x = ay * bz - az * by;
		this.y = az * bx - ax * bz;
		this.z = ax * by - ay * bx;

		return this;

	}

	/**
	 * Projects this vector onto the given one.
	 *
	 * @param {Vector3} v - The vector to project to.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( v.x ) && !Number.isNaN( v.y ) && !Number.isNaN( v.z )
	 * @snapshot squared = v.x * v.x + v.y * v.y + v.z * v.z
	 * @snapshot numerator = this.x * v.x + this.y * v.y + this.z * v.z
	 * @ensures result === this
	 * @ensures Object.is( this.x, squared === 0 ? 0 : old( v.x ) * ( numerator / squared ) )
	 * @ensures Object.is( this.y, squared === 0 ? 0 : old( v.y ) * ( numerator / squared ) )
	 * @ensures Object.is( this.z, squared === 0 ? 0 : old( v.z ) * ( numerator / squared ) )
	 */
	projectOnVector( v ) {

		const denominator = v.lengthSq();

		if ( denominator === 0 ) return this.set( 0, 0, 0 );

		const scalar = v.dot( this ) / denominator;

		return this.copy( v ).multiplyScalar( scalar );

	}

	/**
	 * Projects this vector onto a plane by subtracting this
	 * vector projected onto the plane's normal from this vector.
	 *
	 * @param {Vector3} planeNormal - The plane normal.
	 * @return {Vector3} A reference to this vector.
	 * @requires !Number.isNaN( planeNormal.x ) && !Number.isNaN( planeNormal.y ) && !Number.isNaN( planeNormal.z )
	 * @snapshot squared = planeNormal.x * planeNormal.x + planeNormal.y * planeNormal.y + planeNormal.z * planeNormal.z
	 * @snapshot numerator = planeNormal.x * this.x + planeNormal.y * this.y + planeNormal.z * this.z
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - ( squared === 0 ? 0 : old( planeNormal.x ) * ( numerator / squared ) ) )
	 * @ensures Object.is( this.y, old( this.y ) - ( squared === 0 ? 0 : old( planeNormal.y ) * ( numerator / squared ) ) )
	 * @ensures Object.is( this.z, old( this.z ) - ( squared === 0 ? 0 : old( planeNormal.z ) * ( numerator / squared ) ) )
	 */
	projectOnPlane( planeNormal ) {

		_vector.copy( this ).projectOnVector( planeNormal );

		return this.sub( _vector );

	}

	/**
	 * Reflects this vector off a plane orthogonal to the given normal vector.
	 *
	 * @param {Vector3} normal - The (normalized) normal vector.
	 * @return {Vector3} A reference to this vector.
	 * @snapshot factor = 2 * ( this.x * normal.x + this.y * normal.y + this.z * normal.z )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - old( normal.x ) * factor )
	 * @ensures Object.is( this.y, old( this.y ) - old( normal.y ) * factor )
	 * @ensures Object.is( this.z, old( this.z ) - old( normal.z ) * factor )
	 */
	reflect( normal ) {

		return this.sub( _vector.copy( normal ).multiplyScalar( 2 * this.dot( normal ) ) );

	}
	/**
	 * Returns the angle between the given vector and this instance in radians.
	 *
	 * @param {Vector3} v - The vector to compute the angle with.
	 * @return {float64} The angle in radians.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z )
	 * @requires !Number.isNaN( v.x ) && !Number.isNaN( v.y ) && !Number.isNaN( v.z )
	 * @requires ( this.x * this.x + this.y * this.y + this.z * this.z ) * ( v.x * v.x + v.y * v.y + v.z * v.z ) >= 0
	 * @requires Math.sqrt( ( this.x * this.x + this.y * this.y + this.z * this.z ) * ( v.x * v.x + v.y * v.y + v.z * v.z ) ) === 0 || !Number.isNaN( ( this.x * v.x + this.y * v.y + this.z * v.z ) / Math.sqrt( ( this.x * this.x + this.y * this.y + this.z * this.z ) * ( v.x * v.x + v.y * v.y + v.z * v.z ) ) )
	 * @snapshot denominator = Math.sqrt( ( this.x * this.x + this.y * this.y + this.z * this.z ) * ( v.x * v.x + v.y * v.y + v.z * v.z ) )
	 * @snapshot theta = ( this.x * v.x + this.y * v.y + this.z * v.z ) / denominator
	 * @ensures Object.is( result, denominator === 0 ? Math.PI / 2 : Math.acos( Math.max( - 1, Math.min( 1, theta ) ) ) )
	 */
	angleTo( v ) {

		const denominator = Math.sqrt( this.lengthSq() * v.lengthSq() );

		if ( denominator === 0 ) return Math.PI / 2;

		const theta = this.dot( v ) / denominator;

		// clamp, to handle numerical problems

		return Math.acos( clamp( theta, - 1, 1 ) );

	}

	/**
	 * Computes the distance from the given vector to this instance.
	 *
	 * @param {Vector3} v - The vector to compute the distance to.
	 * @return {float64} The distance.
	 * @requires Number.isFinite( this.x ) && Number.isFinite( this.y ) && Number.isFinite( this.z )
	 * @requires Number.isFinite( v.x ) && Number.isFinite( v.y ) && Number.isFinite( v.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.sqrt( ( this.x - v.x ) * ( this.x - v.x ) + ( this.y - v.y ) * ( this.y - v.y ) + ( this.z - v.z ) * ( this.z - v.z ) ) )
	 */
	distanceTo( v ) {

		return Math.sqrt( this.distanceToSquared( v ) );

	}

	/**
	 * Computes the squared distance from the given vector to this instance.
	 * If you are just comparing the distance with another distance, you should compare
	 * the distance squared instead as it is slightly more efficient to calculate.
	 *
	 * @param {Vector3} v - The vector to compute the squared distance to.
	 * @return {float64} The squared distance.
	 * @requires Number.isFinite( this.x ) && Number.isFinite( this.y ) && Number.isFinite( this.z )
	 * @requires Number.isFinite( v.x ) && Number.isFinite( v.y ) && Number.isFinite( v.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, ( this.x - v.x ) * ( this.x - v.x ) + ( this.y - v.y ) * ( this.y - v.y ) + ( this.z - v.z ) * ( this.z - v.z ) )
	 */
	distanceToSquared( v ) {

		const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z;

		return dx * dx + dy * dy + dz * dz;

	}

	/**
	 * Computes the Manhattan distance from the given vector to this instance.
	 *
	 * @param {Vector3} v - The vector to compute the Manhattan distance to.
	 * @return {float64} The Manhattan distance.
	 * @requires Number.isFinite( this.x ) && Number.isFinite( this.y ) && Number.isFinite( this.z )
	 * @requires Number.isFinite( v.x ) && Number.isFinite( v.y ) && Number.isFinite( v.z )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.abs( this.x - v.x ) + Math.abs( this.y - v.y ) + Math.abs( this.z - v.z ) )
	 */
	manhattanDistanceTo( v ) {

		return Math.abs( this.x - v.x ) + Math.abs( this.y - v.y ) + Math.abs( this.z - v.z );

	}

	/**
	 * Sets the vector components from the given spherical coordinates.
	 *
	 * @param {Spherical} s - The spherical coordinates.
	 * @return {Vector3} A reference to this vector.
	 * @requires Number.isFinite( s.theta )
	 * @requires Number.isFinite( s.phi )
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.sin( old( s.phi ) ) * old( s.radius ) * Math.sin( old( s.theta ) ) )
	 * @ensures Object.is( this.y, Math.cos( old( s.phi ) ) * old( s.radius ) )
	 * @ensures Object.is( this.z, Math.sin( old( s.phi ) ) * old( s.radius ) * Math.cos( old( s.theta ) ) )
	 */
	setFromSpherical( s ) {

		return this.setFromSphericalCoords( s.radius, s.phi, s.theta );

	}

	/**
	 * Sets the vector components from the given spherical coordinates.
	 *
	 * @param {float64} radius - The radius.
	 * @param {FiniteNumber} phi - The phi angle in radians.
	 * @param {FiniteNumber} theta - The theta angle in radians.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.sin( phi ) * radius * Math.sin( theta ) )
	 * @ensures Object.is( this.y, Math.cos( phi ) * radius )
	 * @ensures Object.is( this.z, Math.sin( phi ) * radius * Math.cos( theta ) )
	 */
	setFromSphericalCoords( radius, phi, theta ) {

		const sinPhiRadius = Math.sin( phi ) * radius;

		this.x = sinPhiRadius * Math.sin( theta );
		this.y = Math.cos( phi ) * radius;
		this.z = sinPhiRadius * Math.cos( theta );

		return this;

	}

	/**
	 * Sets the vector components from the given cylindrical coordinates.
	 *
	 * @param {Cylindrical} c - The cylindrical coordinates.
	 * @return {Vector3} A reference to this vector.
	 * @requires Number.isFinite( c.theta )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( c.radius ) * Math.sin( old( c.theta ) ) )
	 * @ensures Object.is( this.y, old( c.y ) )
	 * @ensures Object.is( this.z, old( c.radius ) * Math.cos( old( c.theta ) ) )
	 */
	setFromCylindrical( c ) {

		return this.setFromCylindricalCoords( c.radius, c.theta, c.y );

	}

	/**
	 * Sets the vector components from the given cylindrical coordinates.
	 *
	 * @param {float64} radius - The radius.
	 * @param {FiniteNumber} theta - The theta angle in radians.
	 * @param {float64} y - The y value.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, radius * Math.sin( theta ) )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.z, radius * Math.cos( theta ) )
	 */
	setFromCylindricalCoords( radius, theta, y ) {

		this.x = radius * Math.sin( theta );
		this.y = y;
		this.z = radius * Math.cos( theta );

		return this;

	}

	/**
	 * Sets the vector components to the position elements of the
	 * given transformation matrix.
	 *
	 * @param {Matrix4} m - The 4x4 matrix.
	 * @return {Vector3} A reference to this vector.
	 * @requires m.elements.length === 16
	 * @ensures result === this
	 * @ensures Object.is( this.x, m.elements[ 12 ] )
	 * @ensures Object.is( this.y, m.elements[ 13 ] )
	 * @ensures Object.is( this.z, m.elements[ 14 ] )
	 */
	setFromMatrixPosition( m ) {

		const e = m.elements;

		this.x = e[ 12 ];
		this.y = e[ 13 ];
		this.z = e[ 14 ];

		return this;

	}

	/**
	 * Sets the vector components to the scale elements of the
	 * given transformation matrix.
	 *
	 * @param {Matrix4} m - The 4x4 matrix.
	 * @return {Vector3} A reference to this vector.
	 */
	setFromMatrixScale( m ) {

		const sx = this.setFromMatrixColumn( m, 0 ).length();
		const sy = this.setFromMatrixColumn( m, 1 ).length();
		const sz = this.setFromMatrixColumn( m, 2 ).length();

		this.x = sx;
		this.y = sy;
		this.z = sz;

		return this;

	}

	/**
	 * Sets the vector components from the specified matrix column.
	 *
	 * @param {Matrix4} m - The 4x4 matrix.
	 * @param {NonNegativeInteger} index - The column index.
	 * @return {Vector3} A reference to this vector.
	 */
	setFromMatrixColumn( m, index ) {

		return this.fromArray( m.elements, index * 4 );

	}

	/**
	 * Sets the vector components from the specified matrix column.
	 *
	 * @param {Matrix3} m - The 3x3 matrix.
	 * @param {NonNegativeInteger} index - The column index.
	 * @return {Vector3} A reference to this vector.
	 */
	setFromMatrix3Column( m, index ) {

		return this.fromArray( m.elements, index * 3 );

	}

	/**
	 * Sets the vector components from the given Euler angles.
	 *
	 * @param {Euler} e - The Euler angles to set.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( e._x ) )
	 * @ensures Object.is( this.y, old( e._y ) )
	 * @ensures Object.is( this.z, old( e._z ) )
	 */
	setFromEuler( e ) {

		this.x = e._x;
		this.y = e._y;
		this.z = e._z;

		return this;

	}

	/**
	 * Sets the vector components from the RGB components of the
	 * given color.
	 *
	 * @param {Color} c - The color to set.
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( c.r ) )
	 * @ensures Object.is( this.y, old( c.g ) )
	 * @ensures Object.is( this.z, old( c.b ) )
	 */
	setFromColor( c ) {

		this.x = c.r;
		this.y = c.g;
		this.z = c.b;

		return this;

	}

	/**
	 * Returns `true` if this vector is equal with the given one.
	 *
	 * @param {Vector3} v - The vector to test for equality.
	 * @return {boolean} Whether this vector is equal with the given one.
	 * @ensures result === ( this.x === v.x && this.y === v.y && this.z === v.z )
	 */
	equals( v ) {

		return ( ( v.x === this.x ) && ( v.y === this.y ) && ( v.z === this.z ) );

	}

	/**
	 * Sets this vector's x value to be `array[ offset ]`, y value to be `array[ offset + 1 ]`
	 * and z value to be `array[ offset + 2 ]`.
	 *
	 * @param {Array<float64>} array - An array holding the vector component values.
	 * @param {NonNegativeInteger} [offset=0] - The offset into the array.
	 * @return {Vector3} A reference to this vector.
	 * @requires offset <= array.length - 3
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( array[ offset ] ) )
	 * @ensures Object.is( this.y, old( array[ offset + 1 ] ) )
	 * @ensures Object.is( this.z, old( array[ offset + 2 ] ) )
	 */
	fromArray( array, offset = 0 ) {

		this.x = array[ offset ];
		this.y = array[ offset + 1 ];
		this.z = array[ offset + 2 ];

		return this;

	}

	/**
	 * Writes the components of this vector to the given array. If no array is provided,
	 * the method returns a new instance.
	 *
	 * @param {Array<number>} [array=[]] - The target array holding the vector components.
	 * @param {NonNegativeInteger} [offset=0] - Index of the first element in the array.
	 * @return {Array<number>} The vector components.
	 * @requires offset === 0
	 * @requires array.length === 3
	 * @ensures result === array
	 * @ensures Object.is( array[ 0 ], old( this.x ) )
	 * @ensures Object.is( array[ 1 ], old( this.y ) )
	 * @ensures Object.is( array[ 2 ], old( this.z ) )
	 */
	toArray( array = [], offset = 0 ) {

		array[ offset ] = this.x;
		array[ offset + 1 ] = this.y;
		array[ offset + 2 ] = this.z;

		return array;

	}

	/**
	 * Sets the components of this vector from the given buffer attribute.
	 *
	 * @param {BufferAttribute} attribute - The buffer attribute holding vector data.
	 * @param {NonNegativeInteger} index - The index into the attribute.
	 * @return {Vector3} A reference to this vector.
	 */
	fromBufferAttribute( attribute, index ) {

		this.x = attribute.getX( index );
		this.y = attribute.getY( index );
		this.z = attribute.getZ( index );

		return this;

	}

	/**
	 * Sets each component of this vector to a pseudo-random value between `0` and
	 * `1`, excluding `1`.
	 *
	 * @return {Vector3} A reference to this vector.
	 * @ensures result === this
	 * @ensures 0 <= this.x && this.x < 1
	 * @ensures 0 <= this.y && this.y < 1
	 * @ensures 0 <= this.z && this.z < 1
	 */
	random() {

		this.x = Math.random();
		this.y = Math.random();
		this.z = Math.random();

		return this;

	}

	/**
	 * Sets this vector to a uniformly random point on a unit sphere.
	 *
	 * @return {Vector3} A reference to this vector.
	 */
	randomDirection() {

		// https://mathworld.wolfram.com/SpherePointPicking.html

		const theta = Math.random() * Math.PI * 2;
		const u = Math.random() * 2 - 1;
		const c = Math.sqrt( 1 - u * u );

		this.x = c * Math.cos( theta );
		this.y = u;
		this.z = c * Math.sin( theta );

		return this;

	}

	*[ Symbol.iterator ]() {

		yield this.x;
		yield this.y;
		yield this.z;

	}

}

/** @scratch */
const _vector = /*@__PURE__*/ new Vector3();
const _quaternion = /*@__PURE__*/ new Quaternion();

export { Vector3 };
