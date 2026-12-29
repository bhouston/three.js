import { clamp } from './MathUtils.js';

/**
 * Class representing a 4D vector. A 4D vector is an ordered quadruplet of numbers
 * (labeled x, y, z and w), which can be used to represent a number of things, such as:
 *
 * - A point in 4D space.
 * - A direction and length in 4D space. In three.js the length will
 * always be the Euclidean distance(straight-line distance) from `(0, 0, 0, 0)` to `(x, y, z, w)`
 * and the direction is also measured from `(0, 0, 0, 0)` towards `(x, y, z, w)`.
 * - Any arbitrary ordered quadruplet of numbers.
 *
 * There are other things a 4D vector can be used to represent, however these
 * are the most common uses in *three.js*.
 *
 * Iterating through a vector instance will yield its components `(x, y, z, w)` in
 * the corresponding order.
 * ```js
 * const a = new THREE.Vector4( 0, 1, 0, 0 );
 *
 * //no arguments; will be initialised to (0, 0, 0, 1)
 * const b = new THREE.Vector4( );
 *
 * const d = a.dot( b );
 * ```
 */
class Vector4 {

	static {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.prototype.isVector4 = true;

	}

	/**
	 * Constructs a new 4D vector.
	 *
	 * @param {float64} [x=0] - The x value of this vector.
	 * @param {float64} [y=0] - The y value of this vector.
	 * @param {float64} [z=0] - The z value of this vector.
	 * @param {float64} [w=1] - The w value of this vector.
	 */
	constructor( x = 0, y = 0, z = 0, w = 1 ) {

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

		/**
		 * The w value of this vector.
		 *
		 * @type {float64}
		 */
		this.w = w;

	}

	/**
	 * Alias for {@link Vector4#z}.
	 *
	 * @type {float64}
	 * @return {float64} The width component.
	 * @ensures Object.is( result, this.z )
	 */
	get width() {

		return this.z;

	}

	/**
	 * @param {float64} value - The new width.
	 * @ensures Object.is( this.z, value )
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.w, old( this.w ) )
	 */
	set width( value ) {

		this.z = value;

	}

	/**
	 * Alias for {@link Vector4#w}.
	 *
	 * @type {float64}
	 * @return {float64} The height component.
	 * @ensures Object.is( result, this.w )
	 */
	get height() {

		return this.w;

	}

	/**
	 * @param {float64} value - The new height.
	 * @ensures Object.is( this.w, value )
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 */
	set height( value ) {

		this.w = value;

	}

	/**
	 * Sets the vector components.
	 *
	 * @param {float64} x - The value of the x component.
	 * @param {float64} y - The value of the y component.
	 * @param {float64} z - The value of the z component.
	 * @param {float64} w - The value of the w component.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, x )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.z, z )
	 * @ensures Object.is( this.w, w )
	 */
	set( x, y, z, w ) {

		this.x = x;
		this.y = y;
		this.z = z;
		this.w = w;

		return this;

	}

	/**
	 * Sets the vector components to the same value.
	 *
	 * @param {float64} scalar - The value to set for all vector components.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, scalar )
	 * @ensures Object.is( this.y, scalar )
	 * @ensures Object.is( this.z, scalar )
	 * @ensures Object.is( this.w, scalar )
	 */
	setScalar( scalar ) {

		this.x = scalar;
		this.y = scalar;
		this.z = scalar;
		this.w = scalar;

		return this;

	}

	/**
	 * Sets the vector's x component to the given value
	 *
	 * @param {float64} x - The value to set.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, x )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 * @ensures Object.is( this.w, old( this.w ) )
	 */
	setX( x ) {

		this.x = x;

		return this;

	}

	/**
	 * Sets the vector's y component to the given value
	 *
	 * @param {float64} y - The value to set.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, y )
	 * @ensures Object.is( this.z, old( this.z ) )
	 * @ensures Object.is( this.w, old( this.w ) )
	 */
	setY( y ) {

		this.y = y;

		return this;

	}

	/**
	 * Sets the vector's z component to the given value
	 *
	 * @param {float64} z - The value to set.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, z )
	 * @ensures Object.is( this.w, old( this.w ) )
	 */
	setZ( z ) {

		this.z = z;

		return this;

	}

	/**
	 * Sets the vector's w component to the given value
	 *
	 * @param {float64} w - The value to set.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 * @ensures Object.is( this.w, w )
	 */
	setW( w ) {

		this.w = w;

		return this;

	}

