// A sphere of the base colour of the short, gold, turning under an environment while its metalness follows the slider
// of the first seconds: one, zero, a half, one. `ball` is the scene for any course of the metalness.

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const BASE = [ 1, 0.766, 0.336 ], ROUGHNESS = 0.28, TURN = 0.3;

export const ease = ( p ) => p < 0.5 ? 2 * p * p : 1 - 2 * ( 1 - p ) ** 2; // power2.inOut, as the knob

// The value that starts at `first` and eases to each `[ second, value ]` of `steps` in `length` seconds.
export function course( first, steps, length ) {

	return ( t ) => steps.reduce( ( value, [ at, to ] ) => value + ( to - value ) * ease( Math.min( 1, Math.max( 0, ( t - at ) / length ) ) ), first );

}

// `metalnessAt( t )` is the metalness, and `turnAt( t )` the seconds the environment has turned for.
export async function ball( { THREE, renderer }, metalnessAt, turnAt ) {

	const studio = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	studio.mapping = THREE.EquirectangularReflectionMapping;

	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera( - 1.06, 1.06, 1.06, - 1.06, 0.1, 20 );
	camera.position.set( 0, 0, 5 );

	scene.environment = studio;
	renderer.toneMapping = THREE.NeutralToneMapping;

	const lamp = new THREE.DirectionalLight( 0xffffff, 3 );
	lamp.position.set( - 2.2, 2.6, 2.2 );
	scene.add( lamp );

	const material = new THREE.MeshStandardMaterial( { color: new THREE.Color().setRGB( ...BASE ), roughness: ROUGHNESS } );
	scene.add( new THREE.Mesh( new THREE.SphereGeometry( 1, 128, 64 ), material ) );

	return { scene, camera, update( t ) {

		material.metalness = metalnessAt( t );
		scene.environmentRotation.y = turnAt( t ) * TURN;

	} };

}

export default ( context ) => ball( context, course( 1, [[ 0.5, 0 ], [ 1, 0.5 ], [ 1.5, 1 ]], 0.25 ), ( t ) => t );
