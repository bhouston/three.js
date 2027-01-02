import { EllipseCurve } from './EllipseCurve.js';

/**
 * A curve representing an arc.
 *
 * @augments EllipseCurve
 */
class ArcCurve extends EllipseCurve {

	/**
	 * Constructs a new arc curve.
	 *
	 * @param {float64} [aX=0] - The X center of the ellipse.
	 * @param {float64} [aY=0] - The Y center of the ellipse.
	 * @param {float64} [aRadius=1] - The radius of the arc.
	 * @param {float64} [aStartAngle=0] - The start angle of the curve in radians starting from the positive X axis.
	 * @param {float64} [aEndAngle=Math.PI*2] - The end angle of the curve in radians starting from the positive X axis.
	 * @param {boolean} [aClockwise=false] - Whether the ellipse is drawn clockwise or not.
	 */
	constructor( aX, aY, aRadius, aStartAngle, aEndAngle, aClockwise ) {

		super( aX, aY, aRadius, aRadius, aStartAngle, aEndAngle, aClockwise );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isArcCurve = true;

		this.type = 'ArcCurve';

	}

}

export { ArcCurve };
