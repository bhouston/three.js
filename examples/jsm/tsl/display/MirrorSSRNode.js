import { Fn, If, float, mul, nodeObject, passTexture, reflect, texture, trunc, uniform, vec4, int, max } from 'three/tsl';
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NodeMaterial, QuadMesh, RenderTarget, RendererUtils } from 'three/webgpu';
import SSRNode from './SSRNode.js';
import { boxBlur } from './boxBlur.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
let _rendererState;

// Signed distance of a point to a plane with a unit normal.
const pointPlaneDistance = /*@__PURE__*/ Fn( ( [ point, planePoint, planeNormal ] ) => {

	// https://mathworld.wolfram.com/Point-PlaneDistance.html
	// https://en.wikipedia.org/wiki/Plane_(geometry)
	// http://paulbourke.net/geometry/pointlineplane/

	// planeNormal is already normalized, so the denominator is 1.
	const d = mul( planeNormal.x, planePoint.x ).add( mul( planeNormal.y, planePoint.y ) ).add( mul( planeNormal.z, planePoint.z ) ).negate().toVar();
	const distance = mul( planeNormal.x, point.x ).add( mul( planeNormal.y, point.y ) ).add( mul( planeNormal.z, point.z ) ).add( d );
	return distance;

}, { point: 'vec3', planePoint: 'vec3', planeNormal: 'vec3', return: 'float' } );

/**
 * @typedef {Object} MirrorSSRNodeOptions
 * @property {Node<float>} [metalnessNode=null] - Per-pixel metalness for the non-metal early-out when `reflectNonMetals=false`.
 * @property {Node<float>} [roughnessNode=null] - Per-pixel roughness. When set, {@link MirrorSSRNode#getTextureNode} returns the reflections blurred by it.
 * @property {boolean} [reflectNonMetals=false] - When `false`, non-metallic surfaces are discarded for a noticeable performance gain; set `true` to also reflect dielectrics (e.g. marble, polished wood, plastic).
 * @property {boolean} [binaryRefine=false] - Sub-step binary-search refinement of detected hits. Compile-time constant (baked into the shader at construction).
 * @property {Camera} [camera=null] - Camera the scene is rendered with. Inferred from the color pass when omitted.
 */

/**
 * Post processing node for computing mirror screen space reflections (SSR). Each pixel traces a single
 * mirror reflection, and rough surfaces sample a blurred mip chain of the reflections.
 *
 * Outputs the reflected radiance premultiplied by its coverage, with the coverage in alpha and no BRDF
 * applied, for `builtinIndirectSpecularContext()`. Trace a `reprojectedBeauty()` to run before the beauty pass.
 *
 * @augments SSRNode
 * @three_import import { mirrorSSR } from 'three/addons/tsl/display/MirrorSSRNode.js';
 */
class MirrorSSRNode extends SSRNode {

	static get type() {

		return 'MirrorSSRNode';

	}

