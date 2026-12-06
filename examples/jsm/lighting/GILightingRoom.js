import * as THREE from 'three/webgpu';

export function frameLightingRoom( camera, controls ) {

	camera.position.set( 0, 2.65, 7.25 );
	controls.lookAt( 0, 2.1, - 2 );

}

export function createLightingRoom() {

	const room = new THREE.Group();

	function box( width, height, depth, x, y, z, material ) {

		const mesh = new THREE.Mesh( new THREE.BoxGeometry( width, height, depth ), new THREE.MeshStandardMaterial( material ) );
		mesh.position.set( x, y, z );
		room.add( mesh );

	}

	box( 9, 0.2, 8, 0, - 0.1, - 1, { color: 0xa5a5a5 } );
	box( 9, 0.2, 8, 0, 5.1, - 1, { color: 0xb5b5b5 } );
	box( 9, 5, 0.2, 0, 2.5, - 5.1, { color: 0xb5b5b5 } );
	box( 0.2, 5, 8, - 4.6, 2.5, - 1, { color: 0xa5a5a5 } );
	box( 0.2, 5, 8, 4.6, 2.5, - 1, { color: 0xa5a5a5 } );
	box( 1.4, 2, 1.4, - 1.1, 1, - 2.7, { color: 0xb0b0b0 } );
	box( 1.6, 0.85, 1.4, 1.75, 0.425, - 2.05, { color: 0xc4c4c4 } );
	box( 1.6, 0.8, 0.1, - 2.75, 2.8, - 4.88, { color: 0x222222, emissive: 0x42ffd3, emissiveIntensity: 3 } );

	const point = new THREE.PointLight( 0xff9955, 50, 9 );
	point.name = 'Point Light';
	point.position.set( - 2.5, 2.1, - 1.4 );
	point.castShadow = true;

	const spot = new THREE.SpotLight( 0x6273ff, 150, 10, Math.PI / 5, 0.4 );
	spot.name = 'Spot Light';
	spot.position.set( 2.9, 4.65, - 0.35 );
	spot.target.position.set( 1.4, 0.6, - 3.8 );
	spot.castShadow = true;

	room.add( point, spot, spot.target );

	return room;

}
