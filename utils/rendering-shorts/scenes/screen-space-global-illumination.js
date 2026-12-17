// A room with a red wall, lit by one lamp, with the screen-space global illumination of SSGINode (the chain of webgpu_postprocessing_ssgi).
// `create( 'hook' )` turns slowly with the bounced light on, `'wipe'` wipes it on from the left, `'end'` turns back to the first frame of the hook.

import { pass, mrt, normalView, velocity, velocityViewZ, vec3, vec4, packNormalToRGB, unpackRGBToNormal, sample, screenUV, rtt, uniform, mix, step, builtinIndirectDiffuseContext } from 'three/tsl';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';

const RED = '#ff4a42'; // the wall of the diagram
const TURN = 0.035; // radians per second

export const create = ( mode ) => async function ( { THREE, renderer, width, height, theme, duration } ) {

	const scene = new THREE.Scene();
	scene.background = new THREE.Color( theme.ground );

	const camera = new THREE.PerspectiveCamera( 40, width / height, 0.1, 100 );

	renderer.shadowMap.enabled = true;
	renderer.toneMapping = THREE.NeutralToneMapping;

	// the room

	const white = new THREE.MeshPhysicalMaterial( { color: '#ffffff' } );
	const add = ( geometry, material, position, rotation = [ 0, 0, 0 ], cast = false ) => {

		const mesh = new THREE.Mesh( geometry, material );
		mesh.position.set( ...position );
		mesh.rotation.set( ...rotation );
		mesh.castShadow = cast;
		mesh.receiveShadow = true;
		scene.add( mesh );

	};

	add( new THREE.PlaneGeometry( 20, 15 ), new THREE.MeshPhysicalMaterial( { color: RED } ), [ - 10, 7.5, 0 ], [ 0, Math.PI / 2, 0 ] );
	add( new THREE.PlaneGeometry( 20, 15 ), new THREE.MeshPhysicalMaterial( { color: theme.bounce } ), [ 10, 7.5, 0 ], [ 0, - Math.PI / 2, 0 ] );
	add( new THREE.PlaneGeometry( 20, 20 ), white, [ 0, 0, 0 ], [ - Math.PI / 2, 0, 0 ] );
	add( new THREE.PlaneGeometry( 20, 15 ), white, [ 0, 7.5, - 10 ] );
	add( new THREE.PlaneGeometry( 20, 20 ), white, [ 0, 15, 0 ], [ Math.PI / 2, 0, 0 ] );
	add( new THREE.BoxGeometry( 5, 9, 5 ), white, [ - 3.5, 4.5, - 2.5 ], [ 0, Math.PI / 4, 0 ], true );
	add( new THREE.BoxGeometry( 4.5, 4.5, 4.5 ), white, [ 4, 2.25, 3 ], [ 0, - 0.3, 0 ], true );

	const lamp = new THREE.Mesh( new THREE.CylinderGeometry( 2.5, 2.5, 0.6, 64 ), new THREE.MeshBasicMaterial( { color: theme.sun } ) );
	lamp.position.y = 15;
	scene.add( lamp );

	const light = new THREE.PointLight( '#fff4e0', 190, 100 );
	light.position.set( 0, 13, 0 );
	light.castShadow = true;
	light.shadow.mapSize.set( 1024, 1024 );
	scene.add( light );

	scene.add( new THREE.AmbientLight( '#0c0c0c' ) );

	// pre-pass -> SSGI -> beauty -> TRAA, beside a beauty with direct light only

	const prePass = pass( scene, camera, { type: THREE.UnsignedByteType, samples: 0 } ); // the chain reads single-sampled depth
	prePass.setMRT( mrt( {
		output: packNormalToRGB( normalView ),
		velocity: vec3( velocity, velocityViewZ )
	} ) );

	const passDepth = prePass.getTextureNode( 'depth' ), passNormal = prePass.getTextureNode(), passVelocity = prePass.getTextureNode( 'velocity' );

	prePass.getTexture( 'velocity' ).type = THREE.HalfFloatType;

	const sceneNormal = sample( ( uv ) => unpackRGBToNormal( passNormal.sample( uv ) ) );

	const beautyPass = pass( scene, camera, { samples: 0 } ), plainPass = pass( scene, camera, { samples: 0 } );

	const giPass = ssgi( rtt( reprojectedBeauty( beautyPass, prePass ) ), passDepth, sceneNormal, camera );
	giPass.sliceCount.value = 2;
	giPass.stepCount.value = 12;
	giPass.radius.value = 16;
	giPass.giIntensity.value = 8;

	beautyPass.contextNode = builtinIndirectDiffuseContext( vec4( giPass.getGINode().sample( screenUV ).rgb.mul( Math.PI ), giPass.getAONode().sample( screenUV ).r.oneMinus() ) );

	// the bounced light is on to the left of `split`
	const split = uniform( 2 ), line = step( screenUV.x.sub( split ).abs(), 2 / width );
	const on = traa( beautyPass.getTextureNode(), passDepth, passVelocity, camera ), off = traa( plainPass.getTextureNode(), passDepth, passVelocity, camera );

	const pipeline = new THREE.RenderPipeline( renderer );
	pipeline.outputNode = mix( mix( off, on, step( screenUV.x, split ) ), vec4( 1 ), line );

	const ease = ( x ) => x * x * ( 3 - 2 * x ), clamp = ( x ) => Math.min( 1, Math.max( 0, x ) );

	return { scene, camera, warmup: 40, update( t ) {

		// the end stops where the hook starts
		const angle = - 0.06 + TURN * ( mode === 'end' ? t - duration : t );

		camera.position.set( Math.sin( angle ) * 30.5, 8.5, Math.cos( angle ) * 30.5 );
		camera.lookAt( 0, 7.2, 0 );

		if ( mode === 'wipe' ) split.value = - 0.01 + 1.02 * ease( clamp( ( t - 0.5 ) / ( duration - 1.3 ) ) );

	}, render() {

		pipeline.render();

	} };

};

export default create( 'hook' );
