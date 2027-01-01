// Two road signs at night, one painted matte and one retroreflective, under one small light. Retroreflection is not built into
// a material, so the sheeting is written here in TSL as the canonical model: a narrow lobe around the direction back to the light,
// pow( max( dot( V, L ), 0 ), n ), on top of a matte base. `mode` is 'hook' (the light at the eye, driving closer), 'end' (the hook,
// ending where it starts) or 'sweep' (the light leaves the eye to the side, and comes back).

import { cameraPosition, dot, normalWorld, positionWorld, smoothstep, uniform, uv, vec3 } from 'three/tsl';

const ease = ( x ) => x * x * ( 3 - 2 * x ), ramp = ( a, b, x ) => ease( Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) ) );

export async function build( { THREE, renderer, width, height, theme, duration }, mode ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 26, width / height, 0.1, 80 );

	renderer.toneMapping = THREE.NeutralToneMapping;
	renderer.shadowMap.enabled = true;

	const lamp = new THREE.PointLight( 0xffffff, 100, 0, 2 );
	lamp.castShadow = true;
	lamp.shadow.mapSize.set( 1024, 1024 );
	scene.add( lamp, new THREE.HemisphereLight( 0x8090ff, 0x000000, 0.05 ) );

	// the road: a pool of asphalt that fades out, so that the clip has no edge
	const asphalt = new THREE.MeshStandardNodeMaterial( { color: 0xb0b0b8, roughness: 0.95, transparent: true } );
	asphalt.opacityNode = smoothstep( 0.5, 0.2, uv().sub( 0.5 ).length() );
	const road = new THREE.Mesh( new THREE.PlaneGeometry( 6.4, 6.4 ), asphalt );
	road.rotation.x = - Math.PI / 2;
	road.receiveShadow = true;
	scene.add( road );

	const lampPosition = uniform( new THREE.Vector3() ), yellow = new THREE.Color( theme.warn );

	// the sheeting: a matte base, and nearly all of the light sent back toward the lamp
	const sheeting = new THREE.MeshStandardNodeMaterial( { color: yellow, roughness: 0.9 } );
	const toLamp = lampPosition.sub( positionWorld ), toEye = cameraPosition.sub( positionWorld ).normalize();
	const lobe = dot( toEye, toLamp.normalize() ).max( 0 ).pow( 60 ), facing = dot( normalWorld, toLamp.normalize() ).max( 0 );
	sheeting.emissiveNode = vec3( yellow.r, yellow.g, yellow.b ).mul( lobe ).mul( facing ).mul( 260 ).div( toLamp.dot( toLamp ) );

	const post = new THREE.MeshStandardMaterial( { color: 0x8a8a92, roughness: 0.6, metalness: 0.6 } ), rim = new THREE.MeshStandardMaterial( { color: 0x111114, roughness: 0.9 } );

	const sign = ( x, material ) => {

		const group = new THREE.Group(), face = new THREE.Mesh( new THREE.BoxGeometry( 1.9, 1.9, 0.04 ), material ), back = new THREE.Mesh( new THREE.BoxGeometry( 2.1, 2.1, 0.03 ), rim );
		face.rotation.z = back.rotation.z = Math.PI / 4;
		face.position.set( 0, 2.9, 0.02 );
		back.position.set( 0, 2.9, 0 );

		const pole = new THREE.Mesh( new THREE.CylinderGeometry( 0.07, 0.07, 3, 16 ), post );
		pole.position.set( 0, 1.5, - 0.06 );

		group.add( face, back, pole );
		group.traverse( ( object ) => object.castShadow = object.receiveShadow = true );
		face.castShadow = false;
		group.position.x = x;
		scene.add( group );

	};

	sign( - 1.75, new THREE.MeshStandardMaterial( { color: yellow, roughness: 0.9 } ) );
	sign( 1.75, sheeting );

	const eye = new THREE.Vector3(), aside = new THREE.Vector3( 9, 8, 7 );

	return { scene, camera, update( t ) {

		// driving closer, slowly
		eye.set( 0, 1.7, 13 - ( mode === 'sweep' ? 0 : ( mode === 'end' ? t - duration : t ) * 0.12 ) );
		camera.position.copy( eye );
		camera.lookAt( 0, 2.35, 0 );

		const away = mode === 'sweep' ? ramp( 0.12, 0.5, t / duration ) - ramp( 0.72, 0.98, t / duration ) : 0;
		lamp.position.lerpVectors( eye, aside, away );
		lamp.position.y -= 0.5 * ( 1 - away ); // headlights sit under the eyes
		lampPosition.value.copy( lamp.position );

	} };

}

export default ( options ) => build( options, 'hook' );
