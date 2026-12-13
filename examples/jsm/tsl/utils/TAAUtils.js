import { HalfFloatType, LinearMipmapLinearFilter, NodeMaterial, QuadMesh, RedFormat, RenderTarget } from 'three/webgpu';
import { add, float, Fn, If, luminance, max, min, mix, struct, texture, uv, vec2, vec4, projectionDepth } from 'three/tsl';

const _quadMesh = /*@__PURE__*/ new QuadMesh();

/**
 * Optimized version of AABB clipping.
 *
 * Reference: {@link https://github.com/playdeadgames/temporal}
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec4>} currentColor - The current color.
 * @param {Node<vec4>} historyColor - The history color.
 * @param {Node<vec4>} minColor - The minimum color of the AABB.
 * @param {Node<vec4>} maxColor - The maximum color of the AABB.
 * @return {Node<vec4>} The clipped history color.
 */
export const clipAABB = Fn( ( [ currentColor, historyColor, minColor, maxColor ] ) => {

	const pClip = maxColor.rgb.add( minColor.rgb ).mul( 0.5 ).toConst();
	const eClip = maxColor.rgb.sub( minColor.rgb ).mul( 0.5 ).add( 1e-7 ).toConst();
	const vClip = historyColor.sub( vec4( pClip, currentColor.a ) ).toConst();
	const vUnit = vClip.xyz.div( eClip ).toConst();
	const absUnit = vUnit.abs().toConst();
	const maxUnit = max( absUnit.x, absUnit.y, absUnit.z ).toConst();
	return maxUnit.greaterThan( 1 ).select(
		vec4( pClip, currentColor.a ).add( vClip.div( maxUnit ) ),
		historyColor
	);

}, {
	currentColor: 'vec4',
	historyColor: 'vec4',
	minColor: 'vec4',
	maxColor: 'vec4',
	return: 'vec4'
} );

/**
 * Blends the current and history color with a flicker reduction based on luminance weighing.
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec4>} currentColor - The current color.
 * @param {Node<vec4>} historyColor - The history color.
 * @param {Node<float>} currentWeight - The weight of the current color.
 * @return {Node<vec4>} The blended color.
 */
export const flickerReduction = Fn( ( [ currentColor, historyColor, currentWeight ] ) => {

	const compressedCurrent = currentColor.mul( float( 1 ).div( ( max( currentColor.r, currentColor.g, currentColor.b ).add( 1 ) ) ) ).toConst();
	const compressedHistory = historyColor.mul( float( 1 ).div( ( max( historyColor.r, historyColor.g, historyColor.b ).add( 1 ) ) ) ).toConst();

	const luminanceCurrent = luminance( compressedCurrent.rgb ).toConst();
	const luminanceHistory = luminance( compressedHistory.rgb ).toConst();

	const weightCurrent = currentWeight.div( luminanceCurrent.add( 1 ) ).toConst();
	const weightHistory = currentWeight.oneMinus().div( luminanceHistory.add( 1 ) ).toConst();

	return add( currentColor.mul( weightCurrent ), historyColor.mul( weightHistory ) ).div( max( weightCurrent.add( weightHistory ), 0.00001 ) );

} );

/**
 * Samples the 3×3 neighborhood of the given texel position in the depth buffer and returns
 * the closest depth, its texel position and the farthest depth. Reversed and logarithmic depth
 * values are converted to perspective depth.
 *
 * @tsl
 * @private
 * @function
 * @param {TextureNode} depthNode - The depth buffer.
 * @param {Node<vec2>} positionTexel - The texel position.
 * @param {Node<vec2>} cameraNearFar - The camera's near and far.
 * @return {Node<struct>} A struct with the members `closestDepth`, `closestPositionTexel` and `farthestDepth`.
 */
