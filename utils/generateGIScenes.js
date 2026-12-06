// Regenerate the shared fixtures with node utils/generateGIScenes.js.
import { readFile, writeFile } from 'node:fs/promises';
import { BoxGeometry, Color, PerspectiveCamera, Quaternion, Vector3 } from '../src/Three.js';

const assets = new URL( '../examples/models/gltf/GI/', import.meta.url );
const readJSON = async ( path ) => JSON.parse( await readFile( new URL( path, import.meta.url ), 'utf8' ) );
const color = ( hex ) => new Color( hex ).toArray();
const neutral = [ 0.66, 0.66, 0.66 ];
const box = ( name, min, max, albedo = neutral, emission ) => ( { name, min, max, albedo, emission } );
const instancedBox = ( instanceGroup, ...args ) => ( { ...box( ...args ), instanceGroup } );
const pose = ( eye, target, fov = 50 ) => ( { eye, target, fov } );

const lightingRoom = {
	camera: pose( [ 0, 2.65, 7.25 ], [ 0, 2.1, - 2 ] ),
	boxes: [
		box( 'Floor', [ - 4.5, - 0.2, - 5 ], [ 4.5, 0, 3 ], color( 0xa5a5a5 ) ),
		box( 'Ceiling', [ - 4.5, 5, - 5 ], [ 4.5, 5.2, 3 ], color( 0xb5b5b5 ) ),
		box( 'Back wall', [ - 4.5, 0, - 5.2 ], [ 4.5, 5, - 5 ], color( 0xb5b5b5 ) ),
		box( 'Left wall', [ - 4.7, 0, - 5 ], [ - 4.5, 5, 3 ], color( 0xa5a5a5 ) ),
		box( 'Right wall', [ 4.5, 0, - 5 ], [ 4.7, 5, 3 ], color( 0xa5a5a5 ) ),
		box( 'Tall block', [ - 1.8, 0, - 3.4 ], [ - 0.4, 2, - 2 ], color( 0xb0b0b0 ) ),
		box( 'Short block', [ 0.95, 0, - 2.75 ], [ 2.55, 0.85, - 1.35 ], color( 0xc4c4c4 ) ),
		box( 'Mint emitter', [ - 3.55, 2.4, - 4.93 ], [ - 1.95, 3.2, - 4.83 ], color( 0x222222 ), color( 0x42ffd3 ).map( ( n ) => n * 3 ) )
	],
	lights: [
		{ name: 'Point Light', type: 'point', color: color( 0xff9955 ), position: [ - 2.5, 2.1, - 1.4 ], intensity: 50, range: 9 },
		{ name: 'Spot Light', type: 'spot', color: color( 0x6273ff ), position: [ 2.9, 4.65, - 0.35 ], target: [ 1.4, 0.6, - 3.8 ], intensity: 150, range: 10, outerAngle: Math.PI / 5, innerAngle: Math.PI * 0.6 / 5 }
	]
};

const cornell = {
	camera: pose( [ 0, 1.65, 5.8 ], [ 0, 1.55, - 1 ] ),
	boxes: [
		box( 'Floor', [ - 2.5, - 0.2, - 3 ], [ 2.5, 0, 2 ] ),
		box( 'Ceiling', [ - 2.5, 3.2, - 3 ], [ 2.5, 3.4, 2 ] ),
		box( 'Back wall', [ - 2.5, 0, - 3.2 ], [ 2.5, 3.2, - 3 ] ),
		box( 'Red wall', [ - 2.65, 0, - 3 ], [ - 2.5, 3.2, 2 ], [ 0.76, 0.055, 0.035 ] ),
		box( 'Green wall', [ 2.5, 0, - 3 ], [ 2.65, 3.2, 2 ], [ 0.06, 0.57, 0.15 ] ),
		box( 'Tall block', [ - 1.3, 0, - 2.1 ], [ - 0.1, 1.55, - 0.85 ] ),
		box( 'Low block', [ 0.55, 0, - 1.15 ], [ 1.75, 0.72, 0.25 ] ),
		box( 'Ceiling emitter', [ - 0.68, 3.09, - 1.35 ], [ 0.68, 3.18, - 0.25 ], [ 0, 0, 0 ], [ 8, 7.4, 6.7 ] )
	]
};

