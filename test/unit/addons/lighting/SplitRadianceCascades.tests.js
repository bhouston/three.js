import { CubeTexture, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three/webgpu';
import { Fn, instancedArray, vec3 } from 'three/tsl';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';
import { SplitRadianceCascades } from '../../../../examples/jsm/lighting/SplitRadianceCascades.js';

export default QUnit.module( 'SplitRadianceCascades', () => {

	rawComputeTest( 'An environment added after the first update lights ray misses', {}, async ( { assert, renderer } ) => {

		const cascades = new SplitRadianceCascades();
		const scene = new Scene();
		const camera = new PerspectiveCamera();
		camera.position.z = 1;
		const plane = new Mesh( new PlaneGeometry( 4, 4 ), new MeshBasicMaterial() );
		scene.add( plane );

		const face = document.createElement( 'canvas' );
		face.width = face.height = 1;
		const context = face.getContext( '2d' );
		context.fillStyle = 'white';
		context.fillRect( 0, 0, 1, 1 );
		const environment = new CubeTexture( Array( 6 ).fill( face ) );
		environment.needsUpdate = true;

		const value = instancedArray( 1, 'float' );
		const read = Fn( () => {

			value.element( 0 ).assign( cascades.getIrradiance( vec3( 0 ), vec3( 0, 0, 1 ) ).r );

		} )().compute( 1 );

		try {

			cascades.update( renderer, scene, camera );
			cascades.environment = environment;
			cascades.update( renderer, scene, camera );

			renderer.compute( read );
			assert.ok( new Float32Array( await renderer.getArrayBufferAsync( value.value ) )[ 0 ] > 0, 'The environment lights the plane' );

		} finally {

			read.dispose();
			value.value.dispose();
			cascades.dispose();
			environment.dispose();
			plane.geometry.dispose();
			plane.material.dispose();

		}

	} );

} );
