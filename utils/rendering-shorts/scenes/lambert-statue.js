// A matte statue, Lucy, and one light that circles it: MeshLambertMaterial, the diffuse term alone.

import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

const ALBEDO = [ 0.95, 0.8, 0.55 ];

export default async function ( { THREE, renderer, width, height, duration } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 5.5 );

	renderer.toneMapping = THREE.NoToneMapping;

	const geometry = await new PLYLoader().loadAsync( '/examples/models/ply/binary/Lucy100k.ply' );
	geometry.computeVertexNormals();
	geometry.computeBoundingBox();

	const size = geometry.boundingBox.getSize( new THREE.Vector3() );
	geometry.center();
	geometry.rotateY( Math.PI );
	geometry.scale( 2 / size.y, 2 / size.y, 2 / size.y );

	const statue = new THREE.Mesh( geometry, new THREE.MeshLambertMaterial( { color: new THREE.Color().setRGB( ...ALBEDO ) } ) );
	scene.add( statue );

	const light = new THREE.DirectionalLight( 0xffffff, Math.PI );
	scene.add( light );

	return { scene, camera, update( t ) {

		// from one side, across the front, to the other
		const angle = ( t / duration - 0.5 ) * 2.6;
		light.position.set( Math.sin( angle ) * 4, 2, Math.cos( angle ) * 4 );

	} };

}
