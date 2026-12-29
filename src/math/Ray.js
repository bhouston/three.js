import { Vector3 } from './Vector3.js';

/** @scratch */
const _vector = /*@__PURE__*/ new Vector3();
const _segCenter = /*@__PURE__*/ new Vector3();
const _segDir = /*@__PURE__*/ new Vector3();
const _diff = /*@__PURE__*/ new Vector3();

/**
 * A ray that emits from an origin in a certain direction. The class is used by
 * {@link Raycaster} to assist with raycasting. Raycasting is used for
 * mouse picking (working out what objects in the 3D space the mouse is over)
 * amongst other things.
 */
class Ray {

	/**
	 * Constructs a new ray.
	 *
	 * @param {Vector3} [origin=(0,0,0)] - The origin of the ray.
	 * @param {Vector3} [direction=(0,0,-1)] - The (normalized) direction of the ray.
	 */
	constructor( origin = new Vector3(), direction = new Vector3( 0, 0, - 1 ) ) {

		/**
		 * The origin of the ray.
		 *
		 * @type {Vector3}
		 */
		this.origin = origin;

		/**
		 * The (normalized) direction of the ray.
		 *
		 * @type {Vector3}
		 */
		this.direction = direction;

	}

	/**
	 * Sets the ray's components by copying the given values.
	 *
	 * @param {Vector3} origin - The origin.
	 * @param {Vector3} direction - The direction.
	 * @return {Ray} A reference to this ray.
	 * @requires this.origin !== this.direction
	 * @ensures result === this
	 * @ensures Object.is( this.origin.x, old( origin.x ) )
	 * @ensures Object.is( this.origin.y, old( origin.y ) )
	 * @ensures Object.is( this.origin.z, old( origin.z ) )
	 * @ensures Object.is( this.direction.x, old( direction.x ) )
	 * @ensures Object.is( this.direction.y, old( direction.y ) )
	 * @ensures Object.is( this.direction.z, old( direction.z ) )
	 */
	set( origin, direction ) {

		// The second input can be the first destination.
		const x = direction.x, y = direction.y, z = direction.z;

		this.origin.copy( origin );
		this.direction.set( x, y, z );

		return this;

	}

	/**
	 * Copies the values of the given ray to this instance.
	 *
	 * @param {Ray} ray - The ray to copy.
	 * @return {Ray} A reference to this ray.
	 * @requires this.origin !== this.direction
	 * @ensures result === this
	 * @ensures Object.is( this.origin.x, old( ray.origin.x ) )
	 * @ensures Object.is( this.origin.y, old( ray.origin.y ) )
	 * @ensures Object.is( this.origin.z, old( ray.origin.z ) )
	 * @ensures Object.is( this.direction.x, old( ray.direction.x ) )
	 * @ensures Object.is( this.direction.y, old( ray.direction.y ) )
	 * @ensures Object.is( this.direction.z, old( ray.direction.z ) )
	 */
	copy( ray ) {

		return this.set( ray.origin, ray.direction );

	}

	/**
	 * Returns a vector that is located at a given distance along this ray.
	 *
	 * @param {float64} t - The distance along the ray to retrieve a position for.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} A position on the ray.
	 * @ensures result === target
	 * @ensures Object.is( target.x, old( this.origin.x ) + old( this.direction.x ) * t )
	 * @ensures Object.is( target.y, old( this.origin.y ) + old( this.direction.y ) * t )
	 * @ensures Object.is( target.z, old( this.origin.z ) + old( this.direction.z ) * t )
	 */
	at( t, target ) {

		return target.set(
			this.origin.x + this.direction.x * t,
			this.origin.y + this.direction.y * t,
			this.origin.z + this.direction.z * t
		);

	}

