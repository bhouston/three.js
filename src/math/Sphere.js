import { Box3 } from './Box3.js';
import { Vector3 } from './Vector3.js';

const _box = /*@__PURE__*/ new Box3();
const _v1 = /*@__PURE__*/ new Vector3();
const _v2 = /*@__PURE__*/ new Vector3();

/**
 * An analytical 3D sphere defined by a center and radius. This class is mainly
 * used as a Bounding Sphere for 3D objects.
 */
class Sphere {

	/**
	 * Constructs a new sphere.
	 *
	 * @param {Vector3} [center=(0,0,0)] - The center of the sphere
	 * @param {float64} [radius=-1] - The radius of the sphere.
	 */
	constructor( center = new Vector3(), radius = - 1 ) {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isSphere = true;

		/**
		 * The center of the sphere
		 *
		 * @type {Vector3}
		 */
		this.center = center;

		/**
		 * The radius of the sphere.
		 *
		 * @type {float64}
		 */
		this.radius = radius;

	}

	/**
	 * Sets the sphere's components by copying the given values.
	 *
	 * @param {Vector3} center - The center.
	 * @param {float64} radius - The radius.
	 * @return {Sphere} A reference to this sphere.
	 * @ensures result === this
	 * @ensures Object.is( this.center.x, old( center.x ) )
	 * @ensures Object.is( this.center.y, old( center.y ) )
	 * @ensures Object.is( this.center.z, old( center.z ) )
	 * @ensures Object.is( this.radius, radius )
	 */
	set( center, radius ) {

		this.center.copy( center );
		this.radius = radius;

		return this;

	}

	/**
	 * Computes a bounding sphere for the given list of points.
	 * If the optional center point is given, it is used as the sphere's
	 * center. Otherwise, the center of the axis-aligned bounding box
	 * encompassing the points is calculated. The radius is the distance
	 * to the farthest point, so the result is not necessarily the minimal
	 * bounding sphere.
	 *
	 * @param {Array<Vector3>} points - A list of points in 3D space.
	 * @param {Vector3} [optionalCenter] - The center of the sphere.
	 * @return {Sphere} A reference to this sphere.
	 */
	setFromPoints( points, optionalCenter ) {

		const center = this.center;

		if ( optionalCenter !== undefined ) {

			center.copy( optionalCenter );

		} else {

			_box.setFromPoints( points ).getCenter( center );

		}

		let maxRadiusSq = 0;

		for ( let i = 0, il = points.length; i < il; i ++ ) {

			maxRadiusSq = Math.max( maxRadiusSq, center.distanceToSquared( points[ i ] ) );

		}

		this.radius = Math.sqrt( maxRadiusSq );

		return this;

	}

	/**
	 * Copies the values of the given sphere to this instance.
	 *
	 * @param {Sphere} sphere - The sphere to copy.
	 * @return {Sphere} A reference to this sphere.
	 * @ensures result === this
	 * @ensures Object.is( this.center.x, old( sphere.center.x ) )
	 * @ensures Object.is( this.center.y, old( sphere.center.y ) )
	 * @ensures Object.is( this.center.z, old( sphere.center.z ) )
	 * @ensures Object.is( this.radius, old( sphere.radius ) )
	 */
	copy( sphere ) {

		this.center.copy( sphere.center );
		this.radius = sphere.radius;

		return this;

	}

	/**
	 * Returns `true` if the sphere is empty (the radius set to a negative number).
	 *
	 * Spheres with a radius of `0` contain only their center point and are not
	 * considered to be empty.
	 *
	 * @return {boolean} Whether this sphere is empty or not.
	 * @requires !Number.isNaN( this.radius )
	 * @ensures result === !( this.radius >= 0 )
	 */
	isEmpty() {

		return ( this.radius < 0 );

	}

	/**
	 * Makes this sphere empty which means in encloses a zero space in 3D.
	 *
	 * @return {Sphere} A reference to this sphere.
	 * @ensures result === this
	 * @ensures this.radius < 0
	 * @ensures this.center.x === 0 && this.center.y === 0 && this.center.z === 0
	 */
	makeEmpty() {

		this.center.set( 0, 0, 0 );
		this.radius = - 1;

		return this;

	}

	/**
	 * Returns `true` if this sphere contains the given point inclusive of
	 * the surface of the sphere.
	 *
	 * @param {Vector3} point - The point to check.
	 * @return {boolean} Whether this sphere contains the given point or not.
	 * @requires Number.isFinite( this.center.x ) && Number.isFinite( this.center.y ) && Number.isFinite( this.center.z )
	 * @requires Number.isFinite( point.x ) && Number.isFinite( point.y ) && Number.isFinite( point.z )
	 * @ensures result === ( this.radius >= 0 && ( point.x - this.center.x ) * ( point.x - this.center.x ) + ( point.y - this.center.y ) * ( point.y - this.center.y ) + ( point.z - this.center.z ) * ( point.z - this.center.z ) <= this.radius * this.radius )
	 */
	containsPoint( point ) {

		return ( this.radius >= 0 ) && ( point.distanceToSquared( this.center ) <= ( this.radius * this.radius ) );

	}

