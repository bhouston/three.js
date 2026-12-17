// One flat square with the colour, the normal map and the height map of a brick wall, seen from a low camera that circles it.
// Parallax occlusion mapping is written here in TSL, as there is none in three.js: the view ray, in tangent space, is marched down
// through the height map in equal layers of depth until it is under the surface, the hit is placed between the last two steps,
// and the colour and the normal are read there. The default starts with the depth at zero (the normal map alone) and turns it
// on at "adds that depth"; `build` with 'edge' has it on, and ends low, on the straight edge of the square.

import { Break, Fn, If, Loop, cameraPosition, float, mix, modelWorldMatrixInverse, normalMap, positionLocal, texture, uniform, uv, vec4 } from 'three/tsl';
import { bricks } from './lib/bricks.js';

const ease = ( x ) => ( x = Math.min( 1, Math.max( 0, x ) ), x * x * ( 3 - 2 * x ) );

const LAYERS = 48;

export async function build( { THREE, width, height, theme }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 28, width / height, 0.1, 50 );

	const maps = bricks( THREE, theme, { columns: 2, rows: 4, gap: 0.1, bevel: 0.14 } ), scale = uniform( 0 ); // the depth of the box, in widths of the texture
	const dx = uv().dFdx(), dy = uv().dFdy(); // the mip level is that of the flat surface: a march cannot take derivatives
	const depthAt = ( at ) => float( 1 ).sub( texture( maps.height, at ).grad( dx, dy ).r );

	const hit = Fn( () => {

		const view = modelWorldMatrixInverse.mul( vec4( cameraPosition, 1 ) ).xyz.sub( positionLocal ).normalize(); // to the camera, in tangent space: that of the square is its own
		const step = view.xy.div( view.z ).mul( scale ).div( LAYERS ); // what the ray moves across the surface in one layer
		const at = uv().toVar(), depth = float( 0 ).toVar(), surface = depthAt( at ).toVar();

		Loop( LAYERS, () => {

			If( depth.greaterThanEqual( surface ), () => {

				Break();

			} );

			at.subAssign( step );
			depth.addAssign( 1 / LAYERS );
			surface.assign( depthAt( at ) );

		} );

		// between the last step above the surface and the first one under it
		const before = at.add( step ), under = depth.sub( surface ), above = depthAt( before ).sub( depth.sub( 1 / LAYERS ) );

		return mix( at, before, under.div( under.add( above ).max( 1e-5 ) ).clamp() );

	} )().toVar();

	const material = new THREE.MeshStandardNodeMaterial( { roughness: 0.7, metalness: 0 } );
	material.colorNode = texture( maps.colour, hit ).grad( dx, dy );
	material.normalNode = normalMap( texture( maps.normal, hit ).grad( dx, dy ) );

	const square = new THREE.Mesh( new THREE.PlaneGeometry( 4, 4 ), material );
	square.rotation.x = - Math.PI / 2;
	scene.add( square );

	const sun = new THREE.DirectionalLight( 0xffffff, 3 );
	sun.position.set( - 3, 4, 2 );
	scene.add( sun, new THREE.HemisphereLight( 0xffffff, theme.ground, 0.8 ) );

	return { scene, camera, update( t ) {

		const edge = mode === 'edge' ? ease( ( t - 1.6 ) / 1.6 ) : 0; // "Only the silhouette"
		const turn = 0.6 + t * 0.32, lift = 0.5 - 0.3 * edge;

		scale.value = 0.09 * ( mode === 'edge' ? 1 : ease( ( t - 1.2 ) / 0.8 ) );
		camera.position.set( Math.sin( turn ) * Math.cos( lift ) * 7.3, Math.sin( lift ) * 7.3, Math.cos( turn ) * Math.cos( lift ) * 7.3 );
		camera.lookAt( 0, 0, 0 );

	} };

}

export default ( options ) => build( options, 'insert' );
