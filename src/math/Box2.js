import { clamp } from './MathUtils.js';
import { Vector2 } from './Vector2.js';

/** @scratch */
const _vector = /*@__PURE__*/ new Vector2();

/**
 * Represents an axis-aligned bounding box (AABB) in 2D space.
 */
class Box2 {

	/**
	 * Constructs a new bounding box.
	 *
	 * @param {Vector2} [min=(Infinity,Infinity)] - A vector representing the lower boundary of the box.
	 * @param {Vector2} [max=(-Infinity,-Infinity)] - A vector representing the upper boundary of the box.
	 */
	constructor( min = new Vector2( + Infinity, + Infinity ), max = new Vector2( - Infinity, - Infinity ) ) {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isBox2 = true;

		/**
		 * The lower boundary of the box.
		 *
		 * @type {Vector2}
		 */
		this.min = min;

		/**
		 * The upper boundary of the box.
		 *
		 * @type {Vector2}
		 */
		this.max = max;

	}

	/**
	 * Sets the lower and upper boundaries of this box.
	 * Please note that this method only copies the values from the given objects.
	 *
	 * @param {Vector2} min - The lower boundary of the box.
	 * @param {Vector2} max - The upper boundary of the box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( min.x ) )
	 * @ensures Object.is( this.min.y, old( min.y ) )
	 * @ensures Object.is( this.max.x, old( max.x ) )
	 * @ensures Object.is( this.max.y, old( max.y ) )
	 */
	set( min, max ) {

		const x = max.x, y = max.y;

		this.min.copy( min );
		this.max.set( x, y );

		return this;

	}

	/**
	 * Sets the upper and lower bounds of this box so it encloses the position data
	 * in the given array.
	 *
	 * @param {Array<Vector2>} points - An array holding 2D position data as instances of {@link Vector2}.
	 * @return {Box2} A reference to this bounding box.
	 */
	setFromPoints( points ) {

		this.makeEmpty();

		for ( let i = 0, il = points.length; i < il; i ++ ) {

			this.expandByPoint( points[ i ] );

		}

		return this;

	}

	/**
	 * Centers this box on the given center vector and sets this box's width, height and
	 * depth to the given size values.
	 *
	 * @param {Vector2} center - The center of the box.
	 * @param {Vector2} size - The x and y dimensions of the box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( center.x ) - old( size.x ) * 0.5 )
	 * @ensures Object.is( this.min.y, old( center.y ) - old( size.y ) * 0.5 )
	 * @ensures Object.is( this.max.x, old( center.x ) + old( size.x ) * 0.5 )
	 * @ensures Object.is( this.max.y, old( center.y ) + old( size.y ) * 0.5 )
	 */
	setFromCenterAndSize( center, size ) {

		const halfSize = _vector.copy( size ).multiplyScalar( 0.5 );
		// The center may also be one of the two bounds.
		const x = center.x, y = center.y;

		this.min.set( x, y ).sub( halfSize );
		this.max.set( x, y ).add( halfSize );

		return this;

	}

	/**
	 * Returns a new box with copied values from this instance.
	 *
	 * @return {Box2} A clone of this instance.
	 */
	clone() {

		return new this.constructor().copy( this );

	}

	/**
	 * Copies the values of the given box to this instance.
	 *
	 * @param {Box2} box - The box to copy.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( box.min.x ) )
	 * @ensures Object.is( this.min.y, old( box.min.y ) )
	 * @ensures Object.is( this.max.x, old( box.max.x ) )
	 * @ensures Object.is( this.max.y, old( box.max.y ) )
	 */
	copy( box ) {

		return this.set( box.min, box.max );

	}

	/**
	 * Makes this box empty which means in encloses a zero space in 2D.
	 *
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures this.min.x === Infinity && this.min.y === Infinity
	 * @ensures this.max.x === - Infinity && this.max.y === - Infinity
	 */
	makeEmpty() {

		this.min.x = this.min.y = + Infinity;
		this.max.x = this.max.y = - Infinity;

		return this;

	}

	/**
	 * Returns true if this box includes zero points within its bounds.
	 * Note that a box with equal lower and upper bounds still includes one
	 * point, the one both bounds share.
	 *
	 * @return {boolean} Whether this box is empty or not.
	 * @requires !Number.isNaN( this.min.x ) && !Number.isNaN( this.min.y )
	 * @requires !Number.isNaN( this.max.x ) && !Number.isNaN( this.max.y )
	 * @ensures result === !( this.min.x <= this.max.x && this.min.y <= this.max.y )
	 */
	isEmpty() {

		// this is a more robust check for empty than ( volume <= 0 ) because volume can get positive with two negative axes

		return ( this.max.x < this.min.x ) || ( this.max.y < this.min.y );

	}