	/**
	 * Returns the closest distance from the boundary of the sphere to the
	 * given point. If the sphere contains the point, the distance will
	 * be negative.
	 *
	 * @param {Vector3} point - The point to compute the distance to.
	 * @return {float64} The distance to the point.
	 * @requires Number.isFinite( this.center.x ) && Number.isFinite( this.center.y ) && Number.isFinite( this.center.z )
	 * @requires Number.isFinite( point.x ) && Number.isFinite( point.y ) && Number.isFinite( point.z )
	 * @ensures Object.is( result, Math.sqrt( ( point.x - this.center.x ) * ( point.x - this.center.x ) + ( point.y - this.center.y ) * ( point.y - this.center.y ) + ( point.z - this.center.z ) * ( point.z - this.center.z ) ) - this.radius )
	 */
	distanceToPoint( point ) {

		return ( point.distanceTo( this.center ) - this.radius );

	}

	/**
	 * Returns `true` if this sphere intersects with the given one.
	 *
	 * @param {Sphere} sphere - The sphere to test.
	 * @return {boolean} Whether this sphere intersects with the given one or not.
	 * @requires ! Number.isNaN( this.radius ) && ! Number.isNaN( sphere.radius )
	 * @requires Number.isFinite( this.center.x ) && Number.isFinite( this.center.y ) && Number.isFinite( this.center.z )
	 * @requires Number.isFinite( sphere.center.x ) && Number.isFinite( sphere.center.y ) && Number.isFinite( sphere.center.z )
	 * @ensures result === ( !( this.radius < 0 || sphere.radius < 0 ) && ( sphere.center.x - this.center.x ) * ( sphere.center.x - this.center.x ) + ( sphere.center.y - this.center.y ) * ( sphere.center.y - this.center.y ) + ( sphere.center.z - this.center.z ) * ( sphere.center.z - this.center.z ) <= ( this.radius + sphere.radius ) * ( this.radius + sphere.radius ) )
	 */
	intersectsSphere( sphere ) {

		if ( this.isEmpty() || sphere.isEmpty() ) return false;

		const radiusSum = this.radius + sphere.radius;

		return sphere.center.distanceToSquared( this.center ) <= ( radiusSum * radiusSum );

	}

	/**
	 * Returns `true` if this sphere intersects with the given box.
	 *
	 * @param {Box3} box - The box to test.
	 * @return {boolean} Whether this sphere intersects with the given box or not.
	 */
	intersectsBox( box ) {

		return box.intersectsSphere( this );

	}

	/**
	 * Returns `true` if this sphere intersects with the given plane.
	 *
	 * @param {Plane} plane - The plane to test.
	 * @return {boolean} Whether this sphere intersects with the given plane or not.
	 * @ensures result === ( Math.abs( plane.normal.x * this.center.x + plane.normal.y * this.center.y + plane.normal.z * this.center.z + plane.constant ) <= this.radius )
	 */
	intersectsPlane( plane ) {

		return Math.abs( plane.distanceToPoint( this.center ) ) <= this.radius;

	}

	/**
	 * Clamps a point within the sphere. If the point is outside the sphere, it
	 * will clamp it to the closest point on the edge of the sphere. Points
	 * already inside the sphere will not be affected.
	 *
	 * @param {Vector3} point - The point to clamp.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The clamped point.
	 * @ensures result === target
	 * @ensures Object.is( target.x, ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? ( old( point.x ) - old( this.center.x ) ) * ( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? 1 / Math.sqrt( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) ) : 0 ) * old( this.radius ) + old( this.center.x ) : old( point.x ) )
	 * @ensures Object.is( target.y, ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? ( old( point.y ) - old( this.center.y ) ) * ( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? 1 / Math.sqrt( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) ) : 0 ) * old( this.radius ) + old( this.center.y ) : old( point.y ) )
	 * @ensures Object.is( target.z, ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? ( old( point.z ) - old( this.center.z ) ) * ( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) > old( this.radius ) * old( this.radius ) ? 1 / Math.sqrt( ( old( point.x ) - old( this.center.x ) ) * ( old( point.x ) - old( this.center.x ) ) + ( old( point.y ) - old( this.center.y ) ) * ( old( point.y ) - old( this.center.y ) ) + ( old( point.z ) - old( this.center.z ) ) * ( old( point.z ) - old( this.center.z ) ) ) : 0 ) * old( this.radius ) + old( this.center.z ) : old( point.z ) )
	 */
	clampPoint( point, target ) {

		// Read all inputs before writing the target, which may be the center.
		const dx = point.x - this.center.x;
		const dy = point.y - this.center.y;
		const dz = point.z - this.center.z;
		const lengthSq = dx * dx + dy * dy + dz * dz;
		const outside = lengthSq > this.radius * this.radius;
		const inverseLength = outside ? 1 / Math.sqrt( lengthSq ) : 0;

		return target.set(
			outside ? dx * inverseLength * this.radius + this.center.x : point.x,
			outside ? dy * inverseLength * this.radius + this.center.y : point.y,
			outside ? dz * inverseLength * this.radius + this.center.z : point.z
		);

	}

