import { CubeTexture, HalfFloatType, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three/webgpu';
import { Fn, instancedArray, mrt, normalView, pass, vec3 } from 'three/tsl';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';
import { SplitRadianceCascades } from '../../../../examples/jsm/lighting/SplitRadianceCascades.js';
import { VoxelClipmap } from '../../../../examples/jsm/lighting/VoxelClipmap.js';

export default QUnit.module( 'SplitRadianceCascades', () => {

	rawComputeTest( 'An environment added after the first update lights ray misses', {}, async ( { assert, renderer } ) => {

		const scene = new Scene();
		const camera = new PerspectiveCamera();
		const prePass = pass( scene, camera, { type: HalfFloatType } );
		prePass.setMRT( mrt( { output: normalView } ) );

		const clipmap = new VoxelClipmap();
		const cascades = new SplitRadianceCascades( clipmap, prePass.getTextureNode( 'depth' ), prePass.getTextureNode(), camera );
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

			clipmap.update( renderer, scene, camera );
			cascades.update( renderer );
			cascades.environment = environment;
			clipmap.update( renderer, scene, camera );
			cascades.update( renderer );

			renderer.compute( read );
			assert.ok( new Float32Array( await renderer.getArrayBufferAsync( value.value ) )[ 0 ] > 0, 'The environment lights the plane' );

		} finally {

			read.dispose();
			value.value.dispose();
			cascades.dispose();
			prePass.dispose();
			clipmap.dispose();
			environment.dispose();
			plane.geometry.dispose();
			plane.material.dispose();

		}

	} );

} );
