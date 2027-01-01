// A ball draped in velvet, lit from where the eye is: dark cloth with a sheen layer, which is bright at its rim and on
// the flanks of its folds. `build` with the mode 'toggle' starts without the sheen and fades it in; with 'loop' the
// clip ends on the first frame of this one.

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );

export async function build( { THREE, renderer, width, height, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 6.4 );

	const environment = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	environment.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = environment;
	scene.environmentIntensity = 0.5;
	renderer.toneMapping = THREE.NeutralToneMapping;

	// folds that run down the ball, and die out at its poles
	const geometry = new THREE.SphereGeometry( 1, 256, 128 ), position = geometry.attributes.position, p = new THREE.Vector3();

	for ( let i = 0; i < position.count; i ++ ) {

		p.fromBufferAttribute( position, i );
		const around = Math.atan2( p.z, p.x ), equator = 1 - p.y * p.y;
		p.multiplyScalar( 1 + 0.07 * equator * Math.sin( 9 * around + 2.5 * Math.sin( 3 * p.y ) ) );
		position.setXYZ( i, p.x, p.y, p.z );

	}

	geometry.computeVertexNormals();

	const material = new THREE.MeshPhysicalNodeMaterial( {
		color: new THREE.Color().setRGB( 0.13, 0.01, 0.04 ), roughness: 1,
		sheen: 1, sheenColor: new THREE.Color().setRGB( 1, 0.5, 0.66 ), sheenRoughness: 0.35
	} );

	const ball = new THREE.Mesh( geometry, material );
	scene.add( ball );

	const lamp = new THREE.DirectionalLight( 0xffffff, 3 );
	lamp.position.copy( camera.position );
	scene.add( lamp );

	return { scene, camera, update( t ) {

		if ( mode === 'loop' ) t -= duration;

		// a feature that is exactly zero is compiled out
		material.sheen = mode === 'toggle' ? Math.max( 1e-4, ease( ( t - 0.3 ) / 0.9 ) ) : 1;

		// the seam of the sphere stays at the back
		ball.rotation.set( 0.25, Math.PI / 2 + 0.5 * Math.sin( t * 0.7 ), 0 );

	} };

}

export default ( options ) => build( options );