	/**
	 * Adjusts the direction of the ray to point at the given vector in world space.
	 *
	 * @param {Vector3} v - The target position.
	 * @return {Ray} A reference to this ray.
	 * @requires this.direction !== this.origin
	 * @requires ! Number.isNaN( v.x - this.origin.x )
	 * @requires ! Number.isNaN( v.y - this.origin.y )
	 * @requires ! Number.isNaN( v.z - this.origin.z )
	 * @ensures result === this
	 * @ensures Object.is( this.origin.x, old( this.origin.x ) )
	 * @ensures Object.is( this.origin.y, old( this.origin.y ) )
	 * @ensures Object.is( this.origin.z, old( this.origin.z ) )
	 * @ensures Object.is( this.direction.x, ( old( v.x ) - old( this.origin.x ) ) * ( 1 / ( Math.sqrt( ( old( v.x ) - old( this.origin.x ) ) * ( old( v.x ) - old( this.origin.x ) ) + ( old( v.y ) - old( this.origin.y ) ) * ( old( v.y ) - old( this.origin.y ) ) + ( old( v.z ) - old( this.origin.z ) ) * ( old( v.z ) - old( this.origin.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.direction.y, ( old( v.y ) - old( this.origin.y ) ) * ( 1 / ( Math.sqrt( ( old( v.x ) - old( this.origin.x ) ) * ( old( v.x ) - old( this.origin.x ) ) + ( old( v.y ) - old( this.origin.y ) ) * ( old( v.y ) - old( this.origin.y ) ) + ( old( v.z ) - old( this.origin.z ) ) * ( old( v.z ) - old( this.origin.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.direction.z, ( old( v.z ) - old( this.origin.z ) ) * ( 1 / ( Math.sqrt( ( old( v.x ) - old( this.origin.x ) ) * ( old( v.x ) - old( this.origin.x ) ) + ( old( v.y ) - old( this.origin.y ) ) * ( old( v.y ) - old( this.origin.y ) ) + ( old( v.z ) - old( this.origin.z ) ) * ( old( v.z ) - old( this.origin.z ) ) ) || 1 ) ) )
	 */
	lookAt( v ) {

		this.direction.copy( v ).sub( this.origin ).normalize();

		return this;

	}

	/**
	 * Shift the origin of this ray along its direction by the given distance.
	 *
	 * @param {float64} t - The distance along the ray to interpolate.
	 * @return {Ray} A reference to this ray.
	 * @ensures result === this
	 * @ensures Object.is( this.origin.x, old( this.origin.x ) + old( this.direction.x ) * t )
	 * @ensures Object.is( this.origin.y, old( this.origin.y ) + old( this.direction.y ) * t )
	 * @ensures Object.is( this.origin.z, old( this.origin.z ) + old( this.direction.z ) * t )
	 */
	recast( t ) {

		this.origin.copy( this.at( t, _vector ) );

		return this;

	}

	/**
	 * Returns the point along this ray that is closest to the given point.
	 *
	 * @param {Vector3} point - A point in 3D space to get the closet location on the ray for.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {Vector3} The closest point on this ray.
	 * @snapshot t = ( point.x - this.origin.x ) * this.direction.x + ( point.y - this.origin.y ) * this.direction.y + ( point.z - this.origin.z ) * this.direction.z
	 * @ensures result === target
	 * @ensures Object.is( target.x, t < 0 ? old( this.origin.x ) : old( this.origin.x ) + old( this.direction.x ) * t )
	 * @ensures Object.is( target.y, t < 0 ? old( this.origin.y ) : old( this.origin.y ) + old( this.direction.y ) * t )
	 * @ensures Object.is( target.z, t < 0 ? old( this.origin.z ) : old( this.origin.z ) + old( this.direction.z ) * t )
	 */
	closestPointToPoint( point, target ) {

		const directionDistance = _vector.subVectors( point, this.origin ).dot( this.direction );

		if ( directionDistance < 0 ) {

			return target.copy( this.origin );

		}

		return this.at( directionDistance, target );

	}

	/**
	 * Returns the distance of the closest approach between this ray and the given point.
	 *
	 * @param {Vector3} point - A point in 3D space to compute the distance to.
	 * @return {float64} The distance.
	 */
	distanceToPoint( point ) {

		return Math.sqrt( this.distanceSqToPoint( point ) );

	}