	/**
	 * Allows to set a vector component with an index.
	 *
	 * @param {NonNegativeInteger} index - The component index. `0` equals to x, `1` equals to y,
	 * `2` equals to z, `3` equals to w.
	 * @param {float64} value - The value to set.
	 * @return {Vector4} A reference to this vector.
	 * @requires index === 0 || index === 1 || index === 2 || index === 3
	 * @ensures result === this
	 * @ensures Object.is( this.x, index === 0 ? value : old( this.x ) )
	 * @ensures Object.is( this.y, index === 1 ? value : old( this.y ) )
	 * @ensures Object.is( this.z, index === 2 ? value : old( this.z ) )
	 * @ensures Object.is( this.w, index === 3 ? value : old( this.w ) )
	 */
	setComponent( index, value ) {

		switch ( index ) {

			case 0: this.x = value; break;
			case 1: this.y = value; break;
			case 2: this.z = value; break;
			case 3: this.w = value; break;
			default: throw new Error( 'THREE.Vector4: index is out of range: ' + index );

		}

		return this;

	}

	/**
	 * Returns the value of the vector component which matches the given index.
	 *
	 * @param {NonNegativeInteger} index - The component index. `0` equals to x, `1` equals to y,
	 * `2` equals to z, `3` equals to w.
	 * @return {float64} A vector component value.
	 * @requires index === 0 || index === 1 || index === 2 || index === 3
	 * @ensures index !== 0 || Object.is( result, this.x )
	 * @ensures index !== 1 || Object.is( result, this.y )
	 * @ensures index !== 2 || Object.is( result, this.z )
	 * @ensures index !== 3 || Object.is( result, this.w )
	 */
	getComponent( index ) {

		switch ( index ) {

			case 0: return this.x;
			case 1: return this.y;
			case 2: return this.z;
			case 3: return this.w;
			default: throw new Error( 'THREE.Vector4: index is out of range: ' + index );

		}

	}

	/**
	 * Returns a new vector with copied values from this instance.
	 *
	 * @return {Vector4} A clone of this instance.
	 * @ensures result !== this
	 * @ensures Object.is( result.x, old( this.x ) )
	 * @ensures Object.is( result.y, old( this.y ) )
	 * @ensures Object.is( result.z, old( this.z ) )
	 * @ensures Object.is( result.w, old( this.w ) )
	 * @ensures Object.is( this.x, old( this.x ) )
	 * @ensures Object.is( this.y, old( this.y ) )
	 * @ensures Object.is( this.z, old( this.z ) )
	 * @ensures Object.is( this.w, old( this.w ) )
	 */
	clone() {

		return new this.constructor( this.x, this.y, this.z, this.w );

	}

	/**
	 * Copies the values of the given vector to this instance.
	 *
	 * @param {Vector3|Vector4} v - The vector to copy.
	 * @return {Vector4} A reference to this vector.
	 * @requires v.w !== undefined
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( v.x ) )
	 * @ensures Object.is( this.y, old( v.y ) )
	 * @ensures Object.is( this.z, old( v.z ) )
	 * @ensures Object.is( this.w, old( v.w ) )
	 */
	copy( v ) {

		this.x = v.x;
		this.y = v.y;
		this.z = v.z;
		this.w = ( v.w !== undefined ) ? v.w : 1;

		return this;

	}

	/**
	 * Adds the given vector to this instance.
	 *
	 * @param {Vector4} v - The vector to add.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) + old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) + old( v.z ) )
	 * @ensures Object.is( this.w, old( this.w ) + old( v.w ) )
	 */
	add( v ) {

		this.x += v.x;
		this.y += v.y;
		this.z += v.z;
		this.w += v.w;

		return this;

	}

	/**
	 * Adds the given scalar value to all components of this instance.
	 *
	 * @param {float64} s - The scalar to add.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + s )
	 * @ensures Object.is( this.y, old( this.y ) + s )
	 * @ensures Object.is( this.z, old( this.z ) + s )
	 * @ensures Object.is( this.w, old( this.w ) + s )
	 */
	addScalar( s ) {

		this.x += s;
		this.y += s;
		this.z += s;
		this.w += s;

		return this;

	}

	/**
	 * Adds the given vectors and stores the result in this instance.
	 *
	 * @param {Vector4} a - The first vector.
	 * @param {Vector4} b - The second vector.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.x ) + old( b.x ) )
	 * @ensures Object.is( this.y, old( a.y ) + old( b.y ) )
	 * @ensures Object.is( this.z, old( a.z ) + old( b.z ) )
	 * @ensures Object.is( this.w, old( a.w ) + old( b.w ) )
	 */
	addVectors( a, b ) {

		this.x = a.x + b.x;
		this.y = a.y + b.y;
		this.z = a.z + b.z;
		this.w = a.w + b.w;

		return this;

	}

	/**
	 * Adds the given vector scaled by the given factor to this instance.
	 *
	 * @param {Vector4} v - The vector.
	 * @param {float64} s - The factor that scales `v`.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) + old( v.x ) * s )
	 * @ensures Object.is( this.y, old( this.y ) + old( v.y ) * s )
	 * @ensures Object.is( this.z, old( this.z ) + old( v.z ) * s )
	 * @ensures Object.is( this.w, old( this.w ) + old( v.w ) * s )
	 */
	addScaledVector( v, s ) {

		this.x += v.x * s;
		this.y += v.y * s;
		this.z += v.z * s;
		this.w += v.w * s;

		return this;

	}

