import { LightShadow } from './LightShadow.js';
import { OrthographicCamera } from '../cameras/OrthographicCamera.js';

/**
 * Represents the shadow configuration of directional lights.
 *
 * @augments LightShadow
 */
class DirectionalLightShadow extends LightShadow {

	/**
	 * Constructs a new directional light shadow.
	 */
	constructor() {

		super( new OrthographicCamera( - 5, 5, 5, - 5, 0.5, 500 ) );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isDirectionalLightShadow = true;

		/**
		 * Enables shadow pancaking when greater than `0`: shadow casters between the light
		 * and the near plane of the shadow camera are flattened onto the near plane instead
		 * of being clipped, so `camera.near` can tightly enclose the shadow receivers.
		 *
		 * Shadows that fit their camera automatically (e.g. `SunLightShadow`) keep this
		 * distance, in world units, between the receivers and the near plane.
		 *
		 * Only supported with `WebGPURenderer`. Without hardware depth clamping
		 * (`depth-clip-control` in WebGPU, `EXT_depth_clamp` in WebGL), the vertices are
		 * clamped instead, which is less precise for large triangles crossing the near
		 * plane and not supported with `VSMShadowMap`.
		 *
		 * @type {number}
		 * @default 20
		 */
		this.pancakeSize = 20;

	}

	copy( source ) {

		super.copy( source );

		this.pancakeSize = source.pancakeSize;

		return this;

	}

	toJSON() {

		const object = super.toJSON();

		object.pancakeSize = this.pancakeSize;

		return object;

	}

}

export { DirectionalLightShadow };
