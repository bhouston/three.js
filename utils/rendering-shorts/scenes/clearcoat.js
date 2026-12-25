// A ball of metallic car paint with flakes, under a studio and a lamp, with its clear coat on. `build` with the mode
// 'toggle' starts without the coat and fades it in; with 'loop' the clip ends on the first frame of this one.

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );

function mulberry32( seed ) {

	return () => {

		let t = seed += 0x6D2B79F5;
		t = Math.imul( t ^ t >>> 15, t | 1 );
		t ^= t + Math.imul( t ^ t >>> 7, t | 61 );
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

export async function build( { THREE, renderer, width, height, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 6 );

	const environment = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	environment.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = environment;
	scene.environmentIntensity = 0.7;
	renderer.toneMapping = THREE.NeutralToneMapping;

	// the flakes: a normal map of texels that each tilt their own way
	const random = mulberry32( 7 ), size = 128, data = new Uint8Array( size * size * 4 );

	for ( let i = 0; i < size * size; i ++ ) {

		const x = random() - 0.5, y = random() - 0.5, k = Math.hypot( x, y, 1 );
		data.set( [ 127.5 + 127.5 * x / k, 127.5 + 127.5 * y / k, 127.5 + 127.5 / k, 255 ], i * 4 );

	}

	const flakes = new THREE.DataTexture( data, size, size );
	flakes.wrapS = flakes.wrapT = THREE.RepeatWrapping;
	flakes.repeat.set( 8, 4 );
	flakes.magFilter = THREE.LinearFilter;
	flakes.needsUpdate = true;

	const material = new THREE.MeshPhysicalNodeMaterial( {
		color: new THREE.Color().setRGB( 0.03, 0.26, 0.36 ), metalness: 0.9, roughness: 0.5,
		normalMap: flakes, normalScale: new THREE.Vector2( 0.25, 0.25 ),
		clearcoat: 1, clearcoatRoughness: 0.03
	} );

	scene.add( new THREE.Mesh( new THREE.SphereGeometry( 1, 128, 64 ), material ) );

	const lamp = new THREE.DirectionalLight( 0xffffff, 4 );
	scene.add( lamp );

	return { scene, camera, update( t ) {

		if ( mode === 'loop' ) t -= duration;

		// a feature that is exactly zero is compiled out
		material.clearcoat = mode === 'toggle' ? Math.max( 1e-4, ease( ( t - 0.6 ) / 0.6 ) ) : 1;
		lamp.position.set( - 0.45 + 0.35 * Math.sin( t * 0.9 ), 0.5, 0.74 );
		scene.environmentRotation.y = 0.6 + t * 0.3;

	} };

}

export default ( options ) => build( options );