export const sampleCurrentDepth = Fn( ( [ depthNode, positionTexel, cameraNearFar ], builder ) => {

	const closestDepth = float( 2 ).toVar();
	const closestPositionTexel = vec2( 0 ).toVar();
	const farthestDepth = float( - 1 ).toVar();

	for ( let x = - 1; x <= 1; ++ x ) {

		for ( let y = - 1; y <= 1; ++ y ) {

			const neighbor = positionTexel.add( vec2( x, y ) ).toConst();
			let depth = depthNode.load( neighbor ).r;
			if ( builder.renderer.reversedDepthBuffer ) depth = depth.oneMinus();
			depth = projectionDepth( depth, cameraNearFar.x, cameraNearFar.y ).toConst();

			If( depth.lessThan( closestDepth ), () => {

				closestDepth.assign( depth );
				closestPositionTexel.assign( neighbor );

			} );

			If( depth.greaterThan( farthestDepth ), () => {

				farthestDepth.assign( depth );

			} );

		}

	}

	return currentDepthStruct( closestDepth, closestPositionTexel, farthestDepth );

} );

/**
 * Returns the farthest previous depth in the 3×3 neighborhood of the history UV, so a thin
 * feature that the current jitter misses is not mistaken for a disocclusion.
 *
 * @private
 * @param {Reprojection} reprojection - The reprojection helper.
 * @param {Node<vec2>} historyUV - The history UV.
 * @param {Node<vec2>} cameraNearFar - The camera's near and far.
 * @return {Node<float>} The farthest previous depth.
 */
export function getFarthestPreviousDepth( reprojection, historyUV, cameraNearFar ) {

	const texelSize = vec2( 1 ).div( reprojection.previousDepthNode.size() ).toConst();
	const farthestDepth = float( - 1 ).toVar();

	for ( let x = - 1; x <= 1; ++ x ) {

		for ( let y = - 1; y <= 1; ++ y ) {

			const uv = historyUV.add( vec2( x, y ).mul( texelSize ) );
			farthestDepth.assign( max( farthestDepth, reprojection.getPreviousDepth( uv, cameraNearFar ) ) );

		}

	}

	return farthestDepth;

}

const currentDepthStruct = struct( {
	closestDepth: 'float',
	closestPositionTexel: 'vec2',
	farthestDepth: 'float'
} );

/**
 * Detects a thin feature with the 3×3 luminance ridge test of FidelityFX Super Resolution 2
 * (ffx_fsr2_lock.h).
 *
 * @tsl
 * @private
 * @function
 * @param {TextureNode} textureNode - The current color.
 * @param {Node<vec2>} positionTexel - The texel position.
 * @return {Node<float>} 1 for a thin feature, otherwise 0.
 */
export const detectThinFeature = Fn( ( [ textureNode, positionTexel ] ) => {

	const nucleus = luminance( textureNode.load( positionTexel ).rgb ).toConst();
	const dissimilarMin = float( 65504 ).toVar();
	const dissimilarMax = float( 0 ).toVar();
	const similar = [];

	for ( let y = - 1; y <= 1; ++ y ) {

		for ( let x = - 1; x <= 1; ++ x ) {

			if ( x === 0 && y === 0 ) {

				similar.push( null );
				continue;

			}

			const luma = luminance( textureNode.load( positionTexel.add( vec2( x, y ) ) ).rgb ).toConst();
			const isSimilar = max( luma, nucleus ).lessThan( min( luma, nucleus ).mul( 1.05 ) ).toConst();

			dissimilarMin.assign( isSimilar.select( dissimilarMin, min( dissimilarMin, luma ) ) );
			dissimilarMax.assign( isSimilar.select( dissimilarMax, max( dissimilarMax, luma ) ) );
			similar.push( isSimilar );

		}

	}

	// a ridge with no 2×2 quadrant of similar luminance around the nucleus

	const s = similar;
	const isRidge = nucleus.greaterThan( dissimilarMax ).or( nucleus.lessThan( dissimilarMin ) );
	const isFlat = s[ 0 ].and( s[ 1 ] ).and( s[ 3 ] )
		.or( s[ 1 ].and( s[ 2 ] ).and( s[ 5 ] ) )
		.or( s[ 3 ].and( s[ 6 ] ).and( s[ 7 ] ) )
		.or( s[ 5 ].and( s[ 7 ] ).and( s[ 8 ] ) );

	return isRidge.and( isFlat.not() ).select( 1, 0 );

} );

/**
 * The half resolution log luminance of the current frame with mipmaps. Like the luminance
 * pyramid of FidelityFX Super Resolution 2, a coarse mip level gives a shading change luminance
 * that a thin feature appearing or disappearing does not affect.
 *
 * @private
 */
export class LumaPyramid {

