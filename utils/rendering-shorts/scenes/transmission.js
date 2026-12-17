// A slab of glass swinging in front of a row of coloured bars: the bars are read through it, shifted, tinted and blurred.
// `mode` is 'hook' (tinted glass), 'end' (the hook, ending where it starts) or 'sweep' (clear glass, then tinted, then frosted).

import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const smooth = ( a, b, x ) => Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ) ** 2 * ( 3 - 2 * Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ) );

export async function build( { THREE, renderer, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 22, width / height, 0.1, 50 );
	camera.position.set( 0, 0.4, 12 );
	camera.lookAt( 0, 0, 0 );

	const pmrem = new THREE.PMREMGenerator( renderer );
	scene.environment = pmrem.fromScene( new RoomEnvironment(), 0.04 ).texture;
	renderer.toneMapping = THREE.NeutralToneMapping;

	// the opaque scene: bars and balls behind the glass
	const colors = [ theme.sun, theme.ink, theme.warn, theme.bounce, theme.good, theme.ink, theme.sun, theme.bounce, theme.warn ];
	const bar = new THREE.CylinderGeometry( 0.13, 0.13, 3.6, 24 ), ball = new THREE.SphereGeometry( 0.34, 32, 16 );

	colors.forEach( ( color, i ) => {

		const material = new THREE.MeshStandardMaterial( { color, roughness: 0.5 } );
		const mesh = new THREE.Mesh( bar, material );
		mesh.position.set( ( i - 4 ) * 0.62, 0, - 1.6 );
		scene.add( mesh );

		if ( i % 2 === 1 ) scene.add( new THREE.Mesh( ball, material ).translateX( mesh.position.x ).translateY( ( i % 4 === 1 ? 0.8 : - 0.8 ) ).translateZ( - 1.6 ) );

	} );

	const tint = new THREE.Color( 0.35, 0.85, 0.7 ), clear = new THREE.Color( 1, 1, 1 );
	const glassMaterial = new THREE.MeshPhysicalMaterial( { color: tint, transmission: 1, ior: 1.5, thickness: 1.2, roughness: 0, metalness: 0 } );
	const glass = new THREE.Mesh( new RoundedBoxGeometry( 3, 3, 0.6, 6, 0.12 ), glassMaterial );
	scene.add( glass );

	return { scene, camera, update( t ) {

		glass.rotation.y = Math.sin( ( mode === 'end' ? t - duration : t ) * 1.1 ) * 0.6;

		if ( mode === 'sweep' ) {

			const u = t / duration;
			glassMaterial.color.lerpColors( clear, tint, smooth( 0.02, 0.2, u ) );
			glassMaterial.roughness = 0.55 * smooth( 0.4, 0.6, u );

		}

	} };

}

export default ( options ) => build( options, 'hook' );
