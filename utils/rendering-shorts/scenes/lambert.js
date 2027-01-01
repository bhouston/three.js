// A matte tile beside a lamp. It faces the lamp, then turns away from it and darkens: MeshLambertMaterial under one
// directional light and nothing else, so what is seen is the albedo times the cosine of the short.

const ALBEDO = [ 0.95, 0.8, 0.55 ], LAMP = 55, AWAY = 72; // the direction of the lamp, in degrees left of the camera, and how far the tile turns from it
const HOLD = 0.5, TURN = 1.5;

const ease = ( p ) => p < 0.5 ? 2 * p * p : 1 - 2 * ( 1 - p ) ** 2;
const rad = ( deg ) => deg * Math.PI / 180;

export default async function ( { THREE, renderer, width, height, theme } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 21, width / height, 0.1, 50 );
	camera.position.set( 0.4, 1.5, 8.6 );
	camera.lookAt( - 1.05, 0, 0 );

	renderer.toneMapping = THREE.NoToneMapping;

	const toLamp = new THREE.Vector3( - Math.sin( rad( LAMP ) ), 0, Math.cos( rad( LAMP ) ) );

	// an irradiance of one at normal incidence: the tile then leaves its albedo times the cosine
	const light = new THREE.DirectionalLight( 0xffffff, Math.PI );
	light.position.copy( toLamp ).multiplyScalar( 5 );
	scene.add( light );

	const tile = new THREE.Mesh( new THREE.BoxGeometry( 2.5, 2.5, 0.14 ), new THREE.MeshLambertMaterial( { color: new THREE.Color().setRGB( ...ALBEDO ) } ) );
	scene.add( tile );

	// the lamp, and its beam: neither is lit
	const lamp = new THREE.Mesh( new THREE.CylinderGeometry( 0.62, 0.62, 0.16, 48 ), new THREE.MeshBasicMaterial( { color: theme.sun } ) );
	lamp.position.copy( toLamp ).multiplyScalar( 2.9 );
	lamp.quaternion.setFromUnitVectors( new THREE.Vector3( 0, 1, 0 ), toLamp );
	scene.add( lamp );

	const beam = new THREE.Mesh( new THREE.CylinderGeometry( 0.6, 0.6, 2.8, 48, 1, true ), new THREE.MeshBasicMaterial( { color: theme.sun, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide } ) );
	beam.position.copy( toLamp ).multiplyScalar( 1.45 );
	beam.quaternion.copy( lamp.quaternion );
	scene.add( beam );

	return { scene, camera, update( t ) {

		tile.rotation.y = rad( - LAMP + AWAY * ease( Math.min( 1, Math.max( 0, ( t - HOLD ) / TURN ) ) ) );

	} };

}
