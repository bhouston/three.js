import { LightShadow } from './LightShadow.js';
import { PerspectiveCamera } from '../cameras/PerspectiveCamera.js';
import { Vector3 } from '../math/Vector3.js';

const _scale = /*@__PURE__*/ new Vector3();

/**
 * Represents the shadow configuration of rect area lights. Only supported with `WebGPURenderer`.
 *
 * The shadow map is rendered from the center of the light. Surfaces outside the field of
 * view of the shadow camera are not shadowed.
 *
 * @augments LightShadow
 */
class RectAreaLightShadow extends LightShadow {

	/**
	 * Constructs a new rect area light shadow.
	 */
	constructor() {

		super( new PerspectiveCamera( 120, 1, 0.5, 500 ) );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isRectAreaLightShadow = true;

	}

	updateMatrices( light ) {

		const camera = this.camera;

		// the light emits along its negative z axis, like the camera looks
		light.matrixWorld.decompose( camera.position, camera.quaternion, _scale );
		camera.updateMatrixWorld();

		this._updateMatrix( camera, this.matrix, this._frustum );

	}

}

export { RectAreaLightShadow };
