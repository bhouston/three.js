import { Box3, BoxGeometry, Color, CubeCamera, CubeRenderTarget, DefaultLoadingManager, DirectionalLight, Group, HalfFloatType, MathUtils, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Sphere, SphereGeometry, Vector3 } from 'three/webgpu';
import { GLTFLoader } from '../loaders/GLTFLoader.js';
import { SkyMesh } from '../objects/SkyMesh.js';

const SPONZA_URL = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Sponza/glTF/Sponza.gltf';
const assets = new URL( '../../models/gltf/GI/', import.meta.url );

const presets = [
	{ id: 'sponza', name: 'Sponza', description: 'Compare interior shadows, sky lighting, and throughput in a detailed scene.' },
	{ id: 'room', name: 'Lighting Room', description: 'Compare point, spot, and emissive lighting on neutral surfaces.' },
	{ id: 'cornell', name: 'Cornell Room', description: 'Look for red and green bleed from the walls onto the blocks.' },
	{ id: 'emissive', name: 'Emissive Room', description: 'Compare two emissive sources and indirect shadows in the path-traced benchmark room.' },
	{ id: 'divider', name: 'Thin Divider', description: 'The floor on the right should stay dark. Look for green light leaking under or through the divider.' },
	{ id: 'window', name: 'Window Light', description: 'A warm light enters through a small opening and bounces onto the walls and ceiling.' },
	{ id: 'reveal', name: 'Around the Corner', description: 'Walk around the corner or jump to the reveal view and watch the indirect light settle.' },
	{ id: 'warehouse', name: 'Warehouse', description: 'Compare throughput and cache coverage among 360 crates. Jump to the other aisle to test recovery.' }
];

export function selectGIScene() {

	const url = new URL( location.href );
	const preset = presets.find( ( entry ) => entry.id === url.searchParams.get( 'scene' ) ) ?? presets[ 0 ];
	const select = document.getElementById( 'gi-scene' );

	for ( const { id, name } of presets ) select.add( new Option( name, id ) );

	select.value = preset.id;
	document.getElementById( 'gi-description' ).textContent = preset.description;

	// Each preset starts with fresh GI caches and a repeatable camera pose.
	select.addEventListener( 'change', () => {

		if ( select.value === 'sponza' ) url.searchParams.delete( 'scene' );
		else url.searchParams.set( 'scene', select.value );
		location.assign( url.href );

	} );

	return preset;

}

export async function loadGIScene( preset ) {

	const url = preset.id === 'sponza' ? SPONZA_URL : new URL( preset.id + '.gltf', assets ).href;

	try {

		return ( await new GLTFLoader().loadAsync( url ) ).scene;

	} catch ( error ) {

		document.getElementById( 'gi-description' ).textContent = `Could not load ${ preset.name }. Choose another scene to continue.`;
		throw error;

	}

}

// Lists a costly setup step in the loading screen, which follows the default loading manager.

export async function reportGISetup( name, step ) {

	DefaultLoadingManager.itemStart( name );

	// the step blocks the page, so the loading screen draws first

	await new Promise( ( resolve ) => setTimeout( resolve, 30 ) );

	try {

		return step();

	} finally {

		DefaultLoadingManager.itemEnd( name );

	}

}

export function frameGIScene( camera, controls, pose ) {

	if ( pose === undefined ) return;

	camera.position.set( ...pose.eye );
	camera.fov = pose.fov;
	camera.updateProjectionMatrix();
	controls.lookAt( ...pose.target );

}

export function setupGIViews( root, camera, controls ) {

	const { camera: start, reveal } = root.userData;
	frameGIScene( camera, controls, start );

	if ( reveal === undefined ) return;

	const button = document.getElementById( 'gi-reveal' );
	button.hidden = false;
	let revealed = false;
	button.addEventListener( 'click', () => {

		revealed = ! revealed;
		frameGIScene( camera, controls, revealed ? reveal : start );
		button.textContent = revealed ? 'Start view' : 'Reveal view';

	} );

}

export function setupGILights( root ) {

	const lights = [];

	root.traverse( ( object ) => {

		if ( ! object.isPointLight && ! object.isSpotLight ) return;

		object.castShadow = true;
		object.shadow.camera.near = 0.05;
		if ( object.distance > 0 ) object.shadow.camera.far = object.distance;
		object.shadow.camera.updateProjectionMatrix();
		lights.push( object );

	} );

	return lights;

}