	/**
	 * Returns a bounding box that encloses this sphere.
	 *
	 * @param {Box3} target - The target box that is used to store the method's result.
	 * @return {Box3} The bounding box that encloses this sphere.
	 * @requires target.min !== target.max
	 * @requires !Number.isNaN( this.radius )
	 * @ensures result === target
	 * @ensures Object.is( target.min.x, old( this.radius ) < 0 ? Infinity : old( this.center.x ) - old( this.radius ) )
	 * @ensures Object.is( target.min.y, old( this.radius ) < 0 ? Infinity : old( this.center.y ) - old( this.radius ) )
	 * @ensures Object.is( target.min.z, old( this.radius ) < 0 ? Infinity : old( this.center.z ) - old( this.radius ) )
	 * @ensures Object.is( target.max.x, old( this.radius ) < 0 ? - Infinity : old( this.center.x ) + old( this.radius ) )
	 * @ensures Object.is( target.max.y, old( this.radius ) < 0 ? - Infinity : old( this.center.y ) + old( this.radius ) )
	 * @ensures Object.is( target.max.z, old( this.radius ) < 0 ? - Infinity : old( this.center.z ) + old( this.radius ) )
	 */
	getBoundingBox( target ) {

		if ( this.isEmpty() ) {

			// Empty sphere produces empty bounding box
			target.makeEmpty();
			return target;

		}

		target.set( this.center, this.center );
		target.expandByScalar( this.radius );

		return target;

	}

	/**
	 * Transforms this sphere with the given 4x4 transformation matrix.
	 *
	 * @param {Matrix4} matrix - The transformation matrix.
	 * @return {Sphere} A reference to this sphere.
	 * @requires matrix.elements.length === 16
	 * @requires !Number.isNaN( matrix.elements[ 0 ] ) && !Number.isNaN( matrix.elements[ 1 ] ) && !Number.isNaN( matrix.elements[ 2 ] )
	 * @requires !Number.isNaN( matrix.elements[ 4 ] ) && !Number.isNaN( matrix.elements[ 5 ] ) && !Number.isNaN( matrix.elements[ 6 ] )
	 * @requires !Number.isNaN( matrix.elements[ 8 ] ) && !Number.isNaN( matrix.elements[ 9 ] ) && !Number.isNaN( matrix.elements[ 10 ] )
	 * @ensures result === this
	 * @ensures Object.is( this.center.x, ( old( this.center.x ) * matrix.elements[ 0 ] + old( this.center.y ) * matrix.elements[ 4 ] + old( this.center.z ) * matrix.elements[ 8 ] + matrix.elements[ 12 ] ) * ( 1 / ( old( this.center.x ) * matrix.elements[ 3 ] + old( this.center.y ) * matrix.elements[ 7 ] + old( this.center.z ) * matrix.elements[ 11 ] + matrix.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.center.y, ( old( this.center.x ) * matrix.elements[ 1 ] + old( this.center.y ) * matrix.elements[ 5 ] + old( this.center.z ) * matrix.elements[ 9 ] + matrix.elements[ 13 ] ) * ( 1 / ( old( this.center.x ) * matrix.elements[ 3 ] + old( this.center.y ) * matrix.elements[ 7 ] + old( this.center.z ) * matrix.elements[ 11 ] + matrix.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.center.z, ( old( this.center.x ) * matrix.elements[ 2 ] + old( this.center.y ) * matrix.elements[ 6 ] + old( this.center.z ) * matrix.elements[ 10 ] + matrix.elements[ 14 ] ) * ( 1 / ( old( this.center.x ) * matrix.elements[ 3 ] + old( this.center.y ) * matrix.elements[ 7 ] + old( this.center.z ) * matrix.elements[ 11 ] + matrix.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.radius, old( this.radius ) * Math.sqrt( Math.max( matrix.elements[ 0 ] * matrix.elements[ 0 ] + matrix.elements[ 1 ] * matrix.elements[ 1 ] + matrix.elements[ 2 ] * matrix.elements[ 2 ], matrix.elements[ 4 ] * matrix.elements[ 4 ] + matrix.elements[ 5 ] * matrix.elements[ 5 ] + matrix.elements[ 6 ] * matrix.elements[ 6 ], matrix.elements[ 8 ] * matrix.elements[ 8 ] + matrix.elements[ 9 ] * matrix.elements[ 9 ] + matrix.elements[ 10 ] * matrix.elements[ 10 ] ) ) )
	 */
	applyMatrix4( matrix ) {

		this.center.applyMatrix4( matrix );
		this.radius = this.radius * matrix.getMaxScaleOnAxis();

		return this;

	}

