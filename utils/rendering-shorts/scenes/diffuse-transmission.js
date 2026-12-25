// A thin leaf turning in front of the sun, which is behind it. Diffuse transmission is not built into this material, so it is
// written here in TSL as the canonical thin-surface model: the Lambert lobe mirrored to the back face, tint x max( dot( -N, L ), 0 ).
// `mode` is 'hook' (on) or 'off' (on, switched off, and back on to end where the hook starts).

import { dot, float, mix, normalWorld, smoothstep, uniform, uv, vec3 } from 'three/tsl';

const ramp = ( a, b, x ) => Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) );

export async function build( { THREE, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 24, width / height, 0.1, 50 );
	camera.position.set( 0, 0.3, 11.5 );

	// the sun, behind the leaf, and a weak light from the front so that the unlit leaf is still a shape
	const toSun = new THREE.Vector3( - 0.35, 0.45, - 1 ).normalize(), sunColor = new THREE.Color( theme.sun );
	const sun = new THREE.DirectionalLight( sunColor, 4 );
	sun.position.copy( toSun );
	scene.add( sun, new THREE.HemisphereLight( 0xffffff, 0x334433, 0.25 ) );

	const disc = new THREE.Mesh( new THREE.CircleGeometry( 0.5, 48 ), new THREE.MeshBasicNodeMaterial( { color: sunColor } ) );
	disc.position.copy( toSun ).multiplyScalar( 6 ).setZ( - 4 );
	const halo = new THREE.Mesh( new THREE.CircleGeometry( 1.6, 48 ), new THREE.MeshBasicNodeMaterial( { color: sunColor, transparent: true, depthWrite: false } ) );
	halo.material.opacityNode = smoothstep( 0.5, 0.15, uv().sub( 0.5 ).length() ).pow( 2 ).mul( 0.5 );
	halo.position.copy( disc.position ).setZ( - 4.1 );
	scene.add( halo, disc );

	// a leaf: a bent plane, cut to its outline, with veins that are thicker and let less light through
	const geometry = new THREE.PlaneGeometry( 2.6, 4.2, 40, 60 ), position = geometry.attributes.position;

	for ( let i = 0; i < position.count; i ++ ) position.setZ( i, - 0.35 * position.getX( i ) ** 2 + 0.05 * position.getY( i ) ** 2 );

	geometry.computeVertexNormals();

	const u = uv().x.sub( 0.5 ).abs(), v = uv().y;
	const half = v.mul( Math.PI ).sin().pow( 0.8 ).mul( float( 1.15 ).sub( v.mul( 0.75 ) ) ).mul( 0.5 ); // the half width of the leaf at v
	const rib = smoothstep( 0.022, 0.008, u ), side = smoothstep( 0.13, 0.06, v.sub( u.mul( 0.9 ) ).mul( 8 ).fract().sub( 0.5 ).abs() );
	const veins = rib.max( side.mul( 0.7 ) ), stem = smoothstep( 0.02, 0.012, u ).mul( smoothstep( 0.12, 0.1, v ) );

	const on = uniform( 1 ), tint = vec3( 0.3, 0.75, 0.12 );
	const material = new THREE.MeshStandardNodeMaterial( { side: THREE.DoubleSide, roughness: 0.55, transparent: true } );
	material.colorNode = mix( tint.mul( 0.55 ), tint.mul( 0.25 ), veins );
	material.opacityNode = smoothstep( 0, 0.012, half.sub( u ) ).max( stem );

	// the diffuse lobe on the far side: the light on the face turned away from the eye, tinted
	const back = dot( normalWorld.negate(), vec3( toSun.x, toSun.y, toSun.z ) ).max( 0 );
	material.emissiveNode = mix( tint, tint.mul( 0.35 ), veins ).mul( vec3( sunColor.r, sunColor.g, sunColor.b ).mul( 2.4 ) ).mul( back ).mul( on );

	const leaf = new THREE.Mesh( geometry, material );
	scene.add( leaf );


	return { scene, camera, update( t ) {

		const s = mode === 'off' ? t - duration : t;
		leaf.rotation.set( - 0.15, Math.sin( s * 0.9 ) * 0.55, 0.25 );

		// off after the first half second, back on for the last second and a half
		if ( mode === 'off' ) on.value = 1 - ramp( 0.5, 0.9, t ) + ramp( duration - 1.7, duration - 1.2, t );

	} };

}

export default ( options ) => build( options, 'hook' );
