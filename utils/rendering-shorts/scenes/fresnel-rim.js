// A smooth sphere of the index of refraction of water, dark inside, under a bright overcast sky that turns. Its middle is seen
// straight on and reflects two percent; its rim is seen at grazing angles and reflects nearly everything.

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const IOR = 1.333, FIT = 330 / 320; // the half-height of the view over the radius of the sphere, as the ball of the diagram in its clip

export default async function ( { THREE, renderer, width, height } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera( - FIT * width / height, FIT * width / height, FIT, - FIT, 0.1, 20 );
	camera.position.set( 0, 0, 5 );

	const sky = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/752-hdri-skies-com_1k.hdr' );
	sky.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = sky;
	scene.environmentIntensity = 5;
	renderer.toneMapping = THREE.NeutralToneMapping;

	scene.add( new THREE.Mesh( new THREE.SphereGeometry( 1, 128, 64 ), new THREE.MeshPhysicalMaterial( { color: new THREE.Color().setRGB( 0.004, 0.012, 0.03 ), roughness: 0.1, metalness: 0, ior: IOR } ) ) );

	return { scene, camera, update( t ) {

		scene.environmentRotation.y = t * 0.5;

	} };

}