	/**
	 * Returns the center point of this box.
	 *
	 * @param {Vector2} target - The target vector that is used to store the method's result.
	 * @return {Vector2} The center point.
	 * @requires !Number.isNaN( this.min.x ) && !Number.isNaN( this.min.y )
	 * @requires !Number.isNaN( this.max.x ) && !Number.isNaN( this.max.y )
	 * @ensures result === target
	 * @ensures Object.is( result.x, ( old( this.max.x ) < old( this.min.x ) || old( this.max.y ) < old( this.min.y ) ) ? 0 : ( old( this.min.x ) + old( this.max.x ) ) * 0.5 )
	 * @ensures Object.is( result.y, ( old( this.max.x ) < old( this.min.x ) || old( this.max.y ) < old( this.min.y ) ) ? 0 : ( old( this.min.y ) + old( this.max.y ) ) * 0.5 )
	 */
	getCenter( target ) {

		return this.isEmpty() ? target.set( 0, 0 ) : target.addVectors( this.min, this.max ).multiplyScalar( 0.5 );

	}

	/**
	 * Returns the dimensions of this box.
	 *
	 * @param {Vector2} target - The target vector that is used to store the method's result.
	 * @return {Vector2} The size.
	 * @requires !Number.isNaN( this.min.x ) && !Number.isNaN( this.min.y )
	 * @requires !Number.isNaN( this.max.x ) && !Number.isNaN( this.max.y )
	 * @ensures result === target
	 * @ensures Object.is( result.x, ( old( this.max.x ) < old( this.min.x ) || old( this.max.y ) < old( this.min.y ) ) ? 0 : old( this.max.x ) - old( this.min.x ) )
	 * @ensures Object.is( result.y, ( old( this.max.x ) < old( this.min.x ) || old( this.max.y ) < old( this.min.y ) ) ? 0 : old( this.max.y ) - old( this.min.y ) )
	 */
	getSize( target ) {

		return this.isEmpty() ? target.set( 0, 0 ) : target.subVectors( this.max, this.min );

	}

	/**
	 * Expands the boundaries of this box to include the given point.
	 *
	 * @param {Vector2} point - The point that should be included by the bounding box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, Math.min( old( this.min.x ), old( point.x ) ) )
	 * @ensures Object.is( this.min.y, Math.min( old( this.min.y ), old( point.y ) ) )
	 * @ensures Object.is( this.max.x, Math.max( old( this.max.x ), old( point.x ) ) )
	 * @ensures Object.is( this.max.y, Math.max( old( this.max.y ), old( point.y ) ) )
	 */
	expandByPoint( point ) {

		this.min.min( point );
		this.max.max( point );

		return this;

	}

	/**
	 * Expands this box equilaterally by the given vector. The width of this
	 * box will be expanded by the x component of the vector in both
	 * directions. The height of this box will be expanded by the y component of
	 * the vector in both directions.
	 *
	 * @param {Vector2} vector - The vector that should expand the bounding box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( this.min.x ) - old( vector.x ) )
	 * @ensures Object.is( this.min.y, old( this.min.y ) - old( vector.y ) )
	 * @ensures Object.is( this.max.x, old( this.max.x ) + old( vector.x ) )
	 * @ensures Object.is( this.max.y, old( this.max.y ) + old( vector.y ) )
	 */
	expandByVector( vector ) {

		const x = vector.x, y = vector.y;

		this.min.sub( vector );
		this.max.set( this.max.x + x, this.max.y + y );

		return this;

	}

	/**
	 * Expands each dimension of the box by the given scalar. If negative, the
	 * dimensions of the box will be contracted.
	 *
	 * @param {float64} scalar - The scalar value that should expand the bounding box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( this.min.x ) - scalar )
	 * @ensures Object.is( this.min.y, old( this.min.y ) - scalar )
	 * @ensures Object.is( this.max.x, old( this.max.x ) + scalar )
	 * @ensures Object.is( this.max.y, old( this.max.y ) + scalar )
	 */
	expandByScalar( scalar ) {

		this.min.addScalar( - scalar );
		this.max.addScalar( scalar );

		return this;

	}

	/**
	 * Returns `true` if the given point lies within or on the boundaries of this box.
	 *
	 * @param {Vector2} point - The point to test.
	 * @return {boolean} Whether the bounding box contains the given point or not.
	 * @ensures result === ( this.min.x <= point.x && point.x <= this.max.x && this.min.y <= point.y && point.y <= this.max.y )
	 */
	containsPoint( point ) {

		return point.x >= this.min.x && point.x <= this.max.x &&
			point.y >= this.min.y && point.y <= this.max.y;

	}

