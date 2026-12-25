// Three ceiling lights washing a wall: a plain spot light, which throws a featureless cone, and two IESSpotLights with the
// measured profiles of real fixtures. `mode` is 'hook' or 'end' (the hook, ending where it starts).

import { IESLoader } from 'three/addons/loaders/IESLoader.js';

const FILES = [ '007cfb11e343e2f42e3b476be4ab684e.ies', '1a936937a49c63374e6d4fbed9252b29.ies' ];

export async function build( { THREE, renderer, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 30, width / height, 0.1, 50 );
	camera.position.set( 0, 0, 11 );
	const view = 2 * 11 * Math.tan( Math.PI / 12 ), wide = view * width / height; // what the camera sees of the wall

	renderer.toneMapping = THREE.NeutralToneMapping;

	const loader = new IESLoader().setPath( '/examples/ies/' );
	const profiles = await Promise.all( FILES.map( ( file ) => loader.loadAsync( file ) ) );

	const wall = new THREE.Mesh( new THREE.PlaneGeometry( wide, view ), new THREE.MeshStandardMaterial( { color: 0xd8dde6, roughness: 1 } ) );
	scene.add( wall, new THREE.AmbientLight( 0xffffff, 0.1 ) );

	const housing = new THREE.MeshBasicMaterial( { color: theme.faint } );

	const lights = [ null, ...profiles ].map( ( profile, i ) => {

		const light = profile === null ? new THREE.SpotLight( 0xffe8be, 16 ) : new THREE.IESSpotLight( 0xffe8be, 45 );
		light.position.set( ( i - 1 ) * wide / 3, view / 2 - 0.5, 0.6 );
		light.angle = profile === null ? Math.PI / 5 : Math.PI / 2.2;
		light.penumbra = profile === null ? 0.25 : 0.4;
		light.decay = 2;
		if ( profile !== null ) light.iesMap = profile;

		const can = new THREE.Mesh( new THREE.CylinderGeometry( 0.22, 0.22, 0.4, 24 ), housing );
		can.position.copy( light.position ).setY( view / 2 - 0.2 );

		scene.add( light, light.target, can );

		return light;

	} );

	return { scene, camera, update( t ) {

		// the fixtures tilt toward the wall and away from it
		const s = mode === 'end' ? t - duration : t, tilt = 0.2 + 0.12 * Math.sin( s * 1.2 );

		for ( const light of lights ) light.target.position.set( light.position.x, light.position.y - 3, light.position.z - 3 * tilt );

	} };

}

export default ( options ) => build( options, 'hook' );
