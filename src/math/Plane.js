import { Matrix3 } from './Matrix3.js';
import { Vector3 } from './Vector3.js';

/** @scratch */
const _vector1 = /*@__PURE__*/ new Vector3();
/** @scratch */
const _vector2 = /*@__PURE__*/ new Vector3();
const _normalMatrix = /*@__PURE__*/ new Matrix3();

/**
 * A two dimensional surface that extends infinitely in 3D space, represented
 * in [Hessian normal form](https://mathworld.wolfram.com/HessianNormalForm.html)
 * by a unit length normal vector and a constant.
 */
class Plane {

	/**
	 * Constructs a new plane.
	 *
	 * @param {Vector3} [normal=(1,0,0)] - A unit length vector defining the normal of the plane.
	 * @param {float64} [constant=0] - The signed distance from the plane to the origin.
	 */
	constructor( normal = new Vector3( 1, 0, 0 ), constant = 0 ) {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isPlane = true;

		/**
		 * A unit length vector defining the normal of the plane.
		 *
		 * @type {Vector3}
		 */
		this.normal = normal;

		/**
		 * The signed distance from the plane to the origin. The plane is the set of
		 * points `p` for which `normal.dot( p ) + constant = 0`, so the point on the
		 * plane closest to the origin is `normal * - constant`.
		 *
		 * @type {float64}
		 * @default 0
		 */
		this.constant = constant;

	}

	/**
	 * Sets the plane components by copying the given values.
	 *
	 * @param {Vector3} normal - The normal.
	 * @param {float64} constant - The constant.
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, old( normal.x ) )
	 * @ensures Object.is( this.normal.y, old( normal.y ) )
	 * @ensures Object.is( this.normal.z, old( normal.z ) )
	 * @ensures Object.is( this.constant, constant )
	 */
	set( normal, constant ) {

		this.normal.copy( normal );
		this.constant = constant;

		return this;

	}

	/**
	 * Sets the plane components by defining `x`, `y`, `z` as the
	 * plane normal and `w` as the constant.
	 *
	 * @param {float64} x - The value for the normal's x component.
	 * @param {float64} y - The value for the normal's y component.
	 * @param {float64} z - The value for the normal's z component.
	 * @param {float64} w - The constant value.
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, x )
	 * @ensures Object.is( this.normal.y, y )
	 * @ensures Object.is( this.normal.z, z )
	 * @ensures Object.is( this.constant, w )
	 */
	setComponents( x, y, z, w ) {

		this.normal.set( x, y, z );
		this.constant = w;

		return this;

	}

	/**
	 * Sets the plane from the given normal and coplanar point (that is a point
	 * that lies onto the plane).
	 *
	 * @param {Vector3} normal - The normal.
	 * @param {Vector3} point - A coplanar point.
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, old( normal.x ) )
	 * @ensures Object.is( this.normal.y, old( normal.y ) )
	 * @ensures Object.is( this.normal.z, old( normal.z ) )
	 * @ensures Object.is( this.constant, - ( old( point.x ) * this.normal.x + old( point.y ) * this.normal.y + old( point.z ) * this.normal.z ) )
	 */
	setFromNormalAndCoplanarPoint( normal, point ) {

		const constant = - point.dot( normal );

		this.normal.copy( normal );
		this.constant = constant;

		return this;

	}

