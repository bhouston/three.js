// A ball under a thin film, as a beetle's shell or oil on water: the film is thin at the top and thick at the bottom,
// and each point reflects the colour of its thickness and its view angle. `build` with the mode 'sweep' grows the
// film from thin to thick; with 'loop' the clip ends on the first frame of this one.

import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { positionLocal, sin, uniform } from 'three/tsl';

const THIN = 120, THICK = 760; // the film at the top and the bottom, in nanometres

export async function build( { THREE, renderer, width, height, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 6 );

	const environment = await new HDRLoader().loadAsync( '/examples/textures/equirectangular/monochrome_studio_02_1k.hdr' );
	environment.mapping = THREE.EquirectangularReflectionMapping;
	scene.environment = environment;
	renderer.toneMapping = THREE.NeutralToneMapping;

	const scale = uniform( 1 ), drift = uniform( 0 );

	const material = new THREE.MeshPhysicalNodeMaterial( { color: 0x8a8a8a, metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.33 } );
	material.iridescenceThicknessNode = positionLocal.y.mul( - 0.5 ).add( 0.5 ).mul( THICK - THIN ).add( THIN ).add( sin( positionLocal.x.mul( 3 ).add( positionLocal.y.mul( 2 ) ).add( drift ) ).mul( 40 ) ).mul( scale );

	scene.add( new THREE.Mesh( new THREE.SphereGeometry( 1, 128, 64 ), material ) );

	return { scene, camera, update( t ) {

		if ( mode === 'loop' ) t -= duration;

		scale.value = mode === 'sweep' ? 0.35 + 0.9 * t / duration : 1 + 0.12 * Math.sin( t * 0.8 );
		drift.value = t * 0.9;
		scene.environmentRotation.y = t * 0.3;

	} };

}

export default ( options ) => build( options );