	/**
	 * Returns the squared distance of the closest approach between this ray and the given point.
	 *
	 * @param {Vector3} point - A point in 3D space to compute the distance to.
	 * @return {float64} The squared distance.
	 * @requires Number.isFinite( this.origin.x ) && Number.isFinite( this.origin.y ) && Number.isFinite( this.origin.z )
	 * @requires Number.isFinite( point.x ) && Number.isFinite( point.y ) && Number.isFinite( point.z )
	 * @requires Number.isFinite( this.origin.x + this.direction.x * ( ( point.x - this.origin.x ) * this.direction.x + ( point.y - this.origin.y ) * this.direction.y + ( point.z - this.origin.z ) * this.direction.z ) )
	 * @requires Number.isFinite( this.origin.y + this.direction.y * ( ( point.x - this.origin.x ) * this.direction.x + ( point.y - this.origin.y ) * this.direction.y + ( point.z - this.origin.z ) * this.direction.z ) )
	 * @requires Number.isFinite( this.origin.z + this.direction.z * ( ( point.x - this.origin.x ) * this.direction.x + ( point.y - this.origin.y ) * this.direction.y + ( point.z - this.origin.z ) * this.direction.z ) )
	 * @snapshot t = ( point.x - this.origin.x ) * this.direction.x + ( point.y - this.origin.y ) * this.direction.y + ( point.z - this.origin.z ) * this.direction.z
	 * @snapshot dx = ( t < 0 ? this.origin.x : this.origin.x + this.direction.x * t ) - point.x
	 * @snapshot dy = ( t < 0 ? this.origin.y : this.origin.y + this.direction.y * t ) - point.y
	 * @snapshot dz = ( t < 0 ? this.origin.z : this.origin.z + this.direction.z * t ) - point.z
	 * @ensures result >= 0
	 * @ensures Object.is( result, dx * dx + dy * dy + dz * dz )
	 */
	distanceSqToPoint( point ) {

		const directionDistance = _vector.subVectors( point, this.origin ).dot( this.direction );

		// point behind the ray

		if ( directionDistance < 0 ) {

			return this.origin.distanceToSquared( point );

		}

		_vector.copy( this.origin ).addScaledVector( this.direction, directionDistance );

		return _vector.distanceToSquared( point );

	}

	/**
	 * Returns the squared distance between this ray and the given line segment.
	 *
	 * @param {Vector3} v0 - The start point of the line segment.
	 * @param {Vector3} v1 - The end point of the line segment.
	 * @param {Vector3} [optionalPointOnRay] - When provided, it receives the point on this ray that is closest to the segment.
	 * @param {Vector3} [optionalPointOnSegment] - When provided, it receives the point on the line segment that is closest to this ray.
	 * @return {float64} The squared distance.
	 */
	distanceSqToSegment( v0, v1, optionalPointOnRay, optionalPointOnSegment ) {

		// from https://github.com/pmjoniak/GeometricTools/blob/master/GTEngine/Include/Mathematics/GteDistRaySegment.h
		// It returns the min distance between the ray and the segment
		// defined by v0 and v1
		// It can also set two optional targets :
		// - The closest point on the ray
		// - The closest point on the segment

		_segCenter.copy( v0 ).add( v1 ).multiplyScalar( 0.5 );
		_segDir.copy( v1 ).sub( v0 ).normalize();
		_diff.copy( this.origin ).sub( _segCenter );

		const segExtent = v0.distanceTo( v1 ) * 0.5;
		const a01 = - this.direction.dot( _segDir );
		const b0 = _diff.dot( this.direction );
		const b1 = - _diff.dot( _segDir );
		const c = _diff.lengthSq();
		const det = Math.abs( 1 - a01 * a01 );
		let s0, s1, sqrDist, extDet;

		if ( det > 0 ) {

			// The ray and segment are not parallel.

			s0 = a01 * b1 - b0;
			s1 = a01 * b0 - b1;
			extDet = segExtent * det;

			if ( s0 >= 0 ) {

				if ( s1 >= - extDet ) {

					if ( s1 <= extDet ) {

						// region 0
						// Minimum at interior points of ray and segment.

						const invDet = 1 / det;
						s0 *= invDet;
						s1 *= invDet;
						sqrDist = s0 * ( s0 + a01 * s1 + 2 * b0 ) + s1 * ( a01 * s0 + s1 + 2 * b1 ) + c;

					} else {

						// region 1

						s1 = segExtent;
						s0 = Math.max( 0, - ( a01 * s1 + b0 ) );
						sqrDist = - s0 * s0 + s1 * ( s1 + 2 * b1 ) + c;

					}

				} else {

					// region 5

					s1 = - segExtent;
					s0 = Math.max( 0, - ( a01 * s1 + b0 ) );
					sqrDist = - s0 * s0 + s1 * ( s1 + 2 * b1 ) + c;

				}

			} else {

				if ( s1 <= - extDet ) {

					// region 4

					s0 = Math.max( 0, - ( - a01 * segExtent + b0 ) );
					s1 = ( s0 > 0 ) ? - segExtent : Math.min( Math.max( - segExtent, - b1 ), segExtent );
					sqrDist = - s0 * s0 + s1 * ( s1 + 2 * b1 ) + c;

				} else if ( s1 <= extDet ) {

					// region 3

					s0 = 0;
					s1 = Math.min( Math.max( - segExtent, - b1 ), segExtent );
					sqrDist = s1 * ( s1 + 2 * b1 ) + c;

				} else {

					// region 2

					s0 = Math.max( 0, - ( a01 * segExtent + b0 ) );
					s1 = ( s0 > 0 ) ? segExtent : Math.min( Math.max( - segExtent, - b1 ), segExtent );
					sqrDist = - s0 * s0 + s1 * ( s1 + 2 * b1 ) + c;

				}

			}

		} else {

			// Ray and segment are parallel.

			s1 = ( a01 > 0 ) ? - segExtent : segExtent;
			s0 = Math.max( 0, - ( a01 * s1 + b0 ) );
			sqrDist = - s0 * s0 + s1 * ( s1 + 2 * b1 ) + c;

		}

		if ( optionalPointOnRay ) {

			optionalPointOnRay.copy( this.origin ).addScaledVector( this.direction, s0 );

		}

		if ( optionalPointOnSegment ) {

			optionalPointOnSegment.copy( _segCenter ).addScaledVector( _segDir, s1 );

		}

		return sqrDist;

	}

