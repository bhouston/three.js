import { DataTexture, HalfFloatType, InterpolationSamplingMode, InterpolationSamplingType, MeshBasicNodeMaterial, RGBAFormat, RGIntegerFormat, UnsignedIntType } from 'three/webgpu';
import { attribute, cameraProjectionMatrix, diffuseColor, fwidth, mix, modelViewMatrix, positionGeometry, positionLocal, texture, varying, vec2, vec3, viewportSize } from 'three/tsl';

import { slugBandTransform, slugCoverage, slugDilate } from '../tsl/text/CurveText.js';

/**
 * A material that computes the antialiased coverage of glyphs from their curves.
 * It has to be used with {@link CurveTextGeometry}.
 *
 * This module can only be used with {@link WebGPURenderer}.
 *
 * The edges are blended by default. Use `alphaToCoverage` without `transparent` and `premultipliedAlpha`
 * to write depth in scenes with MSAA.
 *
 * @augments MeshBasicNodeMaterial
 * @three_import import { CurveTextNodeMaterial } from 'three/addons/materials/CurveTextNodeMaterial.js';
 */
class CurveTextNodeMaterial extends MeshBasicNodeMaterial {

	static get type() {

		return 'CurveTextNodeMaterial';

	}

	/**
	 * Constructs a new curve text node material.
	 *
	 * @param {Object} [parameters] - The configuration parameter.
	 */
	constructor( parameters ) {

		super();

		this.transparent = true;
		this.premultipliedAlpha = true;
		this.depthWrite = false;

		const bounds = attribute( 'glyphBounds', 'vec4' );
		const record = attribute( 'glyphRecord', 'uvec4' );

		/**
		 * The position in em space. It is assigned in the vertex stage.
		 *
		 * @type {VaryingNode<vec2>}
		 */
		this.glyphCoordNode = varying( vec2() );

		/**
		 * The location of the glyph in the band texture and its band counts.
		 *
		 * @type {VaryingNode<uvec4>}
		 */
		this.glyphRecordNode = varying( record );

		/**
		 * The scale and offset from em space to band indices.
		 *
		 * @type {VaryingNode<vec4>}
		 */
		this.bandTransformNode = varying( slugBandTransform( bounds, record ) ).setInterpolation( InterpolationSamplingType.FLAT, InterpolationSamplingMode.EITHER );

		/**
		 * The curve texture of the geometry's font.
		 *
		 * @type {TextureNode}
		 */
		this.curveTextureNode = texture( new DataTexture( null, 1, 1, RGBAFormat, HalfFloatType ) ).onObjectUpdate( ( { object } ) => object.geometry.font.atlas.curveTexture );

		/**
		 * The band texture of the geometry's font.
		 *
		 * @type {TextureNode}
		 */
		this.bandTextureNode = texture( new DataTexture( null, 1, 1, RGIntegerFormat, UnsignedIntType ) ).onObjectUpdate( ( { object } ) => object.geometry.font.atlas.bandTexture );

		this.setValues( parameters );

	}

	setupPosition( builder ) {

		const placement = attribute( 'glyphPlacement', 'vec3' );
		const bounds = attribute( 'glyphBounds', 'vec4' );

		const corner = positionGeometry.xy;
		const coord = mix( bounds.xy, bounds.zw, corner ).toVar();
		const position = coord.mul( placement.z ).add( placement.xy ).toVar();
		const offset = slugDilate( position, corner.mul( 2 ).sub( 1 ), cameraProjectionMatrix.mul( modelViewMatrix ), viewportSize ).toVar();

		// the glyph keeps its size since the em space position moves as well

		this.glyphCoordNode.assign( coord.add( offset.div( placement.z ) ) );
		positionLocal.assign( vec3( position.add( offset ), 0 ) );

		return super.setupPosition( builder );

	}

	setupDiffuseColor( builder ) {

		super.setupDiffuseColor( builder );

		const coord = this.glyphCoordNode;

		diffuseColor.a.mulAssign( slugCoverage( this.curveTextureNode, this.bandTextureNode, coord, fwidth( coord ), this.glyphRecordNode, this.bandTransformNode ) );

	}

}

export { CurveTextNodeMaterial };