const windowRoom = {
	camera: pose( [ 2.9, 1.65, 3.2 ], [ - 0.55, 1.35, - 2.5 ], 57 ),
	boxes: [
		box( 'Floor', [ - 3.5, - 0.2, - 4 ], [ 3.5, 0, 4 ] ),
		box( 'Ceiling', [ - 3.5, 3.5, - 4 ], [ 3.5, 3.7, 4 ] ),
		box( 'Back wall', [ - 3.5, 0, 4 ], [ 3.5, 3.5, 4.24 ] ),
		box( 'Left wall', [ - 3.7, 0, - 4 ], [ - 3.5, 3.5, 4 ], [ 0.63, 0.33, 0.15 ] ),
		box( 'Right wall', [ 3.5, 0, - 4 ], [ 3.7, 3.5, 4 ] ),
		box( 'Below window', [ - 3.5, 0, - 4.28 ], [ 3.5, 2.02, - 4 ] ),
		box( 'Above window', [ - 3.5, 2.86, - 4.28 ], [ 3.5, 3.5, - 4 ] ),
		box( 'Left of window', [ - 3.5, 2.02, - 4.28 ], [ - 1.3, 2.86, - 4 ] ),
		box( 'Right of window', [ - 0.36, 2.02, - 4.28 ], [ 3.5, 2.86, - 4 ] ),
		box( 'Blue bench', [ 0.55, 0, - 1.25 ], [ 2.3, 0.57, - 0.55 ], [ 0.08, 0.23, 0.64 ] )
	],
	lights: [
		{ name: 'Window light', type: 'spot', color: [ 1, 0.82, 0.59 ], position: [ - 1.65, 3.5, - 7 ], target: [ 0, 0, - 0.1 ], intensity: 1900, range: 20, outerAngle: 0.24, innerAngle: 0.22 }
	]
};

const reveal = {
	camera: pose( [ - 2.65, 1.65, 2.9 ], [ - 2.65, 1.55, - 3 ], 57 ),
	reveal: pose( [ - 1.2, 1.65, - 3 ], [ 3.9, 1.55, - 3.4 ], 57 ),
	boxes: [
		box( 'Floor', [ - 4.5, - 0.2, - 5 ], [ 5.5, 0, 4 ] ),
		box( 'Ceiling', [ - 4.5, 3.3, - 5 ], [ 5.5, 3.5, 4 ] ),
		box( 'Far wall', [ - 4.5, 0, - 5.2 ], [ 5.5, 3.3, - 5 ] ),
		box( 'Entry wall', [ - 4.5, 0, 4 ], [ 5.5, 3.3, 4.2 ] ),
		box( 'Left wall', [ - 4.7, 0, - 5 ], [ - 4.5, 3.3, 4 ] ),
		box( 'Right wall', [ 5.5, 0, - 5 ], [ 5.7, 3.3, 4 ], [ 0.15, 0.48, 0.41 ] ),
		box( 'Corner wall', [ - 0.7, 0, - 1.8 ], [ - 0.35, 3.3, 4 ], [ 0.54, 0.62, 0.67 ] ),
		box( 'Entry ceiling emitter', [ - 3.3, 3.16, 0.5 ], [ - 2.1, 3.25, 2.1 ], [ 0, 0, 0 ], [ 3.8, 2.4, 1.45 ] ),
		box( 'Hidden ceiling emitter', [ 2.1, 3.15, - 4 ], [ 4.25, 3.25, - 2.45 ], [ 0, 0, 0 ], [ 1.4, 4.8, 6.3 ] ),
		box( 'Low plinth', [ 2.2, 0, - 3.9 ], [ 3.4, 0.9, - 2.7 ], [ 0.72, 0.39, 0.14 ] ),
		box( 'High plinth', [ 3.7, 0, - 1.7 ], [ 4.8, 1.65, - 0.65 ] )
	]
};

const warehouse = {
	camera: pose( [ 0, 2, 11 ], [ 0, 1.6, - 4 ], 57 ),
	reveal: pose( [ 5.25, 1.9, - 9.2 ], [ 5.25, 1.65, 3 ], 57 ),
	boxes: [
		box( 'Floor', [ - 8, - 0.25, - 12 ], [ 8, 0, 12 ], [ 0.42, 0.44, 0.48 ] ),
		box( 'Ceiling', [ - 8, 5, - 12 ], [ 8, 5.25, 12 ] ),
		box( 'Back wall', [ - 8, 0, - 12.25 ], [ 8, 5, - 12 ] ),
		box( 'Left wall', [ - 8.25, 0, - 12 ], [ - 8, 5, 12 ] ),
		box( 'Right wall', [ 8, 0, - 12 ], [ 8.25, 5, 12 ] )
	],
	lights: [
		{ name: 'Front light', type: 'point', position: [ 0, 4.2, 6 ], color: [ 1, 0.77, 0.54 ], intensity: 115, range: 13 },
		{ name: 'Back light', type: 'point', position: [ 0, 4.2, - 6 ], color: [ 0.43, 0.63, 1 ], intensity: 130, range: 13 }
	]
};

