// A checkered ground that runs to the horizon, under a camera that drifts forward and sideways. The same checker is read through
// three samplers in turn: the nearest texel, the bilinear blend of four (both without mipmaps: the distance shimmers), and then a
// bilinear read of the nearest mip level. The sky is transparent. The times are those of the narration.

import { mix, texture, uniform, uv } from 'three/tsl';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );
const hex = ( colour ) => [ 1, 3, 5 ].map( ( i ) => parseInt( colour.slice( i, i + 2 ), 16 ) );

export default async function ( { THREE, width, height, theme } ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 40, width / height, 0.1, 2000 );

	// the checker: squares of eight texels
	const light = hex( theme.ink ), dark = hex( theme.edge ), SIZE = 64, REPEAT = 80;
	const data = new Uint8Array( SIZE * SIZE * 4 );

	for ( let j = 0; j < SIZE; j ++ ) for ( let i = 0; i < SIZE; i ++ ) data.set( [ ...( ( ( i >> 3 ) + ( j >> 3 ) ) % 2 ? light : dark ), 255 ], ( j * SIZE + i ) * 4 );

	const sampler = ( magFilter, minFilter ) => {

		const map = new THREE.DataTexture( data, SIZE, SIZE, THREE.RGBAFormat );
		map.colorSpace = THREE.SRGBColorSpace;
		map.wrapS = map.wrapT = THREE.RepeatWrapping;
		map.magFilter = magFilter;
		map.minFilter = minFilter;
		map.generateMipmaps = minFilter === THREE.LinearMipmapNearestFilter;
		map.needsUpdate = true;
		return map;

	};

	const at = uv().mul( REPEAT ), bilinear = uniform( 0 ), mipmaps = uniform( 0 );
	const material = new THREE.MeshBasicNodeMaterial();
	material.colorNode = mix( mix( texture( sampler( THREE.NearestFilter, THREE.NearestFilter ), at ), texture( sampler( THREE.LinearFilter, THREE.LinearFilter ), at ), bilinear ), texture( sampler( THREE.LinearFilter, THREE.LinearMipmapNearestFilter ), at ), mipmaps );

	const ground = new THREE.Mesh( new THREE.PlaneGeometry( 400, 400 ), material );
	ground.rotation.x = - Math.PI / 2;
	scene.add( ground );

	return { scene, camera, update( t ) {

		bilinear.value = ease( ( t - 1.0 ) / 0.3 ); // "where one pixel covers many texels"
		mipmaps.value = ease( ( t - 4.2 ) / 0.4 ); // "switches to a smaller mipmap"

		camera.position.set( Math.sin( t * 0.5 ) * 0.8, 1.5, 150 - t * 1.2 );
		camera.lookAt( Math.sin( t * 0.5 ) * 0.8 + Math.sin( t * 0.35 ) * 6, - 6.5, 100 - t * 1.2 );

	} };

}
