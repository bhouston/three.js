import { InterpolationSamplingMode, InterpolationSamplingType, MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, attribute, cameraProjectionMatrix, diffuseColor, fwidth, mix, modelViewMatrix, positionLocal, positionPrevious, texture, uv, varying, varyingProperty, vec3, viewportSize } from 'three/tsl';

import { slugBandTransform, slugCoverage, slugDilate } from '../tsl/text/CurveText.js';

const glyphCoord = /*@__PURE__*/ varyingProperty( 'vec2', 'vGlyphCoord' );

const glyphPosition = /*@__PURE__*/ Fn( () => {

	const placement = attribute( 'glyphPlacement', 'vec3' );
	const bounds = attribute( 'glyphBounds', 'vec4' );

	const corner = uv();
	const coord = mix( bounds.xy, bounds.zw, corner ).toVar();
	const position = coord.mul( placement.z ).add( placement.xy ).toVar();
	const offset = slugDilate( position, corner.mul( 2 ).sub( 1 ), cameraProjectionMatrix.mul( modelViewMatrix ), viewportSize ).toVar();

	// the glyph keeps its size since the em space position moves as well

	glyphCoord.assign( coord.add( offset.div( placement.z ) ) );

	return vec3( position.add( offset ), 0 );

} );

const glyphCoverage = /*@__PURE__*/ Fn( ( { geometry } ) => {

	const { atlas } = geometry.font;

	// the material can be shared by texts with different fonts

	const curveTexture = texture( atlas.curveTexture ).onObjectUpdate( ( { object } ) => object.geometry.font.atlas.curveTexture );
	const bandTexture = texture( atlas.bandTexture ).onObjectUpdate( ( { object } ) => object.geometry.font.atlas.bandTexture );

	const record = attribute( 'glyphRecord', 'uvec4' );
	const bandTransform = varying( slugBandTransform( attribute( 'glyphBounds', 'vec4' ), record ) ).setInterpolation( InterpolationSamplingType.FLAT, InterpolationSamplingMode.EITHER );

	return slugCoverage( curveTexture, bandTexture, glyphCoord, fwidth( glyphCoord ), varying( record ), bandTransform );

} );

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

		// node properties so shadow and override passes use them as well

		this.positionNode = glyphPosition();
		this.maskShadowNode = glyphCoverage().greaterThan( 0.5 );

		this.setValues( parameters );

	}

	setupPosition( builder ) {

		super.setupPosition( builder );

		if ( builder.needsPreviousData() ) {

			positionPrevious.assign( positionLocal );

		}

		return positionLocal;

	}

	setupDiffuseColor( builder ) {

		super.setupDiffuseColor( builder );

		diffuseColor.a.mulAssign( glyphCoverage() );

	}

}

export { CurveTextNodeMaterial };