	/**
	 * Returns `true` if this bounding box includes the entirety of the given bounding box.
	 * If this box and the given one are identical, this function also returns `true`.
	 *
	 * @param {Box2} box - The bounding box to test.
	 * @return {boolean} Whether the bounding box contains the given bounding box or not.
	 * @ensures result === ( box.min.x >= this.min.x && box.max.x <= this.max.x && box.min.y >= this.min.y && box.max.y <= this.max.y )
	 */
	containsBox( box ) {

		return this.min.x <= box.min.x && box.max.x <= this.max.x &&
			this.min.y <= box.min.y && box.max.y <= this.max.y;

	}

	/**
	 * Returns a point as a proportion of this box's width and height.
	 *
	 * @param {Vector2} point - A point in 2D space.
	 * @param {Vector2} target - The target vector that is used to store the method's result.
	 * @return {Vector2} A point as a proportion of this box's width and height.
	 * @ensures result === target
	 * @ensures Object.is( target.x, ( old( point.x ) - old( this.min.x ) ) / ( old( this.max.x ) - old( this.min.x ) ) )
	 * @ensures Object.is( target.y, ( old( point.y ) - old( this.min.y ) ) / ( old( this.max.y ) - old( this.min.y ) ) )
	 */
	getParameter( point, target ) {

		// This can potentially have a divide by zero if the box
		// has a size dimension of 0.

		return target.set(
			( point.x - this.min.x ) / ( this.max.x - this.min.x ),
			( point.y - this.min.y ) / ( this.max.y - this.min.y )
		);

	}

	/**
	 * Returns `true` if the given bounding box intersects with this bounding box.
	 *
	 * @param {Box2} box - The bounding box to test.
	 * @return {boolean} Whether the given bounding box intersects with this bounding box.
	 * @requires this.min.x <= this.max.x && this.min.y <= this.max.y
	 * @requires box.min.x <= box.max.x && box.min.y <= box.max.y
	 * @ensures result === !( this.max.x < box.min.x || box.max.x < this.min.x || this.max.y < box.min.y || box.max.y < this.min.y )
	 */
	intersectsBox( box ) {

		// using 4 splitting planes to rule out intersections

		return box.max.x >= this.min.x && box.min.x <= this.max.x &&
			box.max.y >= this.min.y && box.min.y <= this.max.y;

	}

	/**
	 * Clamps the given point within the bounds of this box.
	 *
	 * @param {Vector2} point - The point to clamp.
	 * @param {Vector2} target - The target vector that is used to store the method's result.
	 * @return {Vector2} The clamped point.
	 * @requires ! Number.isNaN( point.x ) && this.min.x <= this.max.x
	 * @requires ! Number.isNaN( point.y ) && this.min.y <= this.max.y
	 * @ensures result === target
	 * @ensures Object.is( target.x, Math.max( old( this.min.x ), Math.min( old( this.max.x ), old( point.x ) ) ) )
	 * @ensures Object.is( target.y, Math.max( old( this.min.y ), Math.min( old( this.max.y ), old( point.y ) ) ) )
	 * @ensures old( this.min.x ) <= target.x && target.x <= old( this.max.x )
	 * @ensures implies( old( this.min.x ) <= old( point.x ) && old( point.x ) <= old( this.max.x ), target.x === old( point.x ) )
	 * @ensures old( this.min.y ) <= target.y && target.y <= old( this.max.y )
	 * @ensures implies( old( this.min.y ) <= old( point.y ) && old( point.y ) <= old( this.max.y ), target.y === old( point.y ) )
	 */
	clampPoint( point, target ) {

		return target.set(
			clamp( point.x, this.min.x, this.max.x ),
			clamp( point.y, this.min.y, this.max.y )
		);

	}

