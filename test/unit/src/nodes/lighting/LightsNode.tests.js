import {
	BoxGeometry, DirectionalLight, Mesh, MeshStandardNodeMaterial, PerspectiveCamera,
	PhysicalLightingModel, PlaneGeometry, PointLight, RenderTarget, Scene
} from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'LightsNode', () => {

			QUnit.test( 'Custom lighting models receive each light in direct()', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available in this environment.' );
					return;

				}

				const lights = [];

				class CustomLightingModel extends PhysicalLightingModel {

					direct( input, builder ) {

						lights.push( input.lightNode.light );
						super.direct( input, builder );

					}

				}

				class CustomMaterial extends MeshStandardNodeMaterial {

					setupLightingModel() {

						return new CustomLightingModel();

					}

				}

				const material = new CustomMaterial();
				const geometry = new PlaneGeometry();
				const scene = new Scene();
				const camera = new PerspectiveCamera();
				camera.position.z = 2;

				const a = new PointLight();
				const b = new PointLight();
				scene.add( a, b, new Mesh( geometry, material ) );

				try {

					await renderer.compileAsync( scene, camera );
					assert.deepEqual( lights, [ a, b ] );

				} finally {

					geometry.dispose();
					material.dispose();

				}

			} );

			QUnit.test( 'Only the shadowed light is occluded in a mixed group', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const camera = new PerspectiveCamera();
				camera.position.z = 5;

				const material = new MeshStandardNodeMaterial();
				const floor = new Mesh( new PlaneGeometry( 4, 4 ), material );
				floor.receiveShadow = true;

				const box = new Mesh( new BoxGeometry(), material );
				box.position.set( 1, 0, 1 );
				box.castShadow = true;

				const red = new DirectionalLight( 0xff0000 );
				red.position.set( 4, 0, 4 );
				red.castShadow = true;
				const blue = new DirectionalLight( 0x0000ff );
				blue.position.set( - 4, 0, 4 );
				scene.add( floor, box, red, blue );

				const target = new RenderTarget( 32, 32 );
				const previousTarget = renderer.getRenderTarget();
				const shadows = renderer.shadowMap.enabled;

				try {

					renderer.shadowMap.enabled = true;
					renderer.setRenderTarget( target );
					renderer.render( scene, camera );

					const pixel = await renderer.readRenderTargetPixelsAsync( target, 16, 16, 1, 1 );
					assert.true( pixel[ 0 ] < 5 && pixel[ 2 ] > 30, 'Only blue reaches the center' );

					red.castShadow = false;
					renderer.render( scene, camera );

					const lit = await renderer.readRenderTargetPixelsAsync( target, 16, 16, 1, 1 );
					assert.true( lit[ 0 ] > 30 && lit[ 2 ] > 30, 'Both lights reach the center after disabling shadows' );

				} finally {

					renderer.setRenderTarget( previousTarget );
					renderer.shadowMap.enabled = shadows;
					red.dispose();
					floor.geometry.dispose();
					box.geometry.dispose();
					material.dispose();
					target.dispose();

				}

			} );

		} );

	} );

} );