	/**
	 * Constructs a new mirror SSR node.
	 *
	 * @param {Node<vec4>} colorNode - The node that represents the beauty pass.
	 * @param {Node<float>} depthNode - A node that represents the beauty pass's depth.
	 * @param {Node<vec3>} normalNode - A node that represents the beauty pass's unit view-space normals.
	 * @param {MirrorSSRNodeOptions} [options] - Optional inputs for material data.
	 */
	constructor( colorNode, depthNode, normalNode, options = {} ) {

		super( colorNode, depthNode, normalNode, options );

		const {
			metalnessNode = null,
			reflectNonMetals = false
		} = options;

		// mirror reflections have no hit distance
		this._ssrRenderTarget.textures.length = 1;
		this._hitDistanceNode = null;

		/**
		 * Per-pixel metalness for the non-metal early-out. When `null`, the shader treats
		 * surfaces as non-metallic.
		 *
		 * @type {?Node<float>}
		 */
		this.metalnessNode = metalnessNode;

		/**
		 * When `false`, non-metallic surfaces are discarded for a noticeable performance gain;
		 * set `true` to also reflect dielectrics. Baked into the shader as a compile-time
		 * constant; assigning a new value recompiles the SSR material.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this._reflectNonMetals = reflectNonMetals;

		/**
		 * The quality of the blur. Must be an integer in the range `[1,3]`.
		 *
		 * Baked into the blur shader as a compile-time constant so the `(size*2+1)²`
		 * sample loop unrolls; assigning a new value recompiles the blur material.
		 *
		 * @type {number}
		 * @default 2
		 */
		this._blurQuality = 2;

		/**
		 * The spread of the blur. Automatically set when generating mips.
		 *
		 * @private
		 * @type {UniformNode<int>}
		 */
		this._blurSpread = uniform( 1 );

		/**
		 * The render target for the blurred SSR reflections.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._blurRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter } );
		this._blurRenderTarget.texture.name = 'SSR / Blur';
		this._blurRenderTarget.texture.mipmaps.push( {}, {}, {}, {}, {} );

		/**
		 * The blur material.
		 *
		 * @private
		 * @type {NodeMaterial}
		 */
		this._blurMaterial = new NodeMaterial();
		this._blurMaterial.name = 'SSRNode.Blur';

		/**
		 * The copy material.
		 *
		 * @private
		 * @type {NodeMaterial}
		 */
		this._copyMaterial = new NodeMaterial();
		this._copyMaterial.name = 'SSRNode.Copy';

		/**
		 * Whether the blurred mips are rendered.
		 *
		 * @private
		 * @type {boolean}
		 */
		this._blurEnabled = false;

		/**
		 * Holds the reflections blurred by {@link SSRNode#roughnessNode}.
		 *
		 * @private
		 * @type {?PassTextureNode}
		 */
		this._blurredTextureNode = this.roughnessNode !== null ? this.getBlurredTextureNode( this.roughnessNode ) : null;

	}

	/**
	 * Blur kernel size (compile-time constant). Assigning a new value recompiles the
	 * blur material.
	 *
	 * @type {number}
	 */
	get blurQuality() {

		return this._blurQuality;

	}

	set blurQuality( value ) {

		if ( value !== this._blurQuality ) {

			this._blurQuality = value;

			// The size is baked into the boxBlur node tree, so rebuild it (recompiles the material).
			this._buildBlurMaterial();

		}

	}

	/**
	 * Whether dielectrics are reflected (compile-time constant). Assigning a new value
	 * rebuilds the SSR material.
	 *
	 * @type {boolean}
	 */
	get reflectNonMetals() {

		return this._reflectNonMetals;

	}

	set reflectNonMetals( value ) {

		if ( value !== this._reflectNonMetals ) {

			this._reflectNonMetals = value;
			this._buildSSRMaterial();

		}

	}

	/**
	 * Builds (or rebuilds) the blur material's node graph, baking the current
	 * {@link MirrorSSRNode#blurQuality} as the kernel size so the sample loop unrolls.
	 *
	 * @private
	 */
	_buildBlurMaterial() {

		this._blurMaterial.fragmentNode = boxBlur( texture( this._ssrRenderTarget.texture ), { size: this._blurQuality, separation: this._blurSpread } );
		this._blurMaterial.needsUpdate = true;

	}

	/**
	 * Returns the SSR material's fragment output for the result of the fragment `Fn`.
	 *
	 * @private
	 * @param {Node<vec4>} result - The result of the fragment `Fn`.
	 * @return {Node<vec4>} The fragment output.
	 */
	_ssrFragment( result ) {

		return result;

	}

