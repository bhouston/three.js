import { PerspectiveCamera } from 'three';
import { SunLight } from '../../../../examples/jsm/lights/SunLight.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lights', () => {

		QUnit.module( 'SunLightShadow', () => {

			QUnit.test( 'pancakeSize', ( assert ) => {

				const camera = new PerspectiveCamera( 60, 1, 0.5, 1000 );
				camera.updateMatrixWorld();

				// the light points straight down, so light space depth is the world y axis

				const light = new SunLight();
				light.updateMatrixWorld();

				const shadow = light.shadow;
				shadow.camera.far = 100;
				shadow.camera._depthClamp = true; // set by the renderer when pancaking
				shadow.updateMatrices( light, camera );

				const top = 100 * Math.tan( Math.PI / 6 );
				const cascade = shadow.getCamera( 1 );

				assert.closeTo( cascade.position.y - cascade.near, top + shadow.pancakeSize, 1e-3, 'The near plane is placed pancakeSize above the cascade slice' );

				shadow.camera._depthClamp = false;
				shadow.updateMatrices( light, camera );

				assert.closeTo( cascade.position.y - cascade.near, top + 100, 1e-3, 'Without pancaking the near plane is raised by the shadow distance' );

			} );

		} );

	} );

} );
