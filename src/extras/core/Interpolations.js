/**
 * Interpolations contains spline and Bézier functions internally used by concrete curve classes.
 *
 * Bezier Curves formulas obtained from: https://en.wikipedia.org/wiki/B%C3%A9zier_curve
 *
 * @module Interpolations
 */

/**
 * Computes a point on a Catmull-Rom spline.
 *
 * @param {float64} t - The interpolation factor.
 * @param {float64} p0 - The first control point.
 * @param {float64} p1 - The second control point.
 * @param {float64} p2 - The third control point.
 * @param {float64} p3 - The fourth control point.
 * @return {float64} The calculated point on a Catmull-Rom spline.
 * @ensures t !== 0 || Object.is( result, p1 )
 * @ensures t !== 1 || Object.is( result, p2 )
 */
function CatmullRom( t, p0, p1, p2, p3 ) {

	if ( t === 0 ) return p1;
	if ( t === 1 ) return p2;

	const v0 = ( p2 - p0 ) * 0.5;
	const v1 = ( p3 - p1 ) * 0.5;
	const t2 = t * t;
	const t3 = t * t2;
	return ( 2 * p1 - 2 * p2 + v0 + v1 ) * t3 + ( - 3 * p1 + 3 * p2 - 2 * v0 - v1 ) * t2 + v0 * t + p1;

}

//

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, ( 1 - t ) * ( 1 - t ) * p )
 */
function QuadraticBezierP0( t, p ) {

	const k = 1 - t;
	return k * k * p;

}

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, 2 * ( 1 - t ) * t * p )
 */
function QuadraticBezierP1( t, p ) {

	return 2 * ( 1 - t ) * t * p;

}

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, t * t * p )
 */
function QuadraticBezierP2( t, p ) {

	return t * t * p;

}

/**
 * Computes a point on a Quadratic Bezier curve.
 *
 * @param {float64} t - The interpolation factor.
 * @param {float64} p0 - The first control point.
 * @param {float64} p1 - The second control point.
 * @param {float64} p2 - The third control point.
 * @return {float64} The calculated point on a Quadratic Bezier curve.
 * @ensures t !== 0 || Object.is( result, p0 )
 * @ensures t !== 1 || Object.is( result, p2 )
 */
function QuadraticBezier( t, p0, p1, p2 ) {

	if ( t === 0 ) return p0;
	if ( t === 1 ) return p2;

	return QuadraticBezierP0( t, p0 ) + QuadraticBezierP1( t, p1 ) +
		QuadraticBezierP2( t, p2 );

}

//

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, ( 1 - t ) * ( 1 - t ) * ( 1 - t ) * p )
 */
function CubicBezierP0( t, p ) {

	const k = 1 - t;
	return k * k * k * p;

}

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, 3 * ( 1 - t ) * ( 1 - t ) * t * p )
 */
function CubicBezierP1( t, p ) {

	const k = 1 - t;
	return 3 * k * k * t * p;

}

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, 3 * ( 1 - t ) * t * t * p )
 */
function CubicBezierP2( t, p ) {

	return 3 * ( 1 - t ) * t * t * p;

}

/**
 * @param {float64} t
 * @param {float64} p
 * @return {float64}
 * @ensures Object.is( result, t * t * t * p )
 */
function CubicBezierP3( t, p ) {

	return t * t * t * p;

}

/**
 * Computes a point on a Cubic Bezier curve.
 *
 * @param {float64} t - The interpolation factor.
 * @param {float64} p0 - The first control point.
 * @param {float64} p1 - The second control point.
 * @param {float64} p2 - The third control point.
 * @param {float64} p3 - The fourth control point.
 * @return {float64} The calculated point on a Cubic Bezier curve.
 * @ensures t !== 0 || Object.is( result, p0 )
 * @ensures t !== 1 || Object.is( result, p3 )
 */
function CubicBezier( t, p0, p1, p2, p3 ) {

	if ( t === 0 ) return p0;
	if ( t === 1 ) return p3;

	return CubicBezierP0( t, p0 ) + CubicBezierP1( t, p1 ) + CubicBezierP2( t, p2 ) +
		CubicBezierP3( t, p3 );

}

export { CatmullRom, QuadraticBezier, CubicBezier };