	/**
	 * Intersects this ray with the given sphere, returning the intersection
	 * point or `null` if there is no intersection.
	 *
	 * @param {Sphere} sphere - The sphere to intersect.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {?Vector3} The intersection point.
	 */
	intersectSphere( sphere, target ) {

		if ( sphere.radius < 0 ) return null; // handle empty spheres, see #31187

		_vector.subVectors( sphere.center, this.origin );
		const tca = _vector.dot( this.direction );
		const d2 = _vector.dot( _vector ) - tca * tca;
		const radius2 = sphere.radius * sphere.radius;

		if ( d2 > radius2 ) return null;

		const thc = Math.sqrt( radius2 - d2 );

		// t0 = first intersect point - entrance on front of sphere
		const t0 = tca - thc;

		// t1 = second intersect point - exit point on back of sphere
		const t1 = tca + thc;

		// test to see if t1 is behind the ray - if so, return null
		if ( t1 < 0 ) return null;

		// test to see if t0 is behind the ray:
		// if it is, the ray is inside the sphere, so return the second exit point scaled by t1,
		// in order to always return an intersect point that is in front of the ray.
		if ( t0 < 0 ) return this.at( t1, target );

		// else t0 is in front of the ray, so return the first collision point scaled by t0
		return this.at( t0, target );

	}

	/**
	 * Returns `true` if this ray intersects with the given sphere.
	 *
	 * @param {Sphere} sphere - The sphere to intersect.
	 * @return {boolean} Whether this ray intersects with the given sphere or not.
	 */
	intersectsSphere( sphere ) {

		if ( sphere.radius < 0 ) return false; // handle empty spheres, see #31187

		return this.distanceSqToPoint( sphere.center ) <= ( sphere.radius * sphere.radius );

	}

	/**
	 * Computes the distance from the ray's origin to the given plane. Returns `null` if the ray
	 * does not intersect with the plane.
	 *
	 * @param {Plane} plane - The plane to compute the distance to.
	 * @return {?float64} The distance from the ray's origin to the plane, or `null` if there is no intersection.
	 */
	distanceToPlane( plane ) {

		const denominator = plane.normal.dot( this.direction );

		if ( denominator === 0 ) {

			// line is coplanar, return origin
			if ( plane.distanceToPoint( this.origin ) === 0 ) {

				return 0;

			}

			// Null is preferable to undefined since undefined means.... it is undefined

			return null;

		}

		const t = - ( this.origin.dot( plane.normal ) + plane.constant ) / denominator;

		// Return if the ray never intersects the plane

		return t >= 0 ? t : null;

	}