	/**
	 * Sets the plane from three coplanar points. The winding order is
	 * assumed to be counter-clockwise, and determines the direction of
	 * the plane normal.
	 *
	 * @param {Vector3} a - The first coplanar point.
	 * @param {Vector3} b - The second coplanar point.
	 * @param {Vector3} c - The third coplanar point.
	 * @return {Plane} A reference to this plane.
	 * @snapshot nx = ( c.y - b.y ) * ( a.z - b.z ) - ( c.z - b.z ) * ( a.y - b.y )
	 * @snapshot ny = ( c.z - b.z ) * ( a.x - b.x ) - ( c.x - b.x ) * ( a.z - b.z )
	 * @snapshot nz = ( c.x - b.x ) * ( a.y - b.y ) - ( c.y - b.y ) * ( a.x - b.x )
	 * @requires !Number.isNaN( ( c.y - b.y ) * ( a.z - b.z ) - ( c.z - b.z ) * ( a.y - b.y ) )
	 * @requires !Number.isNaN( ( c.z - b.z ) * ( a.x - b.x ) - ( c.x - b.x ) * ( a.z - b.z ) )
	 * @requires !Number.isNaN( ( c.x - b.x ) * ( a.y - b.y ) - ( c.y - b.y ) * ( a.x - b.x ) )
	 * @snapshot scale = 1 / ( Math.sqrt( nx * nx + ny * ny + nz * nz ) || 1 )
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, nx * scale )
	 * @ensures Object.is( this.normal.y, ny * scale )
	 * @ensures Object.is( this.normal.z, nz * scale )
	 * @ensures Object.is( this.constant, - ( old( a.x ) * this.normal.x + old( a.y ) * this.normal.y + old( a.z ) * this.normal.z ) )
	 */
	setFromCoplanarPoints( a, b, c ) {

		const normal = _vector1.subVectors( c, b ).cross( _vector2.subVectors( a, b ) ).normalize();

		// Q: should an error be thrown if normal is zero (e.g. degenerate plane)?

		this.setFromNormalAndCoplanarPoint( normal, a );

		return this;

	}

	/**
	 * Copies the values of the given plane to this instance.
	 *
	 * @param {Plane} plane - The plane to copy.
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, old( plane.normal.x ) )
	 * @ensures Object.is( this.normal.y, old( plane.normal.y ) )
	 * @ensures Object.is( this.normal.z, old( plane.normal.z ) )
	 * @ensures Object.is( this.constant, old( plane.constant ) )
	 */
	copy( plane ) {

		this.normal.copy( plane.normal );
		this.constant = plane.constant;

		return this;

	}

	/**
	 * Normalizes the plane normal and adjusts the constant accordingly.
	 *
	 * @return {Plane} A reference to this plane.
	 * @requires ! Number.isNaN( this.normal.x ) && ! Number.isNaN( this.normal.y ) && ! Number.isNaN( this.normal.z )
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, old( this.normal.x ) * ( 1 / Math.sqrt( old( this.normal.x ) * old( this.normal.x ) + old( this.normal.y ) * old( this.normal.y ) + old( this.normal.z ) * old( this.normal.z ) ) ) )
	 * @ensures Object.is( this.normal.y, old( this.normal.y ) * ( 1 / Math.sqrt( old( this.normal.x ) * old( this.normal.x ) + old( this.normal.y ) * old( this.normal.y ) + old( this.normal.z ) * old( this.normal.z ) ) ) )
	 * @ensures Object.is( this.normal.z, old( this.normal.z ) * ( 1 / Math.sqrt( old( this.normal.x ) * old( this.normal.x ) + old( this.normal.y ) * old( this.normal.y ) + old( this.normal.z ) * old( this.normal.z ) ) ) )
	 * @ensures Object.is( this.constant, old( this.constant ) * ( 1 / Math.sqrt( old( this.normal.x ) * old( this.normal.x ) + old( this.normal.y ) * old( this.normal.y ) + old( this.normal.z ) * old( this.normal.z ) ) ) )
	 */
	normalize() {

		// Note: will lead to a divide by zero if the plane is invalid.

		const inverseNormalLength = 1.0 / this.normal.length();
		this.normal.multiplyScalar( inverseNormalLength );
		this.constant *= inverseNormalLength;

		return this;

	}

	/**
	 * Negates both the plane normal and the constant.
	 *
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, - old( this.normal.x ) )
	 * @ensures Object.is( this.normal.y, - old( this.normal.y ) )
	 * @ensures Object.is( this.normal.z, - old( this.normal.z ) )
	 * @ensures Object.is( this.constant, old( this.constant ) * - 1 )
	 */
	negate() {

		this.constant *= - 1;
		this.normal.negate();

		return this;

	}

	/**
	 * Returns the signed distance from the given point to this plane. The distance is
	 * positive if the point lies on the side of the plane the normal points to.
	 *
	 * @param {Vector3} point - The point to compute the distance for.
	 * @return {float64} The signed distance.
	 * @ensures Object.is( result, point.x * this.normal.x + point.y * this.normal.y + point.z * this.normal.z + this.constant )
	 */
	distanceToPoint( point ) {

		return this.normal.dot( point ) + this.constant;

	}