	/**
	 * Subtracts the given vector from this instance.
	 *
	 * @param {Vector4} v - The vector to subtract.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) - old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) - old( v.z ) )
	 * @ensures Object.is( this.w, old( this.w ) - old( v.w ) )
	 */
	sub( v ) {

		this.x -= v.x;
		this.y -= v.y;
		this.z -= v.z;
		this.w -= v.w;

		return this;

	}

	/**
	 * Subtracts the given scalar value from all components of this instance.
	 *
	 * @param {float64} s - The scalar to subtract.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) - s )
	 * @ensures Object.is( this.y, old( this.y ) - s )
	 * @ensures Object.is( this.z, old( this.z ) - s )
	 * @ensures Object.is( this.w, old( this.w ) - s )
	 */
	subScalar( s ) {

		this.x -= s;
		this.y -= s;
		this.z -= s;
		this.w -= s;

		return this;

	}

	/**
	 * Subtracts the given vectors and stores the result in this instance.
	 *
	 * @param {Vector4} a - The first vector.
	 * @param {Vector4} b - The second vector.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( a.x ) - old( b.x ) )
	 * @ensures Object.is( this.y, old( a.y ) - old( b.y ) )
	 * @ensures Object.is( this.z, old( a.z ) - old( b.z ) )
	 * @ensures Object.is( this.w, old( a.w ) - old( b.w ) )
	 */
	subVectors( a, b ) {

		this.x = a.x - b.x;
		this.y = a.y - b.y;
		this.z = a.z - b.z;
		this.w = a.w - b.w;

		return this;

	}

	/**
	 * Multiplies the given vector with this instance.
	 *
	 * @param {Vector4} v - The vector to multiply.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) * old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) * old( v.z ) )
	 * @ensures Object.is( this.w, old( this.w ) * old( v.w ) )
	 */
	multiply( v ) {

		this.x *= v.x;
		this.y *= v.y;
		this.z *= v.z;
		this.w *= v.w;

		return this;

	}

	/**
	 * Multiplies the given scalar value with all components of this instance.
	 *
	 * @param {float64} scalar - The scalar to multiply.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * scalar )
	 * @ensures Object.is( this.y, old( this.y ) * scalar )
	 * @ensures Object.is( this.z, old( this.z ) * scalar )
	 * @ensures Object.is( this.w, old( this.w ) * scalar )
	 */
	multiplyScalar( scalar ) {

		this.x *= scalar;
		this.y *= scalar;
		this.z *= scalar;
		this.w *= scalar;

		return this;

	}

	/**
	 * Multiplies this vector with the given 4x4 matrix.
	 *
	 * @param {Matrix4} m - The 4x4 matrix.
	 * @return {Vector4} A reference to this vector.
	 * @requires m.elements.length === 16
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * m.elements[ 0 ] + old( this.y ) * m.elements[ 4 ] + old( this.z ) * m.elements[ 8 ] + old( this.w ) * m.elements[ 12 ] )
	 * @ensures Object.is( this.y, old( this.x ) * m.elements[ 1 ] + old( this.y ) * m.elements[ 5 ] + old( this.z ) * m.elements[ 9 ] + old( this.w ) * m.elements[ 13 ] )
	 * @ensures Object.is( this.z, old( this.x ) * m.elements[ 2 ] + old( this.y ) * m.elements[ 6 ] + old( this.z ) * m.elements[ 10 ] + old( this.w ) * m.elements[ 14 ] )
	 * @ensures Object.is( this.w, old( this.x ) * m.elements[ 3 ] + old( this.y ) * m.elements[ 7 ] + old( this.z ) * m.elements[ 11 ] + old( this.w ) * m.elements[ 15 ] )
	 */
	applyMatrix4( m ) {

		const x = this.x, y = this.y, z = this.z, w = this.w;
		const e = m.elements;

		this.x = e[ 0 ] * x + e[ 4 ] * y + e[ 8 ] * z + e[ 12 ] * w;
		this.y = e[ 1 ] * x + e[ 5 ] * y + e[ 9 ] * z + e[ 13 ] * w;
		this.z = e[ 2 ] * x + e[ 6 ] * y + e[ 10 ] * z + e[ 14 ] * w;
		this.w = e[ 3 ] * x + e[ 7 ] * y + e[ 11 ] * z + e[ 15 ] * w;

		return this;

	}

	/**
	 * Divides this instance by the given vector.
	 *
	 * @param {Vector4} v - The vector to divide.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) / old( v.x ) )
	 * @ensures Object.is( this.y, old( this.y ) / old( v.y ) )
	 * @ensures Object.is( this.z, old( this.z ) / old( v.z ) )
	 * @ensures Object.is( this.w, old( this.w ) / old( v.w ) )
	 */
	divide( v ) {

		this.x /= v.x;
		this.y /= v.y;
		this.z /= v.z;
		this.w /= v.w;

		return this;

	}

