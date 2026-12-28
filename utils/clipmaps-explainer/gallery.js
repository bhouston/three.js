// The examples use different revisions. Build the gallery with the host's
// constructors so both lighting passes see identical geometry and materials.
export function gallery( THREE ) {

	const room = new THREE.Group();
	const paint = new Map();
	const cube = new THREE.BoxGeometry();
	const stone = 0xd9ccba, plaster = 0xfaf5e8, red = 0xdd321b, iron = 0x283448;

	function add( geometry, color, x, y, z ) {

		if ( ! paint.has( color ) ) paint.set( color, new THREE.MeshStandardMaterial( { color, roughness: 0.76 } ) );
		const mesh = new THREE.Mesh( geometry, paint.get( color ) );
		mesh.position.set( x, y, z );
		room.add( mesh );
		return mesh;

	}

	function box( color, x, y, z, w, h, d ) {

		add( cube, color, x, y, z ).scale.set( w, h, d );

	}

	box( stone, 0, - 0.2, 0, 14, 0.4, 25 );
	box( plaster, 0, 4, - 12, 14, 8, 0.4 );
	box( plaster, 6, 4, 0, 0.4, 8, 25 );
	box( plaster, - 6, 1, 0, 0.4, 2, 25 );
	box( red, 2.27, 2.6, 0, 0.4, 5.2, 7 );
	box( 0x17566b, - 3.9, 3, - 8, 4, 6, 0.45 );

	for ( let z = - 12; z <= 12; z += 3 ) {

		box( plaster, 0, 7.8, z, 12, 0.56, 0.56 );
		box( plaster, - 5.75, 4, z, 0.5, 8, 0.56 );
		box( stone, 5.6, 4, z, 0.5, 8, 0.56 );

	}

	for ( let x = - 6; x <= 6; x += 3 ) box( iron, x, 8.15, 0, 0.1, 0.16, 24 );

	// White trefoil and its recessed pedestal.
	add( new THREE.CylinderGeometry( 1.42, 1.42, 0.62, 80 ), plaster, 0.32, 0.4, 0 );
	add( new THREE.CylinderGeometry( 1.3, 1.3, 0.1, 80 ), iron, 0.32, 0.05, 0 );
	const knot = add( new THREE.TorusKnotGeometry( 0.89, 0.31, 180, 36 ), 0xffffff, 0.32, 2.15, 0 );
	knot.rotation.set( 0.24, - 0.34, 0.68 );

	for ( let i = 0; i < 3; i ++ ) {

		const x = - 3.7, z = 4 - 4 * i;
		box( plaster, x, 0.6, z, 1.55, 1.2, 1.55 );
		const shape = add( new THREE.TorusGeometry( 0.77, 0.22, 32, 80 ), [ 0x197589, 0xd89622, red ][ i ], x, 2.19, z );
		shape.rotation.y = 0.65 + 0.3 * i;

	}

	add( new THREE.SphereGeometry( 1.46, 64, 32 ), 0xe79a29, 0, 1.46, - 8 );
	for ( let i = 0; i < 24; i ++ ) box( 0x985233, - 2 + 0.32 * i, 3.1, - 11.6, 0.16, 6.2, 0.24 );
	return room;

}
