// A metal sphere under a lamp and an environment. It starts rough, as the first picture of the short, then goes through
// the three places of its slider: 0.1, 0.4 and 0.7, at the seconds the diagram moves the knob (LEAD after the start of the clip).

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const LEAD = 1.4, STEPS = [[ 0, 0.1 ], [ 0.6, 0.4 ], [ 1.2, 0.7 ]], FIRST = 0.7, EASE = 0.3;

const ease = ( p ) => p < 0.5 ? 2 * p * p : 1 - 2 * ( 1 - p ) ** 2; // power2.inOut, as the knob

function roughnessAt( t ) {

	let value = FIRST;

	for ( const [ at, to ] of STEPS ) value += ( to - value ) * ease( Math.min( 1, Math.max( 0, ( t - LEAD - at ) / EASE ) ) );

	return value;

}

export default async function ( { THREE, renderer, width, height, theme } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 20, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 6.4 );

	const studio = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	studio.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = studio;
	scene.environmentIntensity = 0.45;
	renderer.toneMapping = THREE.NeutralToneMapping;

	const lamp = new THREE.DirectionalLight( 0xffffff, 9 );
	lamp.position.set( - 2, 3, 4 );
	scene.add( lamp );

	const material = new THREE.MeshStandardMaterial( { color: theme.sun, metalness: 1 } );
	scene.add( new THREE.Mesh( new THREE.SphereGeometry( 1, 128, 64 ), material ) );

	return { scene, camera, update( t ) {

		material.roughness = roughnessAt( t );
		scene.environmentRotation.y = 0.6 + t * 0.35;

	} };

}
