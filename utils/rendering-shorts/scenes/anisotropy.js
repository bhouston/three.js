// A disc of brushed steel under a lamp: fine parallel grooves, and anisotropic GGX, so that the highlight is a streak
// across them. `build` with the mode 'toggle' starts isotropic and fades the anisotropy in; with 'loop' the disc
// turns half a turn, the streak with it, and the clip ends on the first frame of this one.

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
	camera.position.set( 0, 3.2, 4.1 );
	camera.lookAt( 0, 0.1, 0 );

	const environment = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	environment.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = environment;
	scene.environmentIntensity = 0.6;
	renderer.toneMapping = THREE.NeutralToneMapping;

	// the grooves: lines of a random grey along v, so across u, which is the tangent
	const random = mulberry32( 5 ), size = 256, data = new Uint8Array( size * 4 );

	for ( let i = 0; i < size; i ++ ) data.set( [ 0, 0, 0, 255 ].fill( 195 + 60 * random(), 0, 3 ), i * 4 );

	const grooves = new THREE.DataTexture( data, size, 1 );
	grooves.colorSpace = THREE.SRGBColorSpace;
	grooves.magFilter = THREE.LinearFilter;
	grooves.needsUpdate = true;

	const steel = { color: 0xc9d2e0, metalness: 1, roughness: 0.28 };
	const top = new THREE.MeshPhysicalNodeMaterial( { ...steel, map: grooves, anisotropy: 1 } ), side = new THREE.MeshPhysicalNodeMaterial( steel );

	const geometry = new THREE.CylinderGeometry( 1, 1, 0.1, 128 );
	geometry.computeTangents();

	const disc = new THREE.Mesh( geometry, [ side, top, side ] );
	scene.add( disc );

	const lamp = new THREE.PointLight( 0xfff4e0, 9 );
	scene.add( lamp );

	return { scene, camera, update( t ) {

		if ( mode === 'loop' ) t -= duration;

		// a feature that is exactly zero is compiled out
		top.anisotropy = mode === 'toggle' ? Math.max( 1e-4, 0.95 * ease( ( t - 0.5 ) / 0.7 ) ) : 0.95;
		disc.rotation.y = mode === 'loop' ? Math.PI * ( 1 - ease( ( t + duration ) / ( duration - 1.4 ) ) ) : 0;
		lamp.position.set( 0.3 * Math.sin( t * 0.9 ), 2.2, - 1.6 );

	} };

}

export default ( options ) => build( options );
