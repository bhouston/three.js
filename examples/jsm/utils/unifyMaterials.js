import { DataTexture, HalfFloatType, UnsignedByteType } from 'three';

// white keeps the value of the material

const _white = new Uint8Array( [ 255, 255, 255, 255 ] );

// ( 0.5, 0.5, 1, 1 ) in half floats, 8 bits can't represent an exact flat normal

const _flatNormal = new Uint16Array( [ 0x3800, 0x3800, 0x3c00, 0x3c00 ] );

const _maps = {
	map: _white,
	normalMap: _flatNormal,
	roughnessMap: _white,
	metalnessMap: _white,
	aoMap: _white,
	emissiveMap: _white
};

// the renderer builds separate shaders for zero and non-zero values of these properties, even if the code is identical

const _values = [
	'roughness', 'metalness', 'emissiveIntensity', 'aoMapIntensity', 'envMapIntensity',
	'clearcoatRoughness', 'sheenRoughness', 'specularIntensity'
];

// the shader skips these features at runtime for materials that don't use them

const _dynamicFeatures = [
	'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen'
];

// these features require a separate render pass

const _features = [ 'dispersion', 'transmission' ];

const _epsilon = 1e-6;

const _placeholders = new Map();

// the shader does not sample placeholders

class PlaceholderTexture extends DataTexture {

	get isPlaceholderTexture() {

		return true;

	}

}

/**
 * Reduces the number of shaders of the given 3D object by giving similar materials the
 * same set of maps and features. Missing maps are replaced with 1x1 textures, so the
 * materials look the same as before. This shortens the startup time of scenes with many
 * different materials. {@link WebGPURenderer} skips the maps and features that a material
 * does not use at runtime, see {@link MeshStandardMaterial#dynamicFeatures}.
 *
 * Only instances of {@link MeshStandardMaterial} and {@link MeshPhysicalMaterial} are
 * processed, and they are modified in place. Materials with a different render state,
 * transmission or other types of maps are not unified with each other. Plain materials
 * without maps or physical features keep their own shader.
 * Textures of the same type only share a shader if they use the same filters, wrapping
 * and uv channel. Normal maps must also have the same format.
 *
 * Call this function before the first render, and again for the entire scene when objects
 * are added. New objects reuse the existing shaders unless they introduce a new type of map.
 * To avoid that, add an invisible mesh whose material has all expected maps to the scene.
 *
 * ```js
 * const gltf = await loader.loadAsync( 'model.glb' );
 * scene.add( gltf.scene );
 * unifyMaterials( scene );
 * ```
 *
 * @three_import import { unifyMaterials } from 'three/addons/utils/unifyMaterials.js';
 *
 * @param {Object3D} object - The 3D object whose materials should be unified.
 */
function unifyMaterials( object ) {

	const geometries = new Map(); // material -> geometries
	const groups = new Map(); // group key -> materials

	object.traverse( ( { isMesh, geometry, material } ) => {

		if ( isMesh !== true ) return;

		for ( const entry of Array.isArray( material ) ? material : [ material ] ) {

			if ( entry.type !== 'MeshStandardMaterial' && entry.type !== 'MeshPhysicalMaterial' ) continue;

			if ( geometries.has( entry ) === false ) {

				geometries.set( entry, new Set() );

				const key = getGroupKey( entry );

				if ( groups.has( key ) === false ) groups.set( key, [] );

				groups.get( key ).push( entry );

			}

			geometries.get( entry ).add( geometry );

		}

	} );

	for ( const materials of groups.values() ) {

		unifyGroup( materials, geometries );

	}

}

function unifyGroup( materials, geometries ) {

	for ( const name in _maps ) {

		const source = materials.find( material => material[ name ] !== null );

		if ( source === undefined ) continue;

		const texture = source[ name ];
		const uvName = texture.channel === 0 ? 'uv' : `uv${ texture.channel }`;

		for ( const material of materials ) {

			if ( material[ name ] !== null ) continue;

			const hasUV = [ ...geometries.get( material ) ].every( geometry => geometry.hasAttribute( uvName ) );

			if ( hasUV ) {

				material[ name ] = getPlaceholder( _maps[ name ], texture );
				material.needsUpdate = true;

			}

		}

	}

	unifyFeatures( materials );

	for ( const name of _values ) {

		if ( materials.some( material => material[ name ] > 0 ) === false ) continue;

		for ( const material of materials ) {

			if ( material[ name ] === 0 ) {

				material[ name ] = _epsilon;
				material.needsUpdate = true;

			}

		}

	}

}

function unifyFeatures( materials ) {

	// only what some of the materials don't use needs a branch, and existing branches are kept so the shader is not rebuilt

	const isUsed = value => value > 0 || ( value && value.isTexture === true && value.isPlaceholderTexture !== true );

	const names = [ ..._dynamicFeatures, ...Object.keys( _maps ) ].filter( name => {

		if ( materials.some( ( { dynamicFeatures } ) => dynamicFeatures !== null && dynamicFeatures.includes( name ) ) ) return true;

		const count = materials.filter( material => isUsed( material[ name ] ) ).length;

		return count > 0 && count < materials.length;

	} );

	if ( names.length === 0 ) return;

	for ( const material of materials ) {

		if ( material.dynamicFeatures !== null && material.dynamicFeatures.join() === names.join() ) continue;

		material.dynamicFeatures = names;
		material.needsUpdate = true;

	}

}

function getGroupKey( material ) {

	const features = _features.filter( name => material[ name ] > 0 );
	const hasFeatures = [ ..._features, ..._dynamicFeatures ].some( name => material[ name ] > 0 );
	const hasMaps = Object.keys( _maps ).some( name => material[ name ] !== null );

	const key = [
		material.type,
		material.side,
		material.blending,
		material.transparent,
		material.alphaTest > 0,
		material.alphaHash,
		material.flatShading,
		material.vertexColors,
		material.wireframe,
		...features
	];

	// plain materials without maps keep their cheaper shader

	if ( hasMaps === false && hasFeatures === false ) key.push( 'plain' );

	for ( const name in material ) {

		if ( name.endsWith( 'Map' ) && name in _maps === false && material[ name ] !== null ) key.push( name );

	}

	// a normal map disables the bump map

	if ( material.bumpMap !== null ) key.push( material.normalMap !== null );

	return key.join();

}

function getPlaceholder( data, { mapping, channel, wrapS, wrapT, magFilter, minFilter, colorSpace } ) {

	// the sampler settings must match the actual texture, otherwise the shader is not shared

	const key = [ data, mapping, channel, wrapS, wrapT, magFilter, minFilter, colorSpace ].join();

	let placeholder = _placeholders.get( key );

	if ( placeholder === undefined ) {

		placeholder = new PlaceholderTexture( data, 1, 1 );
		placeholder.type = data === _flatNormal ? HalfFloatType : UnsignedByteType;
		placeholder.mapping = mapping;
		placeholder.channel = channel;
		placeholder.wrapS = wrapS;
		placeholder.wrapT = wrapT;
		placeholder.magFilter = magFilter;
		placeholder.minFilter = minFilter;
		placeholder.colorSpace = colorSpace;
		placeholder.needsUpdate = true;

		_placeholders.set( key, placeholder );

	}

	return placeholder;

}

export { unifyMaterials };