	/**
	 * Intersects this ray with the given plane, returning the intersection
	 * point or `null` if there is no intersection.
	 *
	 * @param {Plane} plane - The plane to intersect.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {?Vector3} The intersection point.
	 */
	intersectPlane( plane, target ) {

		const t = this.distanceToPlane( plane );

		if ( t === null ) {

			return null;

		}

		return this.at( t, target );

	}

	/**
	 * Returns `true` if this ray intersects with the given plane.
	 *
	 * @param {Plane} plane - The plane to intersect.
	 * @return {boolean} Whether this ray intersects with the given plane or not.
	 * @snapshot distance = plane.normal.x * this.origin.x + plane.normal.y * this.origin.y + plane.normal.z * this.origin.z + plane.constant
	 * @snapshot slope = plane.normal.x * this.direction.x + plane.normal.y * this.direction.y + plane.normal.z * this.direction.z
	 * @ensures result === ( distance === 0 || slope * distance < 0 )
	 */
	intersectsPlane( plane ) {

		// check if the ray lies on the plane first

		const distToPoint = plane.distanceToPoint( this.origin );

		if ( distToPoint === 0 ) {

			return true;

		}

		const denominator = plane.normal.dot( this.direction );

		if ( denominator * distToPoint < 0 ) {

			return true;

		}

		// ray origin is behind the plane (and is pointing behind it)

		return false;

	}

	/**
	 * Intersects this ray with the given bounding box, returning the intersection
	 * point or `null` if there is no intersection.
	 *
	 * @param {Box3} box - The box to intersect.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {?Vector3} The intersection point.
	 */
	intersectBox( box, target ) {

		let tmin, tmax, tymin, tymax, tzmin, tzmax;

		const invdirx = 1 / this.direction.x,
			invdiry = 1 / this.direction.y,
			invdirz = 1 / this.direction.z;

		const origin = this.origin;

		if ( invdirx >= 0 ) {

			tmin = ( box.min.x - origin.x ) * invdirx;
			tmax = ( box.max.x - origin.x ) * invdirx;

		} else {

			tmin = ( box.max.x - origin.x ) * invdirx;
			tmax = ( box.min.x - origin.x ) * invdirx;

		}

		if ( invdiry >= 0 ) {

			tymin = ( box.min.y - origin.y ) * invdiry;
			tymax = ( box.max.y - origin.y ) * invdiry;

		} else {

			tymin = ( box.max.y - origin.y ) * invdiry;
			tymax = ( box.min.y - origin.y ) * invdiry;

		}

		if ( ( tmin > tymax ) || ( tymin > tmax ) ) return null;

		if ( tymin > tmin || isNaN( tmin ) ) tmin = tymin;

		if ( tymax < tmax || isNaN( tmax ) ) tmax = tymax;

		if ( invdirz >= 0 ) {

			tzmin = ( box.min.z - origin.z ) * invdirz;
			tzmax = ( box.max.z - origin.z ) * invdirz;

		} else {

			tzmin = ( box.max.z - origin.z ) * invdirz;
			tzmax = ( box.min.z - origin.z ) * invdirz;

		}

		if ( ( tmin > tzmax ) || ( tzmin > tmax ) ) return null;

		if ( tzmin > tmin || tmin !== tmin ) tmin = tzmin;

		if ( tzmax < tmax || tmax !== tmax ) tmax = tzmax;

		//return point closest to the ray (positive side)

		if ( tmax < 0 ) return null;

		return this.at( tmin >= 0 ? tmin : tmax, target );

	}

	/**
	 * Returns `true` if this ray intersects with the given box.
	 *
	 * @param {Box3} box - The box to intersect.
	 * @return {boolean} Whether this ray intersects with the given box or not.
	 */
	intersectsBox( box ) {

		return this.intersectBox( box, _vector ) !== null;

	}