	/**
	 * Sets up the mirror reflection ray. Called inside the SSR fragment `Fn`.
	 *
	 * @private
	 * @param {Object} surface - The reconstructed surface.
	 * @return {Object} The ray, see {@link SSRNode#_setupRay}.
	 */
	_setupRay( surface ) {

		const { viewPosition, viewNormal, viewIncidentDir } = surface;

		// The node system samples the metalness texture at the current uv, so no explicit sample() is needed here.
		if ( this._reflectNonMetals === false ) {

			float( this.metalnessNode ).lessThanEqual( 0.0 ).discard();

		}

		return {
			direction: reflect( viewIncidentDir, viewNormal ).normalize().toVar(),
			// steps in proportion to the ray's screen-space length, cheap for the short rays that dominate
			steps: ( pixels ) => trunc( max( pixels.x, pixels.y ).mul( this.quality.clamp() ) ).max( int( 1 ) ).toConst(),
			// one ~texel step per iteration
			fraction: ( index, steps ) => index.div( steps ),
			shade: ( uvS, vP, output ) => {

				// the ratio² falloff re-grows past maxDistance, so over-range hits are misses
				const distancePointPlane = pointPlaneDistance( vP, viewPosition, viewNormal ).toVar();

				If( distancePointPlane.lessThanEqual( this.maxDistance ), () => {

					// the alpha of a reprojected beauty is its history support, zero where it is missing
					const reflectColor = this.colorNode.sample( uvS ).toConst();

					// fade hits out toward maxDistance
					const ratio = float( 1 ).sub( distancePointPlane.div( this.maxDistance ) ).toVar();
					const fade = ratio.mul( ratio ).toConst();

					// the fade exceeds 1 for a hit behind the plane of the surface
					output.assign( vec4( reflectColor.rgb.mul( reflectColor.a ).mul( fade ), reflectColor.a.mul( fade.min( 1 ) ) ) );

				} );

			},
			result: ( output ) => output
		};

	}

	/**
	 * Returns the result of the effect as a texture node, blurred by {@link SSRNode#roughnessNode} when set.
	 *
	 * @return {PassTextureNode} A texture node that represents the result of the effect.
	 */
	getTextureNode() {

		return this._blurredTextureNode ?? this._textureNode;

	}

	/**
	 * Returns the blurred reflections at the blur level of the given roughness.
	 *
	 * @param {Node<float>} roughnessNode - The roughness that selects the blur level, e.g. `roughness` when sampled by a material.
	 * @return {PassTextureNode} A texture node that represents the blurred reflections.
	 */
	getBlurredTextureNode( roughnessNode ) {

		this._blurEnabled = true;

		const mips = this._blurRenderTarget.texture.mipmaps.length - 1;
		const lod = roughnessNode.mul( roughnessNode ).mul( mips ).clamp( 0, mips );

		return passTexture( this, this._blurRenderTarget.texture ).level( lod );

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width of the effect.
	 * @param {number} height - The height of the effect.
	 */
	setSize( width, height ) {

		super.setSize( width, height );

		this._blurRenderTarget.setSize( this._resolution.value.x, this._resolution.value.y );

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		super.updateBefore( frame );

		if ( this._blurEnabled === false ) return;

		const { renderer } = frame;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderer.setClearColor( 0x000000, 0 );

		// blur mips but leave the base mip unblurred

		const blurRenderTarget = this._blurRenderTarget;

		for ( let i = 0; i < blurRenderTarget.texture.mipmaps.length; i ++ ) {

			_quadMesh.material = ( i === 0 ) ? this._copyMaterial : this._blurMaterial;

			this._blurSpread.value = i;
			renderer.setRenderTarget( blurRenderTarget, 0, i );
			_quadMesh.name = `SSR / Blur / Mip ${ i }`;
			_quadMesh.render( renderer );

		}

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode}
	 */
	setup( builder ) {

		this._buildBlurMaterial();

		this._copyMaterial.fragmentNode = texture( this._ssrRenderTarget.texture );
		this._copyMaterial.needsUpdate = true;

		return super.setup( builder );

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._blurRenderTarget.dispose();
		this._blurMaterial.dispose();
		this._copyMaterial.dispose();

	}

}

export default MirrorSSRNode;

/**
 * TSL function for creating mirror screen space reflections (SSR).
 *
 * @tsl
 * @function
 * @param {Node<vec4>} colorNode - The node that represents the beauty pass.
 * @param {Node<float>} depthNode - A node that represents the beauty pass's depth.
 * @param {Node<vec3>} normalNode - A node that represents the beauty pass's unit view-space normals.
 * @param {MirrorSSRNodeOptions} [options] - Optional inputs for material data.
 * @return {MirrorSSRNode}
 */
export const mirrorSSR = ( colorNode, depthNode, normalNode, options = {} ) => new MirrorSSRNode(
	nodeObject( colorNode ),
	nodeObject( depthNode ),
	nodeObject( normalNode ),
	options
);