const crateColors = [[ 0.59, 0.3, 0.12 ], [ 0.28, 0.47, 0.58 ], [ 0.59, 0.59, 0.47 ]];
for ( let aisle = 0; aisle < 6; aisle ++ ) {

	const x = ( aisle - 2.5 ) * 2.45 + ( aisle < 3 ? - 0.35 : 0.35 );

	for ( let tier = 0; tier < 4; tier ++ ) {

		const y = tier * 0.94;

		for ( let row = 0; row < 15; row ++ ) {

			const z = row * 1.28 - 10.8;
			const h = 0.33 + ( ( row * 13 + tier * 7 + aisle * 3 ) % 13 ) * 0.033;
			// Keep each crate batch local so the renderer can still cull unused rack sections.
			warehouse.boxes.push( instancedBox( `${ aisle }:${ Math.floor( row / 5 ) }`, 'Crate', [ x - 0.62, y + 0.12, z ], [ x + 0.62, y + 0.12 + h, z + 0.9 ], crateColors[ ( row + tier + aisle ) % 3 ] ) );

		}

		warehouse.boxes.push( instancedBox( aisle, 'Shelf', [ x - 0.71, y, - 11 ], [ x + 0.71, y + 0.12, 8.2 ], [ 0.22, 0.24, 0.27 ] ) );

	}

	for ( const z of [ - 10.95, - 4.55, 1.85, 8.15 ] ) {

		for ( const dx of [ - 0.7, 0.7 ] ) {

			warehouse.boxes.push( instancedBox( aisle, 'Rack post', [ x + dx - 0.04, 0, z - 0.04 ], [ x + dx + 0.04, 3.8, z + 0.04 ], [ 0.23, 0.27, 0.3 ] ) );

		}

	}

}

for ( const [ name, fixture ] of Object.entries( {
	room: lightingRoom,
	emissive: await readJSON( '../test/benchmarks/panel-gi/room.json' ),
	divider: await readJSON( '../test/benchmarks/gi-comparison/divider.json' ),
	cornell,
	window: windowRoom,
	reveal,
	warehouse
} ) ) {

	await writeFile( new URL( name + '.gltf', assets ), exportRoom( fixture ) );

}