	/**
	 * Intersects this ray with the given triangle, returning the intersection
	 * point or `null` if there is no intersection.
	 *
	 * @param {Vector3} a - The first vertex of the triangle.
	 * @param {Vector3} b - The second vertex of the triangle.
	 * @param {Vector3} c - The third vertex of the triangle.
	 * @param {boolean} backfaceCulling - Whether to use backface culling or not.
	 * @param {Vector3} target - The target vector that is used to store the method's result.
	 * @return {?Vector3} The intersection point.
	 */
	intersectTriangle( a, b, c, backfaceCulling, target ) {

		// Watertight ray/triangle intersection. Reference: Woop, Benthin, Wald,
		// "Watertight Ray/Triangle Intersection", JCGT vol. 2 no. 1 (2013), Appendix A.
		// https://jcgt.org/published/0002/01/05/

		const origin = this.origin;
		const direction = this.direction;

		const dx = direction.x;
		const dy = direction.y;
		const dz = direction.z;

		// triangle vertices relative to the ray origin

		const aox = a.x - origin.x, aoy = a.y - origin.y, aoz = a.z - origin.z;
		const box = b.x - origin.x, boy = b.y - origin.y, boz = b.z - origin.z;
		const cox = c.x - origin.x, coy = c.y - origin.y, coz = c.z - origin.z;

		// Use the dimension where the ray direction is maximal as the projection
		// axis (kz) and read every component already permuted into (kx, ky, kz).
		// kx and ky are swapped when the direction's kz component is negative, to
		// preserve the winding order of triangles.

		const adx = Math.abs( dx ), ady = Math.abs( dy ), adz = Math.abs( dz );

		let dkx, dky, dkz;
		let akx, aky, akz, bkx, bky, bkz, ckx, cky, ckz;

		if ( adx >= ady && adx >= adz ) {

			dkz = dx; akz = aox; bkz = box; ckz = cox;

			if ( dx >= 0 ) {

				dkx = dy; dky = dz;
				akx = aoy; aky = aoz; bkx = boy; bky = boz; ckx = coy; cky = coz;

			} else {

				dkx = dz; dky = dy;
				akx = aoz; aky = aoy; bkx = boz; bky = boy; ckx = coz; cky = coy;

			}

		} else if ( ady >= adz ) {

			dkz = dy; akz = aoy; bkz = boy; ckz = coy;

			if ( dy >= 0 ) {

				dkx = dz; dky = dx;
				akx = aoz; aky = aox; bkx = boz; bky = box; ckx = coz; cky = cox;

			} else {

				dkx = dx; dky = dz;
				akx = aox; aky = aoz; bkx = box; bky = boz; ckx = cox; cky = coz;

			}

		} else {

			dkz = dz; akz = aoz; bkz = boz; ckz = coz;

			if ( dz >= 0 ) {

				dkx = dx; dky = dy;
				akx = aox; aky = aoy; bkx = box; bky = boy; ckx = cox; cky = coy;

			} else {

				dkx = dy; dky = dx;
				akx = aoy; aky = aox; bkx = boy; bky = box; ckx = coy; cky = cox;

			}

		}

		// a zero direction has no maximal axis and cannot intersect

		if ( dkz === 0 ) return null;

		// shear constants that align the ray with the +kz axis

		const sx = dkx / dkz, sy = dky / dkz, sz = 1 / dkz;

		// sheared and scaled vertices

		const ax = akx - sx * akz, ay = aky - sy * akz;
		const bx = bkx - sx * bkz, by = bky - sy * bkz;
		const cx = ckx - sx * ckz, cy = cky - sy * ckz;

		// scaled barycentric coordinates (signed edge functions); the shear makes a
		// shared edge evaluate identically for both adjacent triangles, so the ray
		// can never fall between them

		const u = cx * by - cy * bx;
		const v = ax * cy - ay * cx;
		const w = bx * ay - by * ax;

		if ( backfaceCulling ) {

			if ( u < 0 || v < 0 || w < 0 ) return null;

		} else {

			if ( ( u < 0 || v < 0 || w < 0 ) && ( u > 0 || v > 0 || w > 0 ) ) return null;

		}

		const det = u + v + w;

		// ray is co-planar with the triangle

		if ( det === 0 ) return null;

		// scaled hit distance; t = tScaled / det must lie in front of the origin

		const tScaled = sz * ( u * akz + v * bkz + w * ckz );

		if ( det > 0 ? tScaled < 0 : tScaled > 0 ) return null;

		return this.at( tScaled / det, target );

	}

