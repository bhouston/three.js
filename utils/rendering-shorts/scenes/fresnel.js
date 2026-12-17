// A pool under a sky. The camera looks straight down, and the tiles of the bottom show; then it looks up toward the far
// side, and the water mirrors the sky. The water is a smooth dielectric of the index of refraction of water, whose
// reflection is weighted by the Fresnel term of the physical material; the bottom is its diffuse layer (nothing is refracted).

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const IOR = 1.333, DOWN = 84, GRAZE = 5, HOLD = 0.45, TILT = 1.5; // the pitch of the camera below the horizon, in degrees, at both ends

const ease = ( p ) => p < 0.5 ? 2 * p * p : 1 - 2 * ( 1 - p ) ** 2;

export default async function ( { THREE, renderer, width, height } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 50, width / height, 0.1, 2000 );
	camera.position.set( 0, 1.6, 0 );

	const sky = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/blouberg_sunrise_2_1k.hdr' );
	sky.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = sky;
	scene.background = sky;
	renderer.toneMapping = THREE.NeutralToneMapping;

	const loader = new THREE.TextureLoader();
	const tiles = await loader.loadAsync( '/examples/textures/floors/FloorsCheckerboard_S_Diffuse.jpg' );
	const ripples = await loader.loadAsync( '/examples/textures/water/Water_1_M_Normal.jpg' );

	for ( const texture of [ tiles, ripples ] ) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;

	tiles.colorSpace = THREE.SRGBColorSpace;
	tiles.anisotropy = 16;
	tiles.repeat.set( 400, 400 );
	ripples.repeat.set( 200, 200 );

	const water = new THREE.MeshPhysicalMaterial( { color: 0x8fd6e6, map: tiles, normalMap: ripples, normalScale: new THREE.Vector2( 0.12, 0.12 ), roughness: 0.02, metalness: 0, ior: IOR } );
	const pool = new THREE.Mesh( new THREE.PlaneGeometry( 1500, 1500 ), water );
	pool.rotation.x = - Math.PI / 2;
	scene.add( pool );

	return { scene, camera, update( t ) {

		const pitch = ( DOWN + ( GRAZE - DOWN ) * ease( Math.min( 1, Math.max( 0, ( t - HOLD ) / TILT ) ) ) ) * Math.PI / 180;

		camera.lookAt( 0, 1.6 - Math.sin( pitch ), - Math.cos( pitch ) );
		ripples.offset.set( t * 0.02, t * 0.035 );

	} };

}