	/**
	 * Returns the signed distance from the given sphere to this plane.
	 *
	 * @param {Sphere} sphere - The sphere to compute the distance for.
	 * @return {float64} The signed distance.
	 * @ensures Object.is( result, this.normal.x * sphere.center.x + this.normal.y * sphere.center.y + this.normal.z * sphere.center.z + this.constant - sphere.radius )
	 */
	distanceToSphere( sphere ) {

		return this.distanceToPoint( sphere.center ) - sphere.radius;

	}

	/**
	 * Projects a the given point onto the plane.
	 *
	 * @param {Vector3} point - The point to project.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The projected point on the plane.
	 * @ensures result === target
	 * @ensures Object.is( target.x, old( point.x ) + old( this.normal.x ) * - ( old( this.normal.x ) * old( point.x ) + old( this.normal.y ) * old( point.y ) + old( this.normal.z ) * old( point.z ) + this.constant ) )
	 * @ensures Object.is( target.y, old( point.y ) + old( this.normal.y ) * - ( old( this.normal.x ) * old( point.x ) + old( this.normal.y ) * old( point.y ) + old( this.normal.z ) * old( point.z ) + this.constant ) )
	 * @ensures Object.is( target.z, old( point.z ) + old( this.normal.z ) * - ( old( this.normal.x ) * old( point.x ) + old( this.normal.y ) * old( point.y ) + old( this.normal.z ) * old( point.z ) + this.constant ) )
	 */
	projectPoint( point, target ) {

		const distance = this.distanceToPoint( point );

		return target.set(
			point.x + this.normal.x * - distance,
			point.y + this.normal.y * - distance,
			point.z + this.normal.z * - distance
		);

	}

	/**
	 * Returns the intersection point of the passed line and the plane. Returns
	 * `null` if the line does not intersect. Returns the line's starting point if
	 * the line is coplanar with the plane.
	 *
	 * @param {Line3} line - The line to compute the intersection for.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @param {boolean} [clampToLine=true] - Whether to clamp the intersection to the line segment.
	 * @return {?Vector3} The intersection point. Returns `null` if no intersection is detected.
	 */
	intersectLine( line, target, clampToLine = true ) {

		const direction = line.delta( _vector1 );

		const denominator = this.normal.dot( direction );

		if ( denominator === 0 ) {

			// line is coplanar, return origin
			if ( this.distanceToPoint( line.start ) === 0 ) {

				return target.copy( line.start );

			}

			// Unsure if this is the correct method to handle this case.
			return null;

		}

		const t = - ( line.start.dot( this.normal ) + this.constant ) / denominator;

		if ( ( clampToLine === true ) && ( t < 0 || t > 1 ) ) {

			return null;

		}

		return target.copy( line.start ).addScaledVector( direction, t );

	}

	/**
	 * Returns `true` if the given line segment intersects with (passes through) the plane.
	 *
	 * @param {Line3} line - The line to test.
	 * @return {boolean} Whether the given line segment intersects with the plane or not.
	 * @ensures result === ( ( this.normal.x * line.start.x + this.normal.y * line.start.y + this.normal.z * line.start.z + this.constant < 0 && this.normal.x * line.end.x + this.normal.y * line.end.y + this.normal.z * line.end.z + this.constant > 0 ) || ( this.normal.x * line.end.x + this.normal.y * line.end.y + this.normal.z * line.end.z + this.constant < 0 && this.normal.x * line.start.x + this.normal.y * line.start.y + this.normal.z * line.start.z + this.constant > 0 ) )
	 */
	intersectsLine( line ) {

		// Note: this tests if a line intersects the plane, not whether it (or its end-points) are coplanar with it.

		const startSign = this.distanceToPoint( line.start );
		const endSign = this.distanceToPoint( line.end );

		return ( startSign < 0 && endSign > 0 ) || ( endSign < 0 && startSign > 0 );

	}

	/**
	 * Returns `true` if the given bounding box intersects with the plane.
	 *
	 * @param {Box3} box - The bounding box to test.
	 * @return {boolean} Whether the given bounding box intersects with the plane or not.
	 */
	intersectsBox( box ) {

		return box.intersectsPlane( this );

	}