	/**
	 * Constructs a new luma pyramid.
	 *
	 * @param {TextureNode} beautyNode - The current color.
	 */
	constructor( beautyNode ) {

		this.beautyNode = beautyNode;

		this.renderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, format: RedFormat, generateMipmaps: true, minFilter: LinearMipmapLinearFilter } );
		this.renderTarget.texture.name = 'TAA / Luma Pyramid';

		this.material = new NodeMaterial();
		this.material.name = 'TAA / Luma Pyramid';
		this.material.fragmentNode = vec4( luminance( beautyNode.sample( uv() ).rgb ).max( 1e-5 ).log(), 0, 0, 1 );

		this.textureNode = texture( this.renderTarget.texture );

	}

	/**
	 * Renders the pyramid for the current frame.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	render( renderer ) {

		const { width, height } = this.beautyNode.value.image;

		this.renderTarget.setSize( Math.max( 1, Math.ceil( width / 2 ) ), Math.max( 1, Math.ceil( height / 2 ) ) );

		renderer.setRenderTarget( this.renderTarget );
		_quadMesh.material = this.material;
		_quadMesh.name = 'TAA / Luma Pyramid';
		_quadMesh.render( renderer );
		renderer.setRenderTarget( null );

	}

	/**
	 * Returns the shading change luminance (ffx_fsr2_postprocess_lock_status.h), sampled from mip level 4.
	 *
	 * @param {Node<vec2>} uvNode - The UV.
	 * @return {Node<float>} The shading change luminance.
	 */
	getShadingLuma( uvNode ) {

		return this.textureNode.sample( uvNode ).level( 4 ).r.exp().pow( 1 / 6 );

	}

	/**
	 * Frees internal resources.
	 */
	dispose() {

		this.renderTarget.dispose();
		this.material.dispose();

	}

}

/**
 * Updates a pixel lock of FidelityFX Super Resolution 2 (ffx_fsr2_postprocess_lock_status.h,
 * ffx_fsr2_accumulate.h). The lock status stores the remaining lifetime and the luminance at
 * lock time. A lock is created by a thin feature, is trusted once it is confirmed by a second
 * detection, lasts one jitter sequence and is released by a shading change or invalid history.
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec2>} lockStatus - The reprojected lock status (lifetime, luminance).
 * @param {Node<float>} thinFeature - Whether a thin feature was detected this frame (0 or 1).
 * @param {Node<float>} shadingLuma - The shading change luminance.
 * @param {Node<float>} isValid - Whether the history is valid (0 or 1).
 * @param {Node<float>} lifetimeDecrease - The lifetime decrease per frame (one over the jitter sequence length).
 * @return {Node<struct>} A struct with the members `contribution` (the history trust) and `lockStatus`.
 */
export const updateLock = Fn( ( [ lockStatus, thinFeature, shadingLuma, isValid, lifetimeDecrease ] ) => {

	const minDividedByMax = ( a, b ) => min( a, b ).div( max( a, b, 1e-5 ) );

	const lifetime = lockStatus.x.toVar();
	const lockLuma = lockStatus.y.equal( 0 ).select( shadingLuma, lockStatus.y ).toVar();
	const luminanceDiff = minDividedByMax( lockLuma, shadingLuma ).oneMinus().toConst();

	If( thinFeature.greaterThan( 0 ), () => {

		lockLuma.assign( shadingLuma );
		lifetime.assign( lifetime.notEqual( 0 ).select( 2, 1 ) );

	} ).ElseIf( lifetime.lessThanEqual( 1 ), () => {

		lockLuma.assign( mix( lockLuma, shadingLuma, 0.5 ) );

	} ).ElseIf( luminanceDiff.greaterThan( 0.1 ), () => {

		lifetime.assign( 0 );

	} );

	lifetime.mulAssign( luminanceDiff.sub( 0.1 ).mul( 10 ).saturate().oneMinus().mul( isValid ) );

	const contribution = lifetime.sub( 1 ).mul( 4 ).saturate().mul( minDividedByMax( lockLuma, shadingLuma ) );

	return lockStruct( contribution, vec4( lifetime.sub( lifetimeDecrease ).max( 0 ), lockLuma, 0, 0 ) );

} );

const lockStruct = struct( {
	contribution: 'float',
	lockStatus: 'vec4'
} );
