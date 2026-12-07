import { GLTFLoader } from '../loaders/GLTFLoader.js';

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
