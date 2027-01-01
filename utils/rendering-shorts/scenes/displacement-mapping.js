// A brick wall lying flat, seen low across it, under a low light that casts shadows. It always has its normal map; its height
// map displaces a dense mesh. The default starts displaced (the first frame), goes flat, and is displaced again at "moves the
// surface"; `build` with 'loop' ends on that first frame. The times are those of the narration.

import { positionLocal, normalLocal, texture, uniform, uv } from 'three/tsl';
import { bricks } from './lib/bricks.js';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );

export async function build( { THREE, renderer, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 26, width / height, 0.1, 50 );

	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;

	const maps = bricks( THREE, theme, { gap: 0.12, bevel: 0.16 } ), amount = uniform( 0 );
	const push = positionLocal.add( normalLocal.mul( texture( maps.height, uv() ).r.mul( amount ) ) ); // out along the normal, by the height

	const material = new THREE.MeshStandardNodeMaterial( { map: maps.colour, normalMap: maps.normal, roughness: 0.75, metalness: 0 } );
	material.positionNode = push;

	const wall = new THREE.Mesh( new THREE.PlaneGeometry( 6, 3, 512, 256 ), material );
	wall.rotation.x = - Math.PI / 2;
	wall.castShadow = wall.receiveShadow = true;
	scene.add( wall );

	const sun = new THREE.DirectionalLight( 0xffffff, 3.2 );
	sun.castShadow = true;
	sun.shadow.mapSize.set( 2048, 2048 );
	sun.shadow.camera.left = sun.shadow.camera.bottom = - 3.6;
	sun.shadow.camera.right = sun.shadow.camera.top = 3.6;
	sun.shadow.camera.near = 1;
	sun.shadow.camera.far = 20;
	sun.shadow.bias = - 0.002;
	scene.add( sun, new THREE.HemisphereLight( 0xffffff, theme.ground, 0.7 ) );

	return { scene, camera, update( time ) {

		const t = mode === 'loop' ? time - duration : time;

		amount.value = 0.28 * ( 1 - ease( ( t - 0.6 ) / 0.7 ) + ease( ( t - 5.25 ) / 0.9 ) ); // flat as the diagram goes flat, and out at "moves the surface"

		const turn = 0.5 + Math.sin( t * 0.45 ) * 0.22;

		camera.position.set( Math.sin( turn ) * 7.6, 1.5, Math.cos( turn ) * 7.6 );
		camera.lookAt( 0, 0.55, 0 ); // low in the clip: the cover is over its top at the start
		sun.position.set( - 6 * Math.cos( t * 0.5 + 0.4 ), 1.9, - 6 * Math.sin( t * 0.5 + 0.4 ) - 1 );

	} };

}

export default ( options ) => build( options, 'main' );
