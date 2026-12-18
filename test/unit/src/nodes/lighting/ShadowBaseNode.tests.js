import ShadowBaseNode from '../../../../../src/nodes/lighting/ShadowBaseNode.js';

import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { DirectionalLight } from '../../../../../src/lights/DirectionalLight.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { SpotLight } from '../../../../../src/lights/SpotLight.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'ShadowBaseNode', () => {

			const light = new DirectionalLight();
			light.position.set( 8, 4.5, 4 );
			light.updateMatrixWorld();
			light.target.updateMatrixWorld();
			light.shadow.cullToCamera = true;

			const meshAt = ( position ) => {

				const mesh = new Mesh( new BoxGeometry() );
				mesh.position.copy( position );
				mesh.updateMatrixWorld();
				return mesh;

			};

			QUnit.test( 'getCasterVolume', ( assert ) => {

				const cameras = [ new PerspectiveCamera( 60, 1.5, 0.5, 100 ), new OrthographicCamera( - 15, 15, 10, - 10, 0.5, 100 ) ];

				for ( const camera of cameras ) {

					camera.position.set( 0, 10, 20 );
					camera.lookAt( 0, 0, 0 );
					camera.updateMatrixWorld();

					const volume = new ShadowBaseNode( light ).getCasterVolume( camera );
					const inView = camera.position.clone().addScaledVector( camera.getWorldDirection( new Vector3() ), 10 );
					const upwind = new Vector3( 40, 22.5, 20 );

					assert.ok( volume.intersectsObject( meshAt( inView ) ), `${ camera.type }: in view` );
					assert.ok( volume.intersectsObject( meshAt( inView.clone().add( upwind ) ) ), `${ camera.type }: out of view, toward the light` );

					const downwind = meshAt( inView.clone().sub( upwind ) );

					assert.notOk( volume.intersectsObject( downwind ), `${ camera.type }: out of view, away from the light` );

					downwind.frustumCulled = false;

					assert.ok( volume.intersectsObject( downwind ), `${ camera.type }: frustumCulled = false` );

				}

				const camera = new PerspectiveCamera();

				light.shadow.autoUpdate = false;
				assert.strictEqual( new ShadowBaseNode( light ).getCasterVolume( camera ), null, 'autoUpdate = false' );
				light.shadow.autoUpdate = true;

				const spotLight = new SpotLight();
				spotLight.shadow.cullToCamera = true;
				assert.strictEqual( new ShadowBaseNode( spotLight ).getCasterVolume( camera ), null, 'not a directional light' );

			} );

		} );

	} );

} );