	/**
	 * Divides this vector by the given scalar.
	 *
	 * @param {float64} scalar - The scalar to divide.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / scalar ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / scalar ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / scalar ) )
	 * @ensures Object.is( this.w, old( this.w ) * ( 1 / scalar ) )
	 */
	divideScalar( scalar ) {

		return this.multiplyScalar( 1 / scalar );

	}

	/**
	 * Sets the x, y and z components of this
	 * vector to the quaternion's axis and w to the angle.
	 *
	 * @param {Quaternion} q - The Quaternion to set.
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( q.w )
	 * @ensures result === this
	 * @ensures Object.is( this.w, 2 * Math.acos( Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) )
	 * @ensures Object.is( this.x, Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) < 0.0001 ? 1 : old( q.x ) / Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) )
	 * @ensures Object.is( this.y, Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) < 0.0001 ? 0 : old( q.y ) / Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) )
	 * @ensures Object.is( this.z, Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) < 0.0001 ? 0 : old( q.z ) / Math.sqrt( 1 - Math.max( - 1, Math.min( 1, old( q.w ) ) ) * Math.max( - 1, Math.min( 1, old( q.w ) ) ) ) )
	 */
	setAxisAngleFromQuaternion( q ) {

		// q is assumed to be normalized

		const qw = clamp( q.w, - 1, 1 );

		this.w = 2 * Math.acos( qw );

		const s = Math.sqrt( 1 - qw * qw );

		if ( s < 0.0001 ) {

			this.x = 1;
			this.y = 0;
			this.z = 0;

		} else {

			this.x = q.x / s;
			this.y = q.y / s;
			this.z = q.z / s;

		}

		return this;

	}

	/**
	 * Sets the x, y and z components of this
	 * vector to the axis of rotation and w to the angle.
	 *
	 * @param {Matrix4} m - A 4x4 matrix of which the upper left 3x3 matrix is a pure rotation matrix.
	 * @return {Vector4} A reference to this vector.
	 */
	setAxisAngleFromRotationMatrix( m ) {

		// assumes the upper 3x3 of m is a pure rotation matrix (i.e, unscaled)

		let angle, x, y, z; // variables for result
		const epsilon = 0.01,		// margin to allow for rounding errors
			epsilon2 = 0.1,		// margin to distinguish between 0 and 180 degrees

			te = m.elements,

			m11 = te[ 0 ], m12 = te[ 4 ], m13 = te[ 8 ],
			m21 = te[ 1 ], m22 = te[ 5 ], m23 = te[ 9 ],
			m31 = te[ 2 ], m32 = te[ 6 ], m33 = te[ 10 ];

		if ( ( Math.abs( m12 - m21 ) < epsilon ) &&
		     ( Math.abs( m13 - m31 ) < epsilon ) &&
		     ( Math.abs( m23 - m32 ) < epsilon ) ) {

			// singularity found
			// first check for identity matrix which must have +1 for all terms
			// in leading diagonal and zero in other terms

			if ( ( Math.abs( m12 + m21 ) < epsilon2 ) &&
			     ( Math.abs( m13 + m31 ) < epsilon2 ) &&
			     ( Math.abs( m23 + m32 ) < epsilon2 ) &&
			     ( Math.abs( m11 + m22 + m33 - 3 ) < epsilon2 ) ) {

				// this singularity is identity matrix so angle = 0

				this.set( 1, 0, 0, 0 );

				return this; // zero angle, arbitrary axis

			}

			// otherwise this singularity is angle = 180

			angle = Math.PI;

			const xx = ( m11 + 1 ) / 2;
			const yy = ( m22 + 1 ) / 2;
			const zz = ( m33 + 1 ) / 2;
			const xy = ( m12 + m21 ) / 4;
			const xz = ( m13 + m31 ) / 4;
			const yz = ( m23 + m32 ) / 4;

			if ( ( xx > yy ) && ( xx > zz ) ) {

				// m11 is the largest diagonal term

				if ( xx < epsilon ) {

					x = 0;
					y = 0.707106781;
					z = 0.707106781;

				} else {

					x = Math.sqrt( xx );
					y = xy / x;
					z = xz / x;

				}

			} else if ( yy > zz ) {

				// m22 is the largest diagonal term

				if ( yy < epsilon ) {

					x = 0.707106781;
					y = 0;
					z = 0.707106781;

				} else {

					y = Math.sqrt( yy );
					x = xy / y;
					z = yz / y;

				}

			} else {

				// m33 is the largest diagonal term so base result on this

				if ( zz < epsilon ) {

					x = 0.707106781;
					y = 0.707106781;
					z = 0;

				} else {

					z = Math.sqrt( zz );
					x = xz / z;
					y = yz / z;

				}

			}

			this.set( x, y, z, angle );

			return this; // return 180 deg rotation

		}

		// as we have reached here there are no singularities so we can handle normally

		let s = Math.sqrt( ( m32 - m23 ) * ( m32 - m23 ) +
			( m13 - m31 ) * ( m13 - m31 ) +
			( m21 - m12 ) * ( m21 - m12 ) ); // used to normalize

		if ( Math.abs( s ) < 0.001 ) s = 1;

		// prevent divide by zero, should not happen if matrix is orthogonal and should be
		// caught by singularity test above, but I've left it in just in case

		this.x = ( m32 - m23 ) / s;
		this.y = ( m13 - m31 ) / s;
		this.z = ( m21 - m12 ) / s;
		this.w = Math.acos( ( m11 + m22 + m33 - 1 ) / 2 );

		return this;

	}

