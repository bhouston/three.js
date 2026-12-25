// A mirror ball, a rough metal ball and a matte knot, lit by nothing but an HDR panorama that turns around them.
// `mode` is 'hook', 'end' (the hook, ending where it starts) or 'wrap' (the panorama is also drawn, as the background).

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export async function build( { THREE, renderer, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( mode === 'wrap' ? 40 : 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0.5, mode === 'wrap' ? 6 : 11 );
	camera.lookAt( 0, 0, 0 );

	const panorama = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/spruit_sunrise_1k.hdr' );
	panorama.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = panorama;
	if ( mode === 'wrap' ) scene.background = panorama;

	renderer.toneMapping = THREE.NeutralToneMapping;

	const ball = new THREE.SphereGeometry( 0.78, 96, 48 );
	const meshes = [
		new THREE.Mesh( ball, new THREE.MeshStandardMaterial( { color: 0xffffff, metalness: 1, roughness: 0 } ) ),
		new THREE.Mesh( new THREE.TorusKnotGeometry( 0.5, 0.2, 200, 32 ), new THREE.MeshStandardMaterial( { color: 0xf2f2f2, metalness: 0, roughness: 1 } ) ),
		new THREE.Mesh( ball, new THREE.MeshStandardMaterial( { color: theme.sun, metalness: 1, roughness: 0.45 } ) ),
	];

	meshes.forEach( ( mesh, i ) => scene.add( mesh.translateX( ( i - 1 ) * 1.8 ) ) );

	return { scene, camera, update( t ) {

		const s = mode === 'end' ? t - duration : t;
		scene.environmentRotation.y = scene.backgroundRotation.y = 2.2 + s * 0.7;
		meshes[ 1 ].rotation.set( 0.3, s * 0.5, 0 );

	} };

}

export default ( options ) => build( options, 'hook' );