function exportRoom( { camera, reveal, boxes, lights = [] } ) {

	const cube = new BoxGeometry();
	const attributes = [ cube.attributes.position, cube.attributes.normal, cube.attributes.uv, cube.index ];
	const data = attributes.map( ( attribute ) => Buffer.from( attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength ) );
	let byteOffset = data.reduce( ( offset, part ) => offset + part.length, 0 );
	const extensions = new Set();
	const nodes = [], materials = [], meshes = [], cameras = [];
	const materialIndices = new Map(), instanceGroups = new Map();
	const gltf = {
		asset: { version: '2.0', generator: 'three.js generateGIScenes.js' },
		scene: 0,
		scenes: [ { nodes: [], extras: { camera, reveal } } ],
		nodes, meshes, materials, cameras,
		buffers: [],
		bufferViews: data.map( ( part, i ) => ( {
			buffer: 0,
			byteOffset: data.slice( 0, i ).reduce( ( sum, bytes ) => sum + bytes.length, 0 ),
			byteLength: part.length,
			target: i === 3 ? 34963 : 34962
		} ) ),
		accessors: [
			{ bufferView: 0, componentType: 5126, count: cube.attributes.position.count, type: 'VEC3', min: [ - 0.5, - 0.5, - 0.5 ], max: [ 0.5, 0.5, 0.5 ] },
			{ bufferView: 1, componentType: 5126, count: cube.attributes.normal.count, type: 'VEC3' },
			{ bufferView: 2, componentType: 5126, count: cube.attributes.uv.count, type: 'VEC2' },
			{ bufferView: 3, componentType: 5123, count: cube.index.count, type: 'SCALAR' }
		]
	};

	for ( const { name, min, max, albedo, emission, instanceGroup } of boxes ) {

		const key = JSON.stringify( [ albedo, emission ] );
		let mesh = materialIndices.get( key );
		if ( mesh === undefined ) {

			const material = { pbrMetallicRoughness: { baseColorFactor: [ ...albedo, 1 ], metallicFactor: 0, roughnessFactor: 1 } };
			if ( emission ) {

				const strength = Math.max( 1, ...emission );
				material.emissiveFactor = emission.map( ( value ) => value / strength );
				if ( strength > 1 ) {

					extensions.add( 'KHR_materials_emissive_strength' );
					material.extensions = { KHR_materials_emissive_strength: { emissiveStrength: strength } };

				}

			}

			mesh = meshes.length;
			materialIndices.set( key, mesh );
			materials.push( material );
			meshes.push( { primitives: [ { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: mesh } ] } );

		}

		const translation = min.map( ( n, i ) => ( n + max[ i ] ) / 2 );
		const scale = min.map( ( n, i ) => max[ i ] - n );

		if ( instanceGroup !== undefined ) {

			const groupKey = mesh + ':' + instanceGroup;
			if ( ! instanceGroups.has( groupKey ) ) instanceGroups.set( groupKey, { name, mesh, translations: [], scales: [] } );

			const group = instanceGroups.get( groupKey );
			group.translations.push( ...translation );
			group.scales.push( ...scale );

		} else {

			nodes.push( { name, mesh, translation, scale } );

		}

	}

	if ( instanceGroups.size > 0 ) {

		const extension = 'EXT_mesh_gpu_instancing';
		extensions.add( extension );
		gltf.extensionsRequired = [ extension ];

		const addAttribute = ( values ) => {

			const array = new Float32Array( values );
			const part = Buffer.from( array.buffer );
			const bufferView = gltf.bufferViews.length;
			gltf.bufferViews.push( { buffer: 0, byteOffset, byteLength: part.length, target: 34962 } );
			byteOffset += part.length;
			data.push( part );

			return gltf.accessors.push( { bufferView, componentType: 5126, count: values.length / 3, type: 'VEC3' } ) - 1;

		};

		for ( const { name, mesh, translations, scales } of instanceGroups.values() ) {

			const attributes = { TRANSLATION: addAttribute( translations ), SCALE: addAttribute( scales ) };
			nodes.push( { name, mesh, extensions: { [ extension ]: { attributes } } } );

		}

	}

	if ( lights.length > 0 ) {

		extensions.add( 'KHR_lights_punctual' );
		gltf.extensions = { KHR_lights_punctual: { lights: [] } };

		for ( const { name, type, color, position, target, intensity, range, outerAngle, innerAngle } of lights ) {

			const light = { name, type, color, intensity, range };
			const node = { name, translation: position, extensions: { KHR_lights_punctual: { light: gltf.extensions.KHR_lights_punctual.lights.length } } };
			if ( type === 'spot' ) {

				light.spot = { innerConeAngle: innerAngle, outerConeAngle: outerAngle };
				const direction = new Vector3().fromArray( target ).sub( new Vector3().fromArray( position ) ).normalize();
				node.rotation = new Quaternion().setFromUnitVectors( new Vector3( 0, 0, - 1 ), direction ).toArray();

			}

			nodes.push( node );
			gltf.extensions.KHR_lights_punctual.lights.push( light );

		}

	}

	for ( const [ name, view ] of [[ 'Start view', camera ], [ 'Reveal view', reveal ]] ) {

		if ( ! view ) continue;

		const lens = new PerspectiveCamera( view.fov, 1, 0.1, 500 );
		lens.position.fromArray( view.eye );
		lens.lookAt( ...view.target );
		nodes.push( { name, camera: cameras.length, translation: view.eye, rotation: lens.quaternion.toArray() } );
		cameras.push( { name, type: 'perspective', perspective: { yfov: view.fov * Math.PI / 180, znear: 0.1, zfar: 500 } } );

	}

	const buffer = Buffer.concat( data );
	gltf.buffers = [ { byteLength: buffer.length, uri: 'data:application/octet-stream;base64,' + buffer.toString( 'base64' ) } ];
	gltf.scenes[ 0 ].nodes = nodes.map( ( _, i ) => i );
	if ( extensions.size > 0 ) gltf.extensionsUsed = [ ...extensions ];

	return JSON.stringify( gltf, null, '\t' ) + '\n';

}