	/**
	 * Sets the vector components to the position elements of the
	 * given transformation matrix.
	 *
	 * @param {Matrix4} m - The 4x4 matrix.
	 * @return {Vector4} A reference to this vector.
	 * @requires m.elements.length === 16
	 * @ensures result === this
	 * @ensures Object.is( this.x, m.elements[ 12 ] )
	 * @ensures Object.is( this.y, m.elements[ 13 ] )
	 * @ensures Object.is( this.z, m.elements[ 14 ] )
	 * @ensures Object.is( this.w, m.elements[ 15 ] )
	 */
	setFromMatrixPosition( m ) {

		const e = m.elements;

		this.x = e[ 12 ];
		this.y = e[ 13 ];
		this.z = e[ 14 ];
		this.w = e[ 15 ];

		return this;

	}

	/**
	 * If this vector's x, y, z or w value is greater than the given vector's x, y, z or w
	 * value, replace that value with the corresponding min value.
	 *
	 * @param {Vector4} v - The vector.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.min( old( this.x ), old( v.x ) ) )
	 * @ensures Object.is( this.y, Math.min( old( this.y ), old( v.y ) ) )
	 * @ensures Object.is( this.z, Math.min( old( this.z ), old( v.z ) ) )
	 * @ensures Object.is( this.w, Math.min( old( this.w ), old( v.w ) ) )
	 */
	min( v ) {

		this.x = Math.min( this.x, v.x );
		this.y = Math.min( this.y, v.y );
		this.z = Math.min( this.z, v.z );
		this.w = Math.min( this.w, v.w );

		return this;

	}

	/**
	 * If this vector's x, y, z or w value is less than the given vector's x, y, z or w
	 * value, replace that value with the corresponding max value.
	 *
	 * @param {Vector4} v - The vector.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( old( this.x ), old( v.x ) ) )
	 * @ensures Object.is( this.y, Math.max( old( this.y ), old( v.y ) ) )
	 * @ensures Object.is( this.z, Math.max( old( this.z ), old( v.z ) ) )
	 * @ensures Object.is( this.w, Math.max( old( this.w ), old( v.w ) ) )
	 */
	max( v ) {

		this.x = Math.max( this.x, v.x );
		this.y = Math.max( this.y, v.y );
		this.z = Math.max( this.z, v.z );
		this.w = Math.max( this.w, v.w );

		return this;

	}

	/**
	 * If this vector's x, y, z or w value is greater than the max vector's x, y, z or w
	 * value, it is replaced by the corresponding value.
	 * If this vector's x, y, z or w value is less than the min vector's x, y, z or w value,
	 * it is replaced by the corresponding value.
	 *
	 * @param {Vector4} min - The minimum x, y and z values.
	 * @param {Vector4} max - The maximum x, y and z values in the desired range.
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @requires min.x <= max.x && min.y <= max.y && min.z <= max.z && min.w <= max.w
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( old( min.x ), Math.min( old( max.x ), old( this.x ) ) ) )
	 * @ensures Object.is( this.y, Math.max( old( min.y ), Math.min( old( max.y ), old( this.y ) ) ) )
	 * @ensures Object.is( this.z, Math.max( old( min.z ), Math.min( old( max.z ), old( this.z ) ) ) )
	 * @ensures Object.is( this.w, Math.max( old( min.w ), Math.min( old( max.w ), old( this.w ) ) ) )
	 * @ensures old( min.x ) <= this.x && this.x <= old( max.x )
	 * @ensures implies( old( min.x ) <= old( this.x ) && old( this.x ) <= old( max.x ), this.x === old( this.x ) )
	 * @ensures old( min.y ) <= this.y && this.y <= old( max.y )
	 * @ensures implies( old( min.y ) <= old( this.y ) && old( this.y ) <= old( max.y ), this.y === old( this.y ) )
	 * @ensures old( min.z ) <= this.z && this.z <= old( max.z )
	 * @ensures implies( old( min.z ) <= old( this.z ) && old( this.z ) <= old( max.z ), this.z === old( this.z ) )
	 * @ensures old( min.w ) <= this.w && this.w <= old( max.w )
	 * @ensures implies( old( min.w ) <= old( this.w ) && old( this.w ) <= old( max.w ), this.w === old( this.w ) )
	 */
	clamp( min, max ) {

		// assumes min < max, componentwise

		this.x = clamp( this.x, min.x, max.x );
		this.y = clamp( this.y, min.y, max.y );
		this.z = clamp( this.z, min.z, max.z );
		this.w = clamp( this.w, min.w, max.w );

		return this;

	}

