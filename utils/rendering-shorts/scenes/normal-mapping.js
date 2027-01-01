// A flat slab with the normal map of a brick wall, under a light that circles in front of it. `build` with the mode 'hook' has
// the map on and then turns the slab edge-on, where it is seen to be flat; 'loop' ends on the first frame of 'hook'; the default
// starts with the map off, turns it on, and then turns the slab edge-on. The times are those of the narration.

import { bricks } from './lib/bricks.js';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );

export async function build( { THREE, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 24, width / height, 0.1, 50 );
	camera.position.set( 0, 0.3, 8.2 ); // the slab is low in the clip: its label is above it

	const maps = bricks( THREE, theme );
	const face = new THREE.MeshStandardMaterial( { map: maps.colour, normalMap: maps.normal, roughness: 0.7, metalness: 0 } );
	const side = new THREE.MeshStandardMaterial( { color: theme.dim, roughness: 0.8 } );
	const slab = new THREE.Mesh( new THREE.BoxGeometry( 4.2, 2.8, 0.1 ), [ side, side, side, side, face, side ] );
	scene.add( slab );

	// the light, and a small ball where it is
	const light = new THREE.PointLight( 0xffffff, 16 );
	light.add( new THREE.Mesh( new THREE.SphereGeometry( 0.09, 24, 12 ), new THREE.MeshBasicMaterial( { color: theme.bounce } ) ) );
	slab.add( light );
	scene.add( new THREE.HemisphereLight( 0xffffff, theme.ground, 0.5 ) );

	return { scene, camera, update( time ) {

		const t = mode === 'loop' ? time - duration : time;
		const map = mode === 'insert' ? ease( ( t - 1.0 ) / 1.0 ) : 1; // "tilts the normal"
		const turn = mode === 'insert' ? ease( ( t - 3.9 ) / 1.3 ) : ease( ( t - 1.5 ) / 1.2 ); // "The silhouette", "The surface is perfectly flat"

		face.normalScale.setScalar( map );
		slab.rotation.x = - turn * 1.36;
		slab.rotation.y = Math.sin( t * 0.7 ) * 0.12;
		light.position.set( Math.cos( t * 1.6 ) * 1.7, Math.sin( t * 1.6 ) * 1.0, 1.0 );

	} };

}

export default ( options ) => build( options, 'insert' );
