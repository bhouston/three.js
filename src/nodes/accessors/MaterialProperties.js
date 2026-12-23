import { Matrix4 } from '../../math/Matrix4.js';
import { uniform } from '../core/UniformNode.js';
import { If } from '../tsl/TSLBase.js';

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

const _dynamicFeatures = [
	'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen',
	'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'
];

const _activeCache = new Map();

/**
 * A bit field with the features and maps that the current material uses.
 *
 * @private
 * @type {UniformNode<uint>}
 */
const materialFeatures = /*@__PURE__*/ uniform( 0, 'uint' ).onReference( ( { material } ) => material ).onObjectUpdate( ( { material } ) => {

	let bits = 0;

	for ( let i = 0; i < _dynamicFeatures.length; i ++ ) {

		const value = material[ _dynamicFeatures[ i ] ];

		if ( value > 0 || ( value && value.isTexture === true && value.isPlaceholderTexture !== true ) ) bits |= 1 << i;

	}

	return bits;

} );

/**
 * Returns a condition which is `true` if the given feature of the current material is used.
 * The condition only depends on uniforms, so textures can be sampled in its branches.
 *
 * @private
 * @param {string} name - The name of the material property.
 * @return {Node<bool>} The condition.
 */
export const materialFeatureActive = ( name ) => {

	let node = _activeCache.get( name );

	if ( node === undefined ) {

		node = materialFeatures.bitAnd( 1 << _dynamicFeatures.indexOf( name ) ).notEqual( 0 );

		_activeCache.set( name, node );

	}

	return node;

};

/**
 * Executes the given code only if the feature of the current material is used. Features
 * which are not dynamic are always used, so their code has no branch.
 *
 * @private
 * @param {?Array<string>} dynamicFeatures - The dynamic features of the material.
 * @param {string} name - The name of the material property.
 * @param {Function} callback - Adds the code of the feature.
 */
export const ifMaterialFeature = ( dynamicFeatures, name, callback ) => {

	if ( dynamicFeatures !== null && dynamicFeatures.includes( name ) ) {

		If( materialFeatureActive( name ), callback );

	} else {

		callback();

	}

};

/**
 * Selects a value depending on whether the feature of the current material is used. Only
 * the selected value is computed.
 *
 * @private
 * @param {?Array<string>} dynamicFeatures - The dynamic features of the material.
 * @param {string} name - The name of the material property.
 * @param {Node} activeNode - The value if the feature is used.
 * @param {Node} inactiveNode - The value if the feature is not used.
 * @return {Node} The selected value.
 */
export const selectMaterialFeature = ( dynamicFeatures, name, activeNode, inactiveNode ) => {

	if ( dynamicFeatures !== null && dynamicFeatures.includes( name ) ) {

		return materialFeatureActive( name ).select( activeNode, inactiveNode );

	}

	return activeNode;

};