// The Cornell box of webgpu_surfels_baking: open at the front, so that the sun and the sky light it next to the emissive panel.
export function createCornellBox() {

	const root = new Group();

	const wallMaterial = new MeshStandardNodeMaterial( { color: 0xcccccc } );
	const redMaterial = new MeshStandardNodeMaterial( { color: 0xff0000 } );
	const greenMaterial = new MeshStandardNodeMaterial( { color: 0x00ff00 } );
	const objectMaterial = new MeshStandardNodeMaterial( { color: 0xeeeeee } );
	const sphereMaterial = new MeshStandardNodeMaterial( { color: 0x0044ff, roughness: 0.15 } );
	const lightMaterial = new MeshStandardNodeMaterial( { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 100 } );

	function add( geometry, material, x, y, z, rx = 0, ry = 0 ) {

		const mesh = new Mesh( geometry, material );
		mesh.position.set( x, y, z );
		mesh.rotation.set( rx, ry, 0 );
		root.add( mesh );

	}

	add( new PlaneGeometry( 6, 6 ), wallMaterial, 0, 0, 0, - Math.PI / 2 ); // floor
	add( new PlaneGeometry( 6, 6 ), wallMaterial, 0, 5, 0, Math.PI / 2 ); // ceiling
	add( new PlaneGeometry( 6, 5 ), wallMaterial, 0, 2.5, - 3 ); // back wall
	add( new PlaneGeometry( 6, 5 ), redMaterial, - 3, 2.5, 0, 0, Math.PI / 2 ); // left wall
	add( new PlaneGeometry( 6, 5 ), greenMaterial, 3, 2.5, 0, 0, - Math.PI / 2 ); // right wall

	add( new BoxGeometry( 1.2, 2.5, 1.2 ), objectMaterial, - 0.8, 1.25, - 0.8, 0, Math.PI / 8 );
	add( new SphereGeometry( 0.65, 32, 32 ), sphereMaterial, 1, 0.65, 0.5 );
	add( new PlaneGeometry( 2, 2 ), lightMaterial, 0, 4.99, 0, Math.PI / 2 );

	// The camera looks north into the box, on a winter morning.

	root.userData.camera = { eye: [ 0, 2.5, 8.75 ], target: [ 0, 2.5, 0 ], fov: 50 };
	root.userData.sun = { north: new Vector3( 0, 0, - 1 ), declination: - 20, hour: 8.5 };

	return root;

}

const _sunColor = /*@__PURE__*/ new Color( 0xfff2dc );
const _horizonColor = /*@__PURE__*/ new Color( 0xff8a3c );

// The sky and the sun of a scene, at 40 degrees north. The sun follows the time of day: it rises in the east,
// passes south at noon and sets in the west, lower in winter than in summer. The sky is on layer 1 and is
// captured as the environment of the scene.
export function setupGISun( scene, renderer, root, north, declination ) {

	const latitude = MathUtils.degToRad( 40 ), tilt = MathUtils.degToRad( declination );
	const east = new Vector3( - north.z, 0, north.x ), up = new Vector3( 0, 1, 0 );

	const sky = new SkyMesh();
	sky.scale.setScalar( 450 );
	sky.rayleigh.value = 2;
	sky.mieCoefficient.value = 0.025;
	sky.cloudSpeed.value = 0;
	sky.showSunDisc.value = false;
	sky.layers.set( 1 );

	const bounds = new Box3().setFromObject( root ).getBoundingSphere( new Sphere() );

	const sun = new DirectionalLight();
	sun.castShadow = true;
	sun.shadow.mapSize.setScalar( 2048 );
	sun.shadow.normalBias = bounds.radius * 0.004;
	sun.target.position.copy( bounds.center );

	const shadowCamera = sun.shadow.camera;
	shadowCamera.left = shadowCamera.bottom = - bounds.radius;
	shadowCamera.right = shadowCamera.top = bounds.radius;
	shadowCamera.near = bounds.radius * 0.1;
	shadowCamera.far = bounds.radius * 4;
	shadowCamera.updateProjectionMatrix();

	scene.add( sky, sun, sun.target );

	const cubeCamera = new CubeCamera( 1, 1000, new CubeRenderTarget( 64, { type: HalfFloatType } ) );
	cubeCamera.layers.set( 1 );
	scene.environment = cubeCamera.renderTarget.texture;

	const direction = new Vector3(), captured = new Vector3();
	let angles = null;

	// Overrides the time of day with an elevation and an azimuth clockwise from north, in degrees. Pass null to follow the hour again.
	function setAngles( elevation, azimuth ) {

		angles = elevation === null ? null : [ MathUtils.degToRad( elevation ), MathUtils.degToRad( azimuth ) ];

	}

	// Returns whether the sun moved.
	function update( hour ) {

		// the hour angle is zero at noon and turns by 15 degrees per hour

		const angle = MathUtils.degToRad( ( hour - 12 ) * 15 );
		let toEast = - Math.cos( tilt ) * Math.sin( angle );
		let toNorth = Math.cos( latitude ) * Math.sin( tilt ) - Math.sin( latitude ) * Math.cos( tilt ) * Math.cos( angle );
		let toZenith = Math.sin( latitude ) * Math.sin( tilt ) + Math.cos( latitude ) * Math.cos( tilt ) * Math.cos( angle );

		if ( angles !== null ) {

			toEast = Math.cos( angles[ 0 ] ) * Math.sin( angles[ 1 ] );
			toNorth = Math.cos( angles[ 0 ] ) * Math.cos( angles[ 1 ] );
			toZenith = Math.sin( angles[ 0 ] );

		}

		direction.set( 0, 0, 0 ).addScaledVector( east, toEast ).addScaledVector( north, toNorth ).addScaledVector( up, toZenith );

		// a low sun is warmer and fades out at the horizon

		sun.color.lerpColors( _horizonColor, _sunColor, MathUtils.smoothstep( direction.y, 0, 0.5 ) );
		sun.intensity = MathUtils.smoothstep( direction.y, 0, 0.15 ) * 40;
		sun.position.copy( direction ).multiplyScalar( bounds.radius * 2 ).add( bounds.center );

		const moved = sky.sunPosition.value.equals( direction ) === false;
		sky.sunPosition.value.copy( direction );

		// capture the environment again when the sun moved by more than half a degree

		if ( direction.angleTo( captured ) > 0.0087 ) {

			captured.copy( direction );
			cubeCamera.update( renderer, scene );

		}

		return moved;

	}

	return { sky, sun, direction, environment: cubeCamera.renderTarget.texture, update, setAngles };

}