	/**
	 * Transforms this ray with the given 4x4 transformation matrix.
	 *
	 * @param {Matrix4} matrix4 - The transformation matrix.
	 * @return {Ray} A reference to this ray.
	 * @requires matrix4.elements.length === 16
	 * @requires this.origin !== this.direction
	 * @requires ! Number.isNaN( matrix4.elements[ 0 ] * this.direction.x + matrix4.elements[ 4 ] * this.direction.y + matrix4.elements[ 8 ] * this.direction.z )
	 * @requires ! Number.isNaN( matrix4.elements[ 1 ] * this.direction.x + matrix4.elements[ 5 ] * this.direction.y + matrix4.elements[ 9 ] * this.direction.z )
	 * @requires ! Number.isNaN( matrix4.elements[ 2 ] * this.direction.x + matrix4.elements[ 6 ] * this.direction.y + matrix4.elements[ 10 ] * this.direction.z )
	 * @ensures result === this
	 * @ensures Object.is( this.origin.x, ( old( this.origin.x ) * matrix4.elements[ 0 ] + old( this.origin.y ) * matrix4.elements[ 4 ] + old( this.origin.z ) * matrix4.elements[ 8 ] + matrix4.elements[ 12 ] ) * ( 1 / ( old( this.origin.x ) * matrix4.elements[ 3 ] + old( this.origin.y ) * matrix4.elements[ 7 ] + old( this.origin.z ) * matrix4.elements[ 11 ] + matrix4.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.origin.y, ( old( this.origin.x ) * matrix4.elements[ 1 ] + old( this.origin.y ) * matrix4.elements[ 5 ] + old( this.origin.z ) * matrix4.elements[ 9 ] + matrix4.elements[ 13 ] ) * ( 1 / ( old( this.origin.x ) * matrix4.elements[ 3 ] + old( this.origin.y ) * matrix4.elements[ 7 ] + old( this.origin.z ) * matrix4.elements[ 11 ] + matrix4.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.origin.z, ( old( this.origin.x ) * matrix4.elements[ 2 ] + old( this.origin.y ) * matrix4.elements[ 6 ] + old( this.origin.z ) * matrix4.elements[ 10 ] + matrix4.elements[ 14 ] ) * ( 1 / ( old( this.origin.x ) * matrix4.elements[ 3 ] + old( this.origin.y ) * matrix4.elements[ 7 ] + old( this.origin.z ) * matrix4.elements[ 11 ] + matrix4.elements[ 15 ] ) ) )
	 * @ensures Object.is( this.direction.x, ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) * ( 1 / ( Math.sqrt( ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) * ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) + ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) * ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) + ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) * ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.direction.y, ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) * ( 1 / ( Math.sqrt( ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) * ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) + ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) * ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) + ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) * ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) ) || 1 ) ) )
	 * @ensures Object.is( this.direction.z, ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) * ( 1 / ( Math.sqrt( ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) * ( matrix4.elements[ 0 ] * old( this.direction.x ) + matrix4.elements[ 4 ] * old( this.direction.y ) + matrix4.elements[ 8 ] * old( this.direction.z ) ) + ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) * ( matrix4.elements[ 1 ] * old( this.direction.x ) + matrix4.elements[ 5 ] * old( this.direction.y ) + matrix4.elements[ 9 ] * old( this.direction.z ) ) + ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) * ( matrix4.elements[ 2 ] * old( this.direction.x ) + matrix4.elements[ 6 ] * old( this.direction.y ) + matrix4.elements[ 10 ] * old( this.direction.z ) ) ) || 1 ) ) )
	 */
	applyMatrix4( matrix4 ) {

		this.origin.applyMatrix4( matrix4 );
		this.direction.transformDirection( matrix4 );

		return this;

	}

	/**
	 * Returns `true` if this ray is equal with the given one.
	 *
	 * @param {Ray} ray - The ray to test for equality.
	 * @return {boolean} Whether this ray is equal with the given one.
	 * @ensures result === ( this.origin.x === ray.origin.x && this.origin.y === ray.origin.y && this.origin.z === ray.origin.z && this.direction.x === ray.direction.x && this.direction.y === ray.direction.y && this.direction.z === ray.direction.z )
	 */
	equals( ray ) {

		return ray.origin.equals( this.origin ) && ray.direction.equals( this.direction );

	}

	/**
	 * Returns a new ray with copied values from this instance.
	 *
	 * @return {Ray} A clone of this instance.
	 */
	clone() {

		return new this.constructor().copy( this );

	}

}

export { Ray };