	/**
	 * Returns the euclidean distance from any edge of this box to the specified point. If
	 * the given point lies inside of this box, the distance will be `0`.
	 *
	 * @param {Vector2} point - The point to compute the distance to.
	 * @return {float64} The euclidean distance.
	 * @requires Number.isFinite( this.min.x ) && Number.isFinite( this.min.y )
	 * @requires Number.isFinite( this.max.x ) && Number.isFinite( this.max.y )
	 * @requires Number.isFinite( point.x ) && Number.isFinite( point.y )
	 * @requires this.min.x <= this.max.x && this.min.y <= this.max.y
	 * @ensures result >= 0
	 * @ensures Object.is( result, Math.sqrt( ( Math.max( this.min.x, Math.min( this.max.x, point.x ) ) - point.x ) * ( Math.max( this.min.x, Math.min( this.max.x, point.x ) ) - point.x ) + ( Math.max( this.min.y, Math.min( this.max.y, point.y ) ) - point.y ) * ( Math.max( this.min.y, Math.min( this.max.y, point.y ) ) - point.y ) ) )
	 */
	distanceToPoint( point ) {

		return this.clampPoint( point, _vector ).distanceTo( point );

	}

	/**
	 * Computes the intersection of this bounding box and the given one, setting the upper
	 * bound of this box to the lesser of the two boxes' upper bounds and the
	 * lower bound of this box to the greater of the two boxes' lower bounds. If
	 * there's no overlap, makes this box empty.
	 *
	 * @param {Box2} box - The bounding box to intersect with.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @requires !Number.isNaN( this.min.x ) && !Number.isNaN( this.min.y )
	 * @requires !Number.isNaN( box.min.x ) && !Number.isNaN( box.min.y )
	 * @requires !Number.isNaN( this.max.x ) && !Number.isNaN( this.max.y )
	 * @requires !Number.isNaN( box.max.x ) && !Number.isNaN( box.max.y )
	 * @snapshot minX = Math.max( this.min.x, box.min.x )
	 * @snapshot minY = Math.max( this.min.y, box.min.y )
	 * @snapshot maxX = Math.min( this.max.x, box.max.x )
	 * @snapshot maxY = Math.min( this.max.y, box.max.y )
	 * @snapshot empty = maxX < minX || maxY < minY
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, empty ? Infinity : minX )
	 * @ensures Object.is( this.min.y, empty ? Infinity : minY )
	 * @ensures Object.is( this.max.x, empty ? - Infinity : maxX )
	 * @ensures Object.is( this.max.y, empty ? - Infinity : maxY )
	 */
	intersect( box ) {

		const x = box.max.x, y = box.max.y;

		this.min.max( box.min );
		this.max.set( Math.min( this.max.x, x ), Math.min( this.max.y, y ) );

		if ( this.isEmpty() ) this.makeEmpty();

		return this;

	}

	/**
	 * Computes the union of this box and another and the given one, setting the upper
	 * bound of this box to the greater of the two boxes' upper bounds and the
	 * lower bound of this box to the lesser of the two boxes' lower bounds.
	 *
	 * @param {Box2} box - The bounding box that will be unioned with this instance.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, Math.min( old( this.min.x ), old( box.min.x ) ) )
	 * @ensures Object.is( this.min.y, Math.min( old( this.min.y ), old( box.min.y ) ) )
	 * @ensures Object.is( this.max.x, Math.max( old( this.max.x ), old( box.max.x ) ) )
	 * @ensures Object.is( this.max.y, Math.max( old( this.max.y ), old( box.max.y ) ) )
	 */
	union( box ) {

		const x = box.max.x, y = box.max.y;

		this.min.min( box.min );
		this.max.set( Math.max( this.max.x, x ), Math.max( this.max.y, y ) );

		return this;

	}

	/**
	 * Adds the given offset to both the upper and lower bounds of this bounding box,
	 * effectively moving it in 2D space.
	 *
	 * @param {Vector2} offset - The offset that should be used to translate the bounding box.
	 * @return {Box2} A reference to this bounding box.
	 * @requires this.min !== this.max
	 * @ensures result === this
	 * @ensures Object.is( this.min.x, old( this.min.x ) + old( offset.x ) )
	 * @ensures Object.is( this.min.y, old( this.min.y ) + old( offset.y ) )
	 * @ensures Object.is( this.max.x, old( this.max.x ) + old( offset.x ) )
	 * @ensures Object.is( this.max.y, old( this.max.y ) + old( offset.y ) )
	 */
	translate( offset ) {

		const x = offset.x, y = offset.y;

		this.min.add( offset );
		this.max.set( this.max.x + x, this.max.y + y );

		return this;

	}

	/**
	 * Returns `true` if this bounding box is equal with the given one.
	 *
	 * @param {Box2} box - The box to test for equality.
	 * @return {boolean} Whether this bounding box is equal with the given one.
	 * @ensures result === ( this.min.x === box.min.x && this.min.y === box.min.y && this.max.x === box.max.x && this.max.y === box.max.y )
	 */
	equals( box ) {

		return box.min.equals( this.min ) && box.max.equals( this.max );

	}

}

export { Box2 };
