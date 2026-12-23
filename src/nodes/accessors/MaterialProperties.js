import { dynamicFeatures, dynamicMaps, dynamicSlotCount, getDynamicSlots, getEmptyTexture } from './DynamicMaterial.js';
import { Matrix4 } from '../../math/Matrix4.js';
import { Vector2 } from '../../math/Vector2.js';
import { uniform } from '../core/UniformNode.js';
import { array } from '../core/ArrayNode.js';
import { If, vec4 } from '../tsl/TSLBase.js';
import { uniformTexture } from './TextureNode.js';

const _m1 = /*@__PURE__*/ new Matrix4();

/**
 * TSL object that represents the refraction ratio of the material used for rendering the current object.
 *
 * @tsl
 * @type {UniformNode<float>}
 */
export const materialRefractionRatio = /*@__PURE__*/ uniform( 0 ).onReference( ( { material } ) => material ).onObjectUpdate( ( { material } ) => material.refractionRatio );

/**
 * TSL object that represents the intensity of environment maps of PBR materials.
 * When `material.envMap` is set, the value is `material.envMapIntensity` otherwise `scene.environmentIntensity`.
 *
 * @tsl
 * @type {Node<float>}
 */
export const materialEnvIntensity = /*@__PURE__*/ uniform( 1 ).onReference( ( { material } ) => material ).onObjectUpdate( function ( { material, scene } ) {

	return material.envMap ? material.envMapIntensity : scene.environmentIntensity;

} );

/**
 * TSL object that represents the rotation of environment maps.
 * When `material.envMap` is set, the value is `material.envMapRotation`.
 * `scene.environmentRotation` controls the rotation of `scene.environment` or `scene.environmentNode` instead.
 *
 * @tsl
 * @type {Node<mat4>}
 */
export const materialEnvRotation = /*@__PURE__*/ uniform( new Matrix4() ).onReference( function ( frame ) {

	return frame.material;

} ).onObjectUpdate( function ( { material, scene } ) {

	const hasSceneEnvironment = ( scene.environment !== null ) || ( scene.environmentNode && scene.environmentNode.isNode );
	const rotation = ( hasSceneEnvironment && material.envMap === null ) ? scene.environmentRotation : material.envMapRotation;

	if ( rotation ) {

		// note: since the matrix is orthonormal, we can use the more-efficient transpose() in lieu of invert()
		_m1.makeRotationFromEuler( rotation ).transpose();

	} else {

		_m1.identity();

	}

	return _m1;

} );

const _featureNodes = /*@__PURE__*/ dynamicFeatures.map( name => name + 'Node' );

// A bit field with the features that the current material uses.

const _materialFeatures = /*@__PURE__*/ uniform( 0, 'uint' ).onReference( ( { material } ) => material ).onObjectUpdate( ( { material } ) => {

	let bits = 0;

	for ( let i = 0; i < dynamicFeatures.length; i ++ ) {

		if ( material[ dynamicFeatures[ i ] ] > 0 || material[ _featureNodes[ i ] ] ) bits |= 1 << i;

	}

	return bits;

} );

const _conditions = /*@__PURE__*/ new Map();

/**
 * Returns a condition which is `true` if the current material uses the given feature.
 * It only depends on a uniform, so textures can be sampled in its branches.
 *
 * @private
 * @param {string} name - The name of the material property.
 * @return {Node<bool>} The condition.
 */
export const usesMaterialFeature = ( name ) => {

	if ( _conditions.has( name ) === false ) _conditions.set( name, _materialFeatures.bitAnd( 1 << dynamicFeatures.indexOf( name ) ).notEqual( 0 ) );

	return _conditions.get( name );

};

/**
 * Adds the code of a feature. Dynamic materials skip it at runtime if they don't use the feature.
 *
 * @private
 * @param {boolean} dynamic - Whether the material is dynamic.
 * @param {string} name - The name of the material property.
 * @param {Function} callback - Adds the code of the feature.
 */
export const ifMaterialFeature = ( dynamic, name, callback ) => {

	if ( dynamic ) If( usesMaterialFeature( name ), callback );
	else callback();

};

const _maps = /*@__PURE__*/ new Map();

let _slotTextures = null;
let _slotIndices = null;
let _slotSamples = null;

// Each component holds the slots of ten maps with three bits each.

const _mapsPerComponent = 10;

function updateSlots( material ) {

	const { textures, indices } = getDynamicSlots( material );

	for ( let i = 0; i < dynamicSlotCount; i ++ ) _slotTextures[ i ].value = textures[ i ];

	const value = _slotIndices.value.set( 0, 0 );

	for ( let i = 0; i < indices.length; i ++ ) {

		const index = indices[ i ] === - 1 ? dynamicSlotCount : indices[ i ];
		const bits = index << ( 3 * ( i % _mapsPerComponent ) );

		if ( i < _mapsPerComponent ) value.x |= bits;
		else value.y |= bits;

	}

}

/**
 * Returns the sample of a map of the current dynamic material. Each texture is sampled once, even
 * if it is used by multiple maps. The sample is white if the map is missing.
 *
 * @private
 * @param {Material} material - The dynamic material the shader is built for.
 * @param {string} name - The name of the map.
 * @return {{sample: Node<vec4>, isUsed: Node<bool>}} The sample and whether the material uses the map.
 */
export const getDynamicMap = ( material, name ) => {

	if ( _slotTextures === null ) {

		_slotTextures = Array.from( { length: dynamicSlotCount }, () => uniformTexture( getEmptyTexture() ) );

		_slotIndices = uniform( new Vector2(), 'uvec2' ).onObjectUpdate( ( { material } ) => updateSlots( material ) );

		_slotSamples = array( [ ..._slotTextures, vec4( 1 ) ] ).toVar( 'materialSamples' );

	}

	// the shader depends on the uv channels and color spaces of the textures

	updateSlots( material );

	let map = _maps.get( name );

	if ( map === undefined ) {

		const i = dynamicMaps.indexOf( name );
		const component = i < _mapsPerComponent ? _slotIndices.x : _slotIndices.y;
		const index = component.shiftRight( 3 * ( i % _mapsPerComponent ) ).bitAnd( 7 );

		map = { sample: _slotSamples.element( index ), isUsed: index.notEqual( dynamicSlotCount ) };

		_maps.set( name, map );

	}

	return map;

};