	/**
	 * Translates the sphere's center by the given offset.
	 *
	 * @param {Vector3} offset - The offset.
	 * @return {Sphere} A reference to this sphere.
	 * @ensures result === this
	 * @ensures Object.is( this.center.x, old( this.center.x ) + old( offset.x ) )
	 * @ensures Object.is( this.center.y, old( this.center.y ) + old( offset.y ) )
	 * @ensures Object.is( this.center.z, old( this.center.z ) + old( offset.z ) )
	 * @ensures Object.is( this.radius, old( this.radius ) )
	 */
	translate( offset ) {

		this.center.add( offset );

		return this;

	}

	/**
	 * Expands the boundaries of this sphere to include the given point.
	 *
	 * @param {Vector3} point - The point to include.
	 * @return {Sphere} A reference to this sphere.
	 */
	expandByPoint( point ) {

		if ( this.isEmpty() ) {

			this.center.copy( point );

			this.radius = 0;

			return this;

		}

		_v1.subVectors( point, this.center );

		const lengthSq = _v1.lengthSq();

		if ( lengthSq > ( this.radius * this.radius ) ) {

			// calculate the minimal sphere

			const length = Math.sqrt( lengthSq );

			const delta = ( length - this.radius ) * 0.5;

			this.center.addScaledVector( _v1, delta / length );

			this.radius += delta;

		}

		return this;

	}

	/**
	 * Expands this sphere to enclose both the original sphere and the given sphere.
	 *
	 * @param {Sphere} sphere - The sphere to include.
	 * @return {Sphere} A reference to this sphere.
	 */
	union( sphere ) {

		if ( sphere.isEmpty() ) {

			return this;

		}

		if ( this.isEmpty() ) {

			this.copy( sphere );

			return this;

		}

		if ( this.center.equals( sphere.center ) === true ) {

			 this.radius = Math.max( this.radius, sphere.radius );

		} else {

			_v2.subVectors( sphere.center, this.center ).setLength( sphere.radius );

			this.expandByPoint( _v1.copy( sphere.center ).add( _v2 ) );

			this.expandByPoint( _v1.copy( sphere.center ).sub( _v2 ) );

		}

		return this;

	}

	/**
	 * Returns `true` if this sphere is equal with the given one.
	 *
	 * @param {Sphere} sphere - The sphere to test for equality.
	 * @return {boolean} Whether this bounding sphere is equal with the given one.
	 * @ensures result === ( this.radius === sphere.radius && this.center.x === sphere.center.x && this.center.y === sphere.center.y && this.center.z === sphere.center.z )
	 */
	equals( sphere ) {

		return sphere.center.equals( this.center ) && ( sphere.radius === this.radius );

	}

	/**
	 * Returns a new sphere with copied values from this instance.
	 *
	 * @return {Sphere} A clone of this instance.
	 * @ensures result !== this
	 * @ensures result.center !== this.center
	 * @ensures Object.is( result.center.x, old( this.center.x ) )
	 * @ensures Object.is( result.center.y, old( this.center.y ) )
	 * @ensures Object.is( result.center.z, old( this.center.z ) )
	 * @ensures Object.is( result.radius, old( this.radius ) )
	 * @ensures Object.is( this.center.x, old( this.center.x ) )
	 * @ensures Object.is( this.center.y, old( this.center.y ) )
	 * @ensures Object.is( this.center.z, old( this.center.z ) )
	 * @ensures Object.is( this.radius, old( this.radius ) )
	 */
	clone() {

		return new this.constructor().copy( this );

	}

	/**
	 * Returns a serialized structure of the bounding sphere.
	 *
	 * @return {Object} Serialized structure with fields representing the object state.
	 */
	toJSON() {

		return {
			radius: this.radius,
			center: this.center.toArray()
		};

	}

	/**
	 * Sets this bounding sphere from the given serialized structure.
	 *
	 * @param {Object} json - The serialized json to set the sphere from.
	 * @return {Sphere} A reference to this bounding sphere.
	 */
	fromJSON( json ) {

		this.radius = json.radius;
		this.center.fromArray( json.center );
		return this;

	}

}

export { Sphere };