	/**
	 * Returns `true` if the given bounding sphere intersects with the plane.
	 *
	 * @param {Sphere} sphere - The bounding sphere to test.
	 * @return {boolean} Whether the given bounding sphere intersects with the plane or not.
	 * @ensures result === ( Math.abs( this.normal.x * sphere.center.x + this.normal.y * sphere.center.y + this.normal.z * sphere.center.z + this.constant ) <= sphere.radius )
	 */
	intersectsSphere( sphere ) {

		return sphere.intersectsPlane( this );

	}

	/**
	 * Returns a coplanar vector to the plane, by calculating the
	 * projection of the normal at the origin onto the plane.
	 *
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The coplanar point.
	 * @ensures result === target
	 * @ensures Object.is( target.x, old( this.normal.x ) * - old( this.constant ) )
	 * @ensures Object.is( target.y, old( this.normal.y ) * - old( this.constant ) )
	 * @ensures Object.is( target.z, old( this.normal.z ) * - old( this.constant ) )
	 */
	coplanarPoint( target ) {

		return target.copy( this.normal ).multiplyScalar( - this.constant );

	}

	/**
	 * Apply a 4x4 matrix to the plane. The matrix must be an affine, homogeneous transform.
	 *
	 * The optional normal matrix can be pre-computed like so:
	 * ```js
	 * const optionalNormalMatrix = new THREE.Matrix3().getNormalMatrix( matrix );
	 * ```
	 *
	 * @param {Matrix4} matrix - The transformation matrix.
	 * @param {Matrix3} [optionalNormalMatrix] - A pre-computed normal matrix.
	 * @return {Plane} A reference to this plane.
	 */
	applyMatrix4( matrix, optionalNormalMatrix ) {

		const normalMatrix = optionalNormalMatrix || _normalMatrix.getNormalMatrix( matrix );

		const referencePoint = this.coplanarPoint( _vector1 ).applyMatrix4( matrix );

		const normal = this.normal.applyMatrix3( normalMatrix ).normalize();

		this.constant = - referencePoint.dot( normal );

		return this;

	}

	/**
	 * Translates the plane by the distance defined by the given offset vector.
	 * Note that this only affects the plane constant and will not affect the normal vector.
	 *
	 * @param {Vector3} offset - The offset vector.
	 * @return {Plane} A reference to this plane.
	 * @ensures result === this
	 * @ensures Object.is( this.normal.x, old( this.normal.x ) )
	 * @ensures Object.is( this.normal.y, old( this.normal.y ) )
	 * @ensures Object.is( this.normal.z, old( this.normal.z ) )
	 * @ensures Object.is( this.constant, old( this.constant ) - ( offset.x * this.normal.x + offset.y * this.normal.y + offset.z * this.normal.z ) )
	 */
	translate( offset ) {

		this.constant -= offset.dot( this.normal );

		return this;

	}

	/**
	 * Returns `true` if this plane is equal with the given one.
	 *
	 * @param {Plane} plane - The plane to test for equality.
	 * @return {boolean} Whether this plane is equal with the given one.
	 * @ensures result === ( this.constant === plane.constant && this.normal.x === plane.normal.x && this.normal.y === plane.normal.y && this.normal.z === plane.normal.z )
	 */
	equals( plane ) {

		return plane.normal.equals( this.normal ) && ( plane.constant === this.constant );

	}

	/**
	 * Returns a new plane with copied values from this instance.
	 *
	 * @return {Plane} A clone of this instance.
	 */
	clone() {

		return new this.constructor().copy( this );

	}

	/**
	 * Returns a serialized structure of the plane.
	 *
	 * @return {Object} Serialized structure with fields representing the object state.
	 */
	toJSON() {

		return {
			normal: this.normal.toArray(),
			constant: this.constant
		};

	}

	/**
	 * Sets the plane properties from the given JSON.
	 *
	 * @param {Object} json - The serialized json to set the plane from.
	 * @return {Plane} A reference to this plane.
	 */
	fromJSON( json ) {

		this.normal.fromArray( json.normal );
		this.constant = json.constant;

		return this;

	}

}

export { Plane };