	/**
	 * If this vector's x, y, z or w values are greater than the max value, they are
	 * replaced by the max value.
	 * If this vector's x, y, z or w values are less than the min value, they are
	 * replaced by the min value.
	 *
	 * @param {float64} minVal - The minimum value the components will be clamped to.
	 * @param {float64} maxVal - The maximum value the components will be clamped to.
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @requires minVal <= maxVal
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.max( minVal, Math.min( maxVal, old( this.x ) ) ) )
	 * @ensures Object.is( this.y, Math.max( minVal, Math.min( maxVal, old( this.y ) ) ) )
	 * @ensures Object.is( this.z, Math.max( minVal, Math.min( maxVal, old( this.z ) ) ) )
	 * @ensures Object.is( this.w, Math.max( minVal, Math.min( maxVal, old( this.w ) ) ) )
	 * @ensures minVal <= this.x && this.x <= maxVal
	 * @ensures implies( minVal <= old( this.x ) && old( this.x ) <= maxVal, this.x === old( this.x ) )
	 * @ensures minVal <= this.y && this.y <= maxVal
	 * @ensures implies( minVal <= old( this.y ) && old( this.y ) <= maxVal, this.y === old( this.y ) )
	 * @ensures minVal <= this.z && this.z <= maxVal
	 * @ensures implies( minVal <= old( this.z ) && old( this.z ) <= maxVal, this.z === old( this.z ) )
	 * @ensures minVal <= this.w && this.w <= maxVal
	 * @ensures implies( minVal <= old( this.w ) && old( this.w ) <= maxVal, this.w === old( this.w ) )
	 */
	clampScalar( minVal, maxVal ) {

		this.x = clamp( this.x, minVal, maxVal );
		this.y = clamp( this.y, minVal, maxVal );
		this.z = clamp( this.z, minVal, maxVal );
		this.w = clamp( this.w, minVal, maxVal );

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
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @requires min <= max
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) ) ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) ) ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) ) ) )
	 * @ensures Object.is( this.w, old( this.w ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * Math.max( min, Math.min( max, Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) ) ) )
	 */
	clampLength( min, max ) {

		const length = this.length();

		return this.divideScalar( length || 1 ).multiplyScalar( clamp( length, min, max ) );

	}

	/**
	 * The components of this vector are rounded down to the nearest integer value.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.floor( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.floor( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.floor( old( this.z ) ) )
	 * @ensures Object.is( this.w, Math.floor( old( this.w ) ) )
	 */
	floor() {

		this.x = Math.floor( this.x );
		this.y = Math.floor( this.y );
		this.z = Math.floor( this.z );
		this.w = Math.floor( this.w );

		return this;

	}

	/**
	 * The components of this vector are rounded up to the nearest integer value.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.ceil( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.ceil( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.ceil( old( this.z ) ) )
	 * @ensures Object.is( this.w, Math.ceil( old( this.w ) ) )
	 */
	ceil() {

		this.x = Math.ceil( this.x );
		this.y = Math.ceil( this.y );
		this.z = Math.ceil( this.z );
		this.w = Math.ceil( this.w );

		return this;

	}

	/**
	 * The components of this vector are rounded to the nearest integer value
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.round( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.round( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.round( old( this.z ) ) )
	 * @ensures Object.is( this.w, Math.round( old( this.w ) ) )
	 */
	round() {

		this.x = Math.round( this.x );
		this.y = Math.round( this.y );
		this.z = Math.round( this.z );
		this.w = Math.round( this.w );

		return this;

	}

	/**
	 * The components of this vector are rounded towards zero (up if negative,
	 * down if positive) to an integer value.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, Math.trunc( old( this.x ) ) )
	 * @ensures Object.is( this.y, Math.trunc( old( this.y ) ) )
	 * @ensures Object.is( this.z, Math.trunc( old( this.z ) ) )
	 * @ensures Object.is( this.w, Math.trunc( old( this.w ) ) )
	 */
	roundToZero() {

		this.x = Math.trunc( this.x );
		this.y = Math.trunc( this.y );
		this.z = Math.trunc( this.z );
		this.w = Math.trunc( this.w );

		return this;

	}

	/**
	 * Inverts this vector - i.e. sets x = -x, y = -y, z = -z, w = -w.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, - old( this.x ) )
	 * @ensures Object.is( this.y, - old( this.y ) )
	 * @ensures Object.is( this.z, - old( this.z ) )
	 * @ensures Object.is( this.w, - old( this.w ) )
	 */
	negate() {

		this.x = - this.x;
		this.y = - this.y;
		this.z = - this.z;
		this.w = - this.w;

		return this;

	}

	/**
	 * Calculates the dot product of the given vector with this instance.
	 *
	 * @param {Vector4} v - The vector to compute the dot product with.
	 * @return {float64} The result of the dot product.
	 * @ensures Object.is( result, v.x * this.x + v.y * this.y + v.z * this.z + v.w * this.w )
	 */
	dot( v ) {

		return this.x * v.x + this.y * v.y + this.z * v.z + this.w * v.w;

	}

	/**
	 * Computes the square of the Euclidean length (straight-line length) from
	 * (0, 0, 0, 0) to (x, y, z, w). If you are comparing the lengths of vectors, you should
	 * compare the length squared instead as it is slightly more efficient to calculate.
	 *
	 * @return {float64} The square length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @ensures result >= 0
	 * @ensures Object.is( result, this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w )
	 */
	lengthSq() {

		return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;

	}

	/**
	 * Computes the  Euclidean length (straight-line length) from (0, 0, 0, 0) to (x, y, z, w).
	 *
	 * @return {float64} The length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.sqrt( this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w ) )
	 */
	length() {

		return Math.sqrt( this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w );

	}

	/**
	 * Computes the Manhattan length of this vector.
	 *
	 * @return {float64} The length of this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.abs( this.x ) + Math.abs( this.y ) + Math.abs( this.z ) + Math.abs( this.w ) )
	 */
	manhattanLength() {

		return Math.abs( this.x ) + Math.abs( this.y ) + Math.abs( this.z ) + Math.abs( this.w );

	}

	/**
	 * Converts this vector to a unit vector - that is, sets it equal to a vector
	 * with the same direction as this one, but with a vector length of `1`.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) )
	 * @ensures Object.is( this.w, old( this.w ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) )
	 */
	normalize() {

		return this.divideScalar( this.length() || 1 );

	}

	/**
	 * Sets this vector to a vector with the same direction as this one, but
	 * with the specified length.
	 *
	 * @param {float64} length - The new length of this vector.
	 * @return {Vector4} A reference to this vector.
	 * @requires !Number.isNaN( this.x ) && !Number.isNaN( this.y ) && !Number.isNaN( this.z ) && !Number.isNaN( this.w )
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( this.x ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * length )
	 * @ensures Object.is( this.y, old( this.y ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * length )
	 * @ensures Object.is( this.z, old( this.z ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * length )
	 * @ensures Object.is( this.w, old( this.w ) * ( 1 / ( Math.sqrt( old( this.x ) * old( this.x ) + old( this.y ) * old( this.y ) + old( this.z ) * old( this.z ) + old( this.w ) * old( this.w ) ) || 1 ) ) * length )
	 */
	setLength( length ) {

		return this.normalize().multiplyScalar( length );

	}

	/**
	 * Linearly interpolates between the given vector and this instance, where
	 * alpha is the percent distance along the line - alpha = 0 will be this
	 * vector, and alpha = 1 will be the given one.
	 *
	 * @param {Vector4} v - The vector to interpolate towards.
	 * @param {float64} alpha - The interpolation factor, typically in the closed interval `[0, 1]`.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, alpha === 0 ? old( this.x ) : alpha === 1 ? old( v.x ) : old( this.x ) + ( old( v.x ) - old( this.x ) ) * alpha )
	 * @ensures Object.is( this.y, alpha === 0 ? old( this.y ) : alpha === 1 ? old( v.y ) : old( this.y ) + ( old( v.y ) - old( this.y ) ) * alpha )
	 * @ensures Object.is( this.z, alpha === 0 ? old( this.z ) : alpha === 1 ? old( v.z ) : old( this.z ) + ( old( v.z ) - old( this.z ) ) * alpha )
	 * @ensures Object.is( this.w, alpha === 0 ? old( this.w ) : alpha === 1 ? old( v.w ) : old( this.w ) + ( old( v.w ) - old( this.w ) ) * alpha )
	 */
	lerp( v, alpha ) {

		this.x = alpha === 0 ? this.x : alpha === 1 ? v.x : this.x + ( v.x - this.x ) * alpha;
		this.y = alpha === 0 ? this.y : alpha === 1 ? v.y : this.y + ( v.y - this.y ) * alpha;
		this.z = alpha === 0 ? this.z : alpha === 1 ? v.z : this.z + ( v.z - this.z ) * alpha;
		this.w = alpha === 0 ? this.w : alpha === 1 ? v.w : this.w + ( v.w - this.w ) * alpha;

		return this;

	}

	/**
	 * Linearly interpolates between the given vectors, where alpha is the percent
	 * distance along the line - alpha = 0 will be first vector, and alpha = 1 will
	 * be the second one. The result is stored in this instance.
	 *
	 * @param {Vector4} v1 - The first vector.
	 * @param {Vector4} v2 - The second vector.
	 * @param {float64} alpha - The interpolation factor, typically in the closed interval `[0, 1]`.
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures Object.is( this.x, alpha === 0 ? old( v1.x ) : alpha === 1 ? old( v2.x ) : old( v1.x ) + ( old( v2.x ) - old( v1.x ) ) * alpha )
	 * @ensures Object.is( this.y, alpha === 0 ? old( v1.y ) : alpha === 1 ? old( v2.y ) : old( v1.y ) + ( old( v2.y ) - old( v1.y ) ) * alpha )
	 * @ensures Object.is( this.z, alpha === 0 ? old( v1.z ) : alpha === 1 ? old( v2.z ) : old( v1.z ) + ( old( v2.z ) - old( v1.z ) ) * alpha )
	 * @ensures Object.is( this.w, alpha === 0 ? old( v1.w ) : alpha === 1 ? old( v2.w ) : old( v1.w ) + ( old( v2.w ) - old( v1.w ) ) * alpha )
	 */
	lerpVectors( v1, v2, alpha ) {

		this.x = alpha === 0 ? v1.x : alpha === 1 ? v2.x : v1.x + ( v2.x - v1.x ) * alpha;
		this.y = alpha === 0 ? v1.y : alpha === 1 ? v2.y : v1.y + ( v2.y - v1.y ) * alpha;
		this.z = alpha === 0 ? v1.z : alpha === 1 ? v2.z : v1.z + ( v2.z - v1.z ) * alpha;
		this.w = alpha === 0 ? v1.w : alpha === 1 ? v2.w : v1.w + ( v2.w - v1.w ) * alpha;

		return this;

	}

	/**
	 * Returns `true` if this vector is equal with the given one.
	 *
	 * @param {Vector4} v - The vector to test for equality.
	 * @return {boolean} Whether this vector is equal with the given one.
	 * @ensures result === ( this.x === v.x && this.y === v.y && this.z === v.z && this.w === v.w )
	 */
	equals( v ) {

		return ( ( v.x === this.x ) && ( v.y === this.y ) && ( v.z === this.z ) && ( v.w === this.w ) );

	}

	/**
	 * Sets this vector's x value to be `array[ offset ]`, y value to be `array[ offset + 1 ]`,
	 * z value to be `array[ offset + 2 ]`, w value to be `array[ offset + 3 ]`.
	 *
	 * @param {Array<float64>} array - An array holding the vector component values.
	 * @param {NonNegativeInteger} [offset=0] - The offset into the array.
	 * @return {Vector4} A reference to this vector.
	 * @requires offset <= array.length - 4
	 * @ensures result === this
	 * @ensures Object.is( this.x, old( array[ offset ] ) )
	 * @ensures Object.is( this.y, old( array[ offset + 1 ] ) )
	 * @ensures Object.is( this.z, old( array[ offset + 2 ] ) )
	 * @ensures Object.is( this.w, old( array[ offset + 3 ] ) )
	 */
	fromArray( array, offset = 0 ) {

		this.x = array[ offset ];
		this.y = array[ offset + 1 ];
		this.z = array[ offset + 2 ];
		this.w = array[ offset + 3 ];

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
	 * @requires array.length === 4
	 * @ensures result === array
	 * @ensures Object.is( array[ 0 ], old( this.x ) )
	 * @ensures Object.is( array[ 1 ], old( this.y ) )
	 * @ensures Object.is( array[ 2 ], old( this.z ) )
	 * @ensures Object.is( array[ 3 ], old( this.w ) )
	 */
	toArray( array = [], offset = 0 ) {

		array[ offset ] = this.x;
		array[ offset + 1 ] = this.y;
		array[ offset + 2 ] = this.z;
		array[ offset + 3 ] = this.w;

		return array;

	}

	/**
	 * Sets the components of this vector from the given buffer attribute.
	 *
	 * @param {BufferAttribute} attribute - The buffer attribute holding vector data.
	 * @param {NonNegativeInteger} index - The index into the attribute.
	 * @return {Vector4} A reference to this vector.
	 */
	fromBufferAttribute( attribute, index ) {

		this.x = attribute.getX( index );
		this.y = attribute.getY( index );
		this.z = attribute.getZ( index );
		this.w = attribute.getW( index );

		return this;

	}

	/**
	 * Sets each component of this vector to a pseudo-random value between `0` and
	 * `1`, excluding `1`.
	 *
	 * @return {Vector4} A reference to this vector.
	 * @ensures result === this
	 * @ensures 0 <= this.x && this.x < 1
	 * @ensures 0 <= this.y && this.y < 1
	 * @ensures 0 <= this.z && this.z < 1
	 * @ensures 0 <= this.w && this.w < 1
	 */
	random() {

		this.x = Math.random();
		this.y = Math.random();
		this.z = Math.random();
		this.w = Math.random();

		return this;

	}

	*[ Symbol.iterator ]() {

		yield this.x;
		yield this.y;
		yield this.z;
		yield this.w;

	}

}

export { Vector4 };
