import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, RendererUtils, Scene } from 'three/webgpu';
import { Fn, instancedArray, vec3 } from 'three/tsl';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';
import { SplitRadianceCascades } from '../../../../examples/jsm/lighting/SplitRadianceCascades.js';

export default QUnit.module( 'SplitRadianceCascades', () => {

	rawComputeTest( 'Gather respects the camera view, clears old hits and restores renderer state', {}, async ( { assert, renderer } ) => {

		assert.timeout( 30000 );

		const cascades = new SplitRadianceCascades();
		const scene = new Scene();
		const room = new Mesh( new BoxGeometry( 4, 4, 4 ), new MeshBasicMaterial( { side: DoubleSide } ) );
		const camera = new PerspectiveCamera( 45, 2, 0.1, 100 );
		camera.setViewOffset( 128, 64, 64, 0, 64, 64 );
		const view = { ...camera.view };
		room.layers.set( 2 );
		camera.layers.set( 2 );
		cascades.clipmap.layers.set( 2 );
		scene.add( room );

		const state = RendererUtils.saveRendererState( renderer );
		const read = async probes => new Uint32Array( await renderer.getArrayBufferAsync( probes._pointAttribute ) );

		try {

			renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = false;
			renderer.setRenderTarget( null, 3, 2 );
			cascades.update( renderer, scene, camera );

			const distance = instancedArray( 1, 'float' );
			const getHit = async direction => {

				const shade = cascades._createShade();
				const trace = Fn( () => {

					const axis = vec3( ...direction );
					const hit = shade( vec3( 0 ), axis, axis, { record: () => {}, load: cascades._secondary._load } );
					distance.element( 0 ).assign( hit.distance );

				} )().compute( 1 );

				renderer.compute( trace );
				trace.dispose();
				return new Float32Array( await renderer.getArrayBufferAsync( distance.value ) )[ 0 ];

			};

			const isWall = hit => hit > 1.5 && hit < 2.25;
			assert.ok( isWall( await getHit( [ 0, 0, 1 ] ) ), 'Axis-aligned ray reaches the wall' );

			const points = await read( cascades._primary );
			assert.ok( points[ 3 ] !== 0, 'Visible room supplies ray origins' );
			assert.ok( Math.abs( new Float32Array( points.buffer )[ 0 ] ) < 1e-4, 'Right-hand subview starts at the center' );
			assert.deepEqual( camera.view, view );
			assert.strictEqual( camera.layers.mask, 4 );
			assert.strictEqual( renderer.getActiveCubeFace(), 3 );
			assert.strictEqual( renderer.getActiveMipmapLevel(), 2 );
			assert.false( renderer.autoClear || renderer.autoClearColor || renderer.autoClearDepth );

			assert.ok( ( await read( cascades._secondary ) ).some( value => value !== 0 ), 'Room supplies bounce hits' );
			room.visible = false;
			cascades.update( renderer, scene, camera );
			assert.ok( ( await read( cascades._primary ) ).every( value => value === 0 ), 'Gather clears empty pixels' );
			assert.ok( ( await read( cascades._secondary ) ).every( value => value === 0 ), 'Empty pixels leave no bounce hits' );

			room.visible = true;
			camera.position.x = - 5; // the far wall enters the finest level again
			cascades.update( renderer, scene, camera );
			camera.position.x = 0;
			cascades.update( renderer, scene, camera );
			assert.ok( isWall( await getHit( [ 1, 0, 0 ] ) ), 'Voxels that enter the clipmap stop rays' );
			distance.value.dispose();

			camera.position.x = 128; // one full period of the packed coordinates
			cascades.update( renderer, scene, camera );
			const probes = cascades._primary;
			const [ free ] = new Uint32Array( await renderer.getArrayBufferAsync( probes._stateAttribute, null, 4, 4 ) );
			assert.strictEqual( free - 0x80000000, probes.capacities[ 0 ], 'Camera cut releases old probes' );

		} finally {

			RendererUtils.restoreRendererState( renderer, state );
			cascades.dispose();
			room.geometry.dispose();
			room.material.dispose();

		}

	} );

} );
