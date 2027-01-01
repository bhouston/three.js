// A lump with no texture coordinates, turning, with a checker on it. The checker is projected along one axis, which smears it
// over the sides, or three times with `triplanarTexture`, blended by the normal (raised to a power, so that the blends are narrow). The default starts triplanar (the first frame),
// goes to the one projection, and comes back at "Triplanar mapping"; `build` with 'loop' ends on that first frame.
// The times are those of the narration.

import { mix, normalLocal, positionLocal, texture, triplanarTexture, uniform } from 'three/tsl';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );
const hex = ( colour ) => [ 1, 3, 5 ].map( ( i ) => parseInt( colour.slice( i, i + 2 ), 16 ) );

export async function build( { THREE, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 24, width / height, 0.1, 50 );
	camera.position.set( 0, 1.4, 7.4 );
	camera.lookAt( 0, 0, 0 );

	// the checker: four squares, repeated
	const light = hex( theme.sun ), dark = hex( theme.edge ), SIZE = 128;
	const data = new Uint8Array( SIZE * SIZE * 4 );

	for ( let j = 0; j < SIZE; j ++ ) for ( let i = 0; i < SIZE; i ++ ) data.set( [ ...( ( i < SIZE / 2 ) === ( j < SIZE / 2 ) ? light : dark ), 255 ], ( j * SIZE + i ) * 4 );

	const checker = new THREE.DataTexture( data, SIZE, SIZE, THREE.RGBAFormat );
	checker.colorSpace = THREE.SRGBColorSpace;
	checker.wrapS = checker.wrapT = THREE.RepeatWrapping;
	checker.magFilter = THREE.LinearFilter;
	checker.minFilter = THREE.LinearMipmapLinearFilter;
	checker.generateMipmaps = true;
	checker.anisotropy = 8;
	checker.needsUpdate = true;

	// the lump: a sphere pushed in and out by a few waves
	const geometry = new THREE.IcosahedronGeometry( 1.5, 48 ), position = geometry.attributes.position, v = new THREE.Vector3();

	for ( let i = 0; i < position.count; i ++ ) {

		v.fromBufferAttribute( position, i );
		v.multiplyScalar( 1 + 0.16 * Math.sin( v.x * 2.3 + 1 ) * Math.sin( v.y * 2.1 ) + 0.13 * Math.sin( v.z * 2.6 + v.y * 1.4 + 2 ) + 0.08 * Math.sin( v.x * 4.1 - v.z * 3.3 ) );
		position.setXYZ( i, v.x, v.y * 0.85, v.z );

	}

	geometry.computeVertexNormals();
	geometry.deleteAttribute( 'uv' );

	const SCALE = 1.1, blend = uniform( 1 );
	const material = new THREE.MeshStandardNodeMaterial( { roughness: 0.8, metalness: 0 } );
	material.colorNode = mix( texture( checker, positionLocal.xy.mul( SCALE ) ), triplanarTexture( texture( checker ), null, null, SCALE, positionLocal, normalLocal.abs().pow( 8 ) ), blend );

	const lump = new THREE.Mesh( geometry, material );
	scene.add( lump );

	const sun = new THREE.DirectionalLight( 0xffffff, 3 );
	sun.position.set( - 3, 5, 4 );
	scene.add( sun, new THREE.HemisphereLight( 0xffffff, theme.ground, 1 ) );

	return { scene, camera, update( time ) {

		const t = mode === 'loop' ? time - duration : time;

		blend.value = 1 - ease( ( t - 0.6 ) / 0.7 ) + ease( ( t - 5.0 ) / 0.8 );
		lump.rotation.y = 0.5 + t * 0.55;

	} };

}

export default ( options ) => build( options, 'main' );
