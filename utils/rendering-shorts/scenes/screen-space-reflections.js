// Glowing shapes on a wet floor, with the screen-space reflections of SSRNode (the chain of webgpu_postprocessing_ssr_mirror).
// `create( 'hook' )` turns slowly with the reflections on, `'wipe'` wipes them on from the left, `'end'` turns back to the first frame of the hook.

import { pass, mrt, normalView, metalness, roughness, velocity, velocityViewZ, screenUV, sample, packNormalToOctahedral, unpackOctahedralToNormal, vec2, vec3, vec4, uniform, mix, step, builtinIndirectSpecularContext } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BOX_COLOR = '#ff8a3d', BALL_COLOR = '#9d7bff'; // the colours of the diagram
const TURN = 0.06; // radians per second: slow, and the faces of the boxes stay well in view, since screen space cannot reflect a face seen edge-on

export const create = ( mode ) => async function ( { THREE, renderer, width, height, theme, duration } ) {

	const scene = new THREE.Scene();
	scene.background = new THREE.Color( theme.ground );

	const camera = new THREE.PerspectiveCamera( 32, width / height, 0.1, 50 );

	const pmrem = new THREE.PMREMGenerator( renderer );
	scene.environment = pmrem.fromScene( new RoomEnvironment(), 0.04 ).texture;
	scene.environmentIntensity = 0.3;
	scene.environmentRotation.y = 2.2;
	pmrem.dispose();
	renderer.toneMapping = THREE.NeutralToneMapping;

	const light = new THREE.DirectionalLight( 0xffffff, 2.5 );
	light.position.set( 2, 5, 3 );
	scene.add( light );

	// the wet floor
	const floor = new THREE.Mesh( new THREE.PlaneGeometry( 40, 40 ), new THREE.MeshStandardMaterial( { color: 0x8c93a8, metalness: 1, roughness: 0.12 } ) );
	floor.rotation.x = - Math.PI / 2;
	scene.add( floor );

	// what it reflects
	const glow = ( color, intensity = 0.9 ) => new THREE.MeshStandardMaterial( { color, emissive: color, emissiveIntensity: intensity, roughness: 0.6 } );
	const add = ( geometry, material, x, y, z ) => {

		const mesh = new THREE.Mesh( geometry, material );
		mesh.position.set( x, y, z );
		scene.add( mesh );
		return mesh;

	};

	add( new THREE.BoxGeometry( 0.9, 1.1, 0.9 ), glow( BOX_COLOR, 0.55 ), 1.25, 0.55, 0.1 ).rotation.y = 0.5;
	add( new THREE.BoxGeometry( 0.85, 0.85, 0.85 ), glow( BALL_COLOR, 0.55 ), - 1.3, 0.425, 0.3 ).rotation.y = - 0.45;
	add( new THREE.RingGeometry( 0.85, 1, 96 ), glow( theme.sun, 2 ), 0, 1.02, - 1.5 ); // flat, and upright like the rest: screen space only has the sides that face the camera
	add( new THREE.CylinderGeometry( 0.06, 0.06, 1.7, 16 ), glow( theme.bounce, 2 ), - 2.7, 0.85, - 0.9 );
	add( new THREE.CylinderGeometry( 0.06, 0.06, 1.7, 16 ), glow( theme.good, 2 ), 2.8, 0.85, - 1.1 );
	add( new THREE.CylinderGeometry( 0.06, 0.06, 1.2, 16 ), glow( theme.warn, 2 ), - 0.1, 0.6, - 0.2 );

	// pre-pass -> SSR -> beauty, beside a beauty without it

	const prePass = pass( scene, camera, { samples: 0 } ); // the chain reads single-sampled depth
	prePass.transparent = false;
	prePass.setMRT( mrt( {
		output: packNormalToOctahedral( normalView ),
		metalrough: vec2( metalness, roughness ),
		velocity: vec3( velocity, velocityViewZ )
	} ) );

	const prePassNormal = prePass.getTextureNode(), prePassDepth = prePass.getTextureNode( 'depth' ), prePassMetalRough = prePass.getTextureNode( 'metalrough' );

	const normalTexture = prePass.getTexture( 'output' );
	normalTexture.format = THREE.RGFormat;
	normalTexture.minFilter = normalTexture.magFilter = THREE.NearestFilter;

	const metalRoughTexture = prePass.getTexture( 'metalrough' );
	metalRoughTexture.type = THREE.UnsignedByteType;
	metalRoughTexture.format = THREE.RGFormat;

	prePass.getTexture( 'velocity' ).format = THREE.RGBAFormat;

	const sceneNormal = sample( ( uv ) => unpackOctahedralToNormal( prePassNormal.sample( uv ).rg ) );

	const beautyPass = pass( scene, camera, { samples: 0 } ), plainPass = pass( scene, camera, { samples: 0 } );

	const reflection = ssr( reprojectedBeauty( beautyPass, prePass ), prePassDepth, sceneNormal, { camera, metalnessNode: prePassMetalRough.r, binaryRefine: true } );
	reflection.maxDistance.value = 4;
	reflection.thickness.value = 0.03;
	reflection.quality.value = 1;
	reflection.blurQuality = 2;

	beautyPass.contextNode = builtinIndirectSpecularContext( reflection.getBlurredTextureNode( roughness ).sample( screenUV ) );

	// the reflections are on to the left of `split`
	const split = uniform( 2 ), line = step( screenUV.x.sub( split ).abs(), 2 / width );
	const both = mix( mix( plainPass.getTextureNode(), beautyPass.getTextureNode(), step( screenUV.x, split ) ), vec4( 1 ), line );

	const pipeline = new THREE.RenderPipeline( renderer );
	pipeline.outputNode = smaa( both );

	const ease = ( x ) => x * x * ( 3 - 2 * x ), clamp = ( x ) => Math.min( 1, Math.max( 0, x ) );

	return { scene, camera, warmup: 12, update( t ) {

		// the end stops where the hook starts
		const angle = - 0.1 + TURN * ( mode === 'end' ? t - duration : t );

		camera.position.set( Math.sin( angle ) * 7.2, 2.1, Math.cos( angle ) * 7.2 );
		camera.lookAt( 0, 0.05, 0 );

		if ( mode === 'wipe' ) split.value = - 0.01 + 1.02 * ease( clamp( ( t - 0.5 ) / ( duration - 1.3 ) ) );

	}, render() {

		pipeline.render();

	} };

};

export default create( 'hook' );
