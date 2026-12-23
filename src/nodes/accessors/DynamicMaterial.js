import { DataTexture } from '../../textures/DataTexture.js';
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from '../../constants.js';

export const dynamicFeatures = [ 'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen' ];

// Texture slots are filled in this order.

export const dynamicMaps = [
	'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap',
	'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'specularIntensityMap', 'specularColorMap',
	'transmissionMap', 'thicknessMap', 'sheenColorMap', 'sheenRoughnessMap', 'iridescenceThicknessMap',
	'anisotropyMap', 'diffuseRoughnessMap'
];

export const dynamicSlotCount = 6;

let _emptyTexture = null;

const _slots = { textures: new Array( dynamicSlotCount ).fill( null ), indices: new Array( dynamicMaps.length ).fill( 0 ) };

/**
 * Assigns the distinct textures of a dynamic material to the texture slots. The result is reused by the next call.
 *
 * @private
 * @param {Material} material - The dynamic material.
 * @return {{textures: Array<Texture>, indices: Array<number>}} The texture of each slot and the slot of each map.
 * The slot is `dynamicSlotCount` for a missing map and `-1` if all slots are taken.
 */
export function getDynamicSlots( material ) {

	const { textures, indices } = _slots;

	let count = 0;

	for ( let i = 0; i < dynamicMaps.length; i ++ ) {

		const texture = material[ dynamicMaps[ i ] ];

		let index = dynamicSlotCount;

		if ( texture && texture.isTexture === true ) {

			index = 0;

			while ( index < count && textures[ index ] !== texture ) index ++;

			if ( index === dynamicSlotCount ) index = - 1;
			else if ( index === count ) textures[ count ++ ] = texture;

		}

		indices[ i ] = index;

	}

	while ( count < dynamicSlotCount ) textures[ count ++ ] = getEmptyTexture();

	return _slots;

}

/**
 * Returns the texture of empty slots.
 *
 * @private
 * @return {DataTexture} The texture.
 */
export function getEmptyTexture() {

	if ( _emptyTexture === null ) {

		_emptyTexture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
		_emptyTexture.magFilter = LinearFilter;
		_emptyTexture.minFilter = LinearMipmapLinearFilter;
		_emptyTexture.wrapS = _emptyTexture.wrapT = RepeatWrapping;
		_emptyTexture.needsUpdate = true;

	}

	return _emptyTexture;

}
