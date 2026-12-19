import { D_GGX, F_Schlick, Fn, If, V_GGX_SmithCorrelated, cos, cross, distance, dot, float, getViewPosition, int, ivec2, luminance, max, min, mix, mul, nodeObject, normalize, outputStruct, passTexture, reference, reflect, struct, sin, sqrt, sub, texture, textureLoad, textureSize, trunc, uniform, uv, vec2, vec3, vec4, context, isBackgroundDepth, projectionDepth, getScreenPositionAndDepth } from 'three/tsl';
import { FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, NearestFilter, NodeMaterial, NodeUpdateType, QuadMesh, RedFormat, RenderTarget, RendererUtils, Node, Vector2, Vector3 } from 'three/webgpu';
import { bindHierarchicalHashedWeyl } from '../utils/HierarchicalHashedWeyl.js';
import { bindAnalyticNoise } from '../utils/RNoise.js';
import { ENV_RAY_LENGTH, getSpecularDominantFactor, ggxReflectionSample } from '../utils/SpecularHelpers.js';
import { boxBlur } from './boxBlur.js';
import { traceLinear } from '../utils/traceLinear.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
let _rendererState;

// Maximum ray-march step count; `quality` (0..1) scales it to a fixed per-ray count.
const MAX_STEPS = 64;

// Texel offsets of the neighbors whose rays a pixel reuses, rotated per pixel and frame.
const REUSE_OFFSETS = [[ 1.5, 0.5 ], [ - 0.5, 1.5 ], [ - 1.5, - 0.5 ], [ 0.5, - 1.5 ]];

// D( H ) over the pdf of the bounded VNDF sampler of `ggxReflectionSample()` (Eto & Tokuyoshi 2023, eq. 8).
const vndfPdfScale = ( NdotV, alpha ) => {

	const sinV2 = NdotV.mul( NdotV ).oneMinus().max( 0 );
	const s2 = sqrt( sinV2 ).add( 1 ).pow2();
	const a2 = alpha.mul( alpha );
	const k = a2.oneMinus().mul( s2 ).div( s2.add( a2.mul( NdotV ).mul( NdotV ) ) );

	return k.mul( NdotV ).add( sqrt( a2.mul( sinV2 ).add( NdotV.mul( NdotV ) ) ) ).mul( 2 );

};

/**
 * @typedef {Object} SSRNodeOptions
 * @property {boolean} [stochastic=false] - When `false`, traces a single mirror reflection and softens roughness with a blur pass (first-generation SSR). When `true`, varies the reflection direction per pixel with stochastic GGX rays (second-generation SSR); higher quality on rough/glossy surfaces but noisier, so it expects a temporal/spatial denoiser downstream.
 * @property {Node<float>} [metalnessNode=null] - Per-pixel metalness. Used when `stochastic=false` with `reflectNonMetals=false` for the non-metal early-out, and by `rayReuse` for the Fresnel term of its weights.
 * @property {Node<float>} [roughnessNode=null] - Per-pixel roughness. Drives GGX sampling and the blur mip selection.
 * @property {boolean} [reflectNonMetals=false] - Only used when `stochastic=false`. When `false`, non-metallic surfaces are discarded for a noticeable performance gain; set `true` to also reflect dielectrics (e.g. marble, polished wood, plastic).
 * @property {boolean} [binaryRefine=false] - Sub-step binary-search refinement of detected hits. Compile-time constant (baked into the shader at construction).
 * @property {boolean} [rayReuse=false] - Only used when `stochastic=true`. Resolves each pixel from its own ray and those of four neighbors.
 * @property {Camera} [camera=null] - Camera the scene is rendered with. Inferred from the color pass when omitted.
 * @property {?Function} [sampleNoise=null] - Returns the random numbers of a ray as a `vec4` for the given uv and sample index. Only used when `stochastic=true`. Defaults to Hierarchical Hashed Weyl noise.
 */

/**
 * Post processing node for computing screen space reflections (SSR).
 *
 * Outputs the reflected radiance premultiplied by its coverage, with the coverage in alpha and no BRDF
 * applied, for `builtinIndirectSpecularContext()`. Trace a `reprojectedBeauty()` to run before the beauty pass.
 *
 * Reference: {@link https://lettier.github.io/3d-game-shaders-for-beginners/screen-space-reflection.html}
 *
 * @augments Node
 * @three_import import { ssr } from 'three/addons/tsl/display/SSRNode.js';
 */
class SSRNode extends Node {

	static get type() {

		return 'SSRNode';

	}

	/**
	 * Constructs a new SSR node.
	 *
	 * @param {Node<vec4>} colorNode - The node that represents the beauty pass.
	 * @param {Node<float>} depthNode - A node that represents the beauty pass's depth.
	 * @param {Node<vec3>} normalNode - A node that represents the beauty pass's unit view-space normals.
	 * @param {SSRNodeOptions} [options] - Optional inputs for material data.
	 */
	constructor( colorNode, depthNode, normalNode, options = {} ) {

		super( 'vec4' );

		const {
			stochastic = false,
			metalnessNode = null,
			roughnessNode = null,
			reflectNonMetals = false,
			binaryRefine = false,
			rayReuse = false,
			sampleNoise = null
		} = options;

		let camera = options.camera ?? null;

		/**
		 * When `true`, the reflection direction is varied per pixel with stochastic GGX rays
		 * (second-generation SSR). When `false`, a single mirror reflection is traced and
		 * roughness is softened with a blur pass (first-generation SSR).
		 *
		 * @type {boolean}
		 */
		this.stochastic = stochastic;

		/**
		 * Returns the random numbers of a ray for the given uv and sample index.
		 *
		 * @type {?Function}
		 * @default null
		 */
		this.sampleNoise = sampleNoise;

		/**
		 * The node that represents the beauty pass.
		 *
		 * @type {Node<vec4>}
		 */
		this.colorNode = colorNode;

		/**
		 * A node that represents the beauty pass's depth.
		 *
		 * @type {Node<float>}
		 */
		this.depthNode = depthNode;

		/**
		 * A node that represents the beauty pass's normals.
		 *
		 * @type {Node<vec3>}
		 */
		this.normalNode = normalNode;

		/**
		 * Per-pixel metalness for the non-metal early-out of the mirror path. When `null`,
		 * the shader treats surfaces as non-metallic.
		 *
		 * @type {?Node<float>}
		 */
		this.metalnessNode = metalnessNode;

		/**
		 * Per-pixel roughness, used to drive the GGX reflection sampling and the blur mip
		 * selection. When `null`, the shader treats surfaces as fully smooth.
		 *
		 * @type {?Node<float>}
		 */
		this.roughnessNode = roughnessNode;

		/**
		 * Only used when {@link SSRNode#stochastic} is `false`. When `false`, non-metallic
		 * surfaces are discarded for a noticeable performance gain; set `true` to also
		 * reflect dielectrics. Baked into the shader as a compile-time constant; assigning a
		 * new value recompiles the SSR material.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this._reflectNonMetals = reflectNonMetals;

		/**
		 * The resolution scale. Valid values are in the range
		 * `[0,1]`. `1` means best quality but also results in
		 * more computational overhead. Setting to `0.5` means
		 * the effect is computed in half-resolution.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.resolutionScale = 1;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		 * its effect once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * Controls how far a fragment can reflect. Increasing this value result in more
		 * computational overhead but also increases the reflection distance.
		 *
		 * @type {UniformNode<float>}
		 */
		this.maxDistance = uniform( 1 );

		/**
		 * Controls the cutoff between what counts as a possible reflection hit and what does not.
		 *
		 * @type {UniformNode<float>}
		 */
		this.thickness = uniform( 0.1 );

		/**
		 * A multiplier for the overall reflection intensity. `1` leaves the
		 * reflections unchanged, lower values dim them and higher values boost them.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.intensity = uniform( 1 );

		/**
		 * Screen-edge fade width, in UV units. As a screen-space hit approaches a screen
		 * border, its coverage is faded over this distance so the material's environment
		 * takes over. Only used by the stochastic path. `0` disables it.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.2
		 */
		this.screenEdgeFade = uniform( 0.2 );

		/**
		 * Absolute luminance cap. Hits above this are scaled down (hue preserved).
		 *
		 * @type {UniformNode<float>}
		 * @default 10
		 */
		this.maxLuminance = uniform( 10 );

		/**
		 * This parameter controls how detailed the raymarching process works.
		 * The value ranges is `[0,1]` where `1` means best quality (the maximum number
		 * of raymarching iterations/samples) and `0` means no samples at all.
		 *
		 * A quality of `0.5` is usually sufficient for most use cases. Try to keep
		 * this parameter as low as possible. Larger values result in noticeable more
		 * overhead.
		 *
		 * @type {UniformNode<float>}
		 */
		this.quality = uniform( 0.5 );

		/**
		 * Mirror bias for the stochastic GGX sampling. Concentrates the reflected rays toward
		 * the lobe's narrow (near-mirror) core, trading sampling bias for less noise.
		 * `0` samples the full VNDF lobe; values toward `1` tighten the cone. Range `[0,1]`.
		 *
		 * @type {UniformNode<float>}
		 * @default 0
		 */
		this.mirrorBias = uniform( 0 );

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
		 * Enables sub-step binary-search refinement of a detected hit. When on, a coarse
		 * crossing is bisected toward the exact intersection (sharper hits, less step
		 * aliasing) at the cost of extra depth samples. Baked into the shader as a
		 * compile-time constant; assigning a new value rebuilds the SSR material.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this._binaryRefine = binaryRefine;

		/**
		 * Non-linear step distribution exponent. `1` = uniform steps; `> 1` concentrates
		 * samples near the ray origin — where most short-range reflections are missed — and
		 * spaces them out toward maxDistance, as `s = (i / steps) ^ stepExponent`.
		 *
		 * Baked into the shader as a compile-time constant so `pow()` folds to a few
		 * multiplies; assigning a new value recompiles the SSR material. Only used by the
		 * stochastic reflection path.
		 *
		 * @type {number}
		 * @default 2
		 */
		this._stepExponent = 2;

		/**
		 * Whether each pixel is resolved from its own ray and those of four neighbors.
		 *
		 * @private
		 * @type {boolean}
		 */
		this._rayReuse = rayReuse;

		//

		if ( camera === null ) {

			if ( this.colorNode.passNode && this.colorNode.passNode.isPassNode === true ) {

				camera = this.colorNode.passNode.camera;

			} else {

				throw new Error( 'THREE.SSRNode: No camera found. ssr() requires a camera.' );

			}

		}

		/**
		 * The camera the scene is rendered with.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The spread of the blur. Automatically set when generating mips.
		 *
		 * @private
		 * @type {UniformNode<int>}
		 */
		this._blurSpread = uniform( 1 );

		/**
		 * Represents the projection matrix of the scene's camera.
		 *
		 * @private
		 * @type {UniformNode<mat4>}
		 */
		this._cameraProjectionMatrix = uniform( camera.projectionMatrix );

		/**
		 * Represents the inverse projection matrix of the scene's camera.
		 *
		 * @private
		 * @type {UniformNode<mat4>}
		 */
		this._cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );

		/**
		 * Represents the near value of the scene's camera.
		 *
		 * @private
		 * @type {ReferenceNode<float>}
		 */
		this._cameraNear = reference( 'near', 'float', camera );

		/**
		 * Represents the far value of the scene's camera.
		 *
		 * @private
		 * @type {ReferenceNode<float>}
		 */
		this._cameraFar = reference( 'far', 'float', camera );

		this._cameraWorldMatrix = uniform( new Matrix4().copy( camera.matrixWorld ) );
		this._cameraWorldPosition = uniform( new Vector3().copy( camera.position ) );

		this._cameraViewMatrix = uniform( new Matrix4().copy( camera.matrixWorld ) );
		this._cameraViewMatrixInverse = uniform( new Matrix4().copy( camera.matrixWorldInverse ) );

		/**
		 * The resolution of the pass.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._resolution = uniform( new Vector2() );

		this._noiseIndex = uniform( 0 );

		/**
		 * The render target the SSR is rendered into.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._ssrRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: stochastic === true ? 2 : 1 } );
		this._ssrRenderTarget.texture.name = 'SSR / Reflections';

		if ( stochastic === true ) {

			this._ssrRenderTarget.textures[ 1 ].name = 'SSR / Hit Distance';
			this._ssrRenderTarget.textures[ 1 ].format = RedFormat;

		}

		/**
		 * The render target the rays are traced into when they are reused: radiance, hit distance, and ray direction with its pdf.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._traceRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: 3, minFilter: NearestFilter, magFilter: NearestFilter } );
		this._traceRenderTarget.textures[ 0 ].name = 'SSR / Trace';
		this._traceRenderTarget.textures[ 1 ].name = 'SSR / Trace Hit Distance';
		this._traceRenderTarget.textures[ 1 ].format = RedFormat;
		this._traceRenderTarget.textures[ 2 ].name = 'SSR / Ray';
		this._traceRenderTarget.textures[ 2 ].type = FloatType; // half floats cannot hold the pdf of a smooth surface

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
		 * The material that is used to render the effect.
		 *
		 * @private
		 * @type {NodeMaterial}
		 */
		this._ssrMaterial = new NodeMaterial();
		this._ssrMaterial.name = 'SSRNode.SSR';

		/**
		 * The SSR fragment `Fn` and its shared context, captured in {@link SSRNode#setup}.
		 * Re-invoking the `Fn` produces a fresh node graph, which is how the baked
		 * compile-time constants are re-applied when they change (see {@link SSRNode#_buildSSRMaterial}).
		 *
		 * @private
		 */
		this._ssrFn = null;
		this._resolveFn = null;
		this._sharedContext = null;

		/**
		 * The material that resolves the reused rays.
		 *
		 * @private
		 * @type {NodeMaterial}
		 */
		this._resolveMaterial = new NodeMaterial();
		this._resolveMaterial.name = 'SSRNode.Resolve';

		/**
		 * Whether the built materials reuse rays.
		 *
		 * @private
		 * @type {boolean}
		 */
		this._reusesRays = false;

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
		 * The result of the effect is represented as a separate texture node.
		 *
		 * @private
		 * @type {PassTextureNode}
		 */
		this._textureNode = passTexture( this, this._ssrRenderTarget.texture );

		/**
		 * The hit distance of the reflection, `null` when `stochastic` is `false`.
		 *
		 * @private
		 * @type {?PassTextureNode}
		 */
		this._hitDistanceNode = stochastic === true ? passTexture( this, this._ssrRenderTarget.textures[ 1 ] ) : null;

		/**
		 * Whether the blurred mips are rendered.
		 *
		 * @private
		 * @type {boolean}
		 */
		this._blurEnabled = false;

		/**
		 * Holds the blurred SSR reflections.
		 *
		 * @private
		 * @type {?PassTextureNode}
		 */
		this._blurredTextureNode = ( this.stochastic === false && this.roughnessNode !== null ) ? this.getBlurredTextureNode( this.roughnessNode ) : null;

	}

	/**
	 * Non-linear step distribution exponent (compile-time constant). See the backing
	 * field for details. Assigning a new value recompiles the SSR material.
	 *
	 * @type {number}
	 */
	get stepExponent() {

		return this._stepExponent;

	}

	set stepExponent( value ) {

		if ( value !== this._stepExponent ) {

			this._stepExponent = value;
			this._buildSSRMaterial();

		}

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
			if ( this.stochastic === false ) this._buildBlurMaterial();

		}

	}

	/**
	 * Builds (or rebuilds) the blur material's node graph, baking the current
	 * {@link SSRNode#blurQuality} as the kernel size so the sample loop unrolls.
	 *
	 * @private
	 */
	_buildBlurMaterial() {

		this._blurMaterial.fragmentNode = boxBlur( texture( this._ssrRenderTarget.texture ), { size: this._blurQuality, separation: this._blurSpread } );
		this._blurMaterial.needsUpdate = true;

	}

	/**
	 * Whether sub-step binary-search hit refinement is enabled (compile-time constant).
	 * Assigning a new value rebuilds the SSR material.
	 *
	 * @type {boolean}
	 */
	get binaryRefine() {

		return this._binaryRefine;

	}

	set binaryRefine( value ) {

		if ( value !== this._binaryRefine ) {

			this._binaryRefine = value;
			this._buildSSRMaterial();

		}

	}

	/**
	 * Whether each pixel is resolved from its own ray and those of four neighbors, each weighted by
	 * the BRDF of the pixel over the pdf the ray was sampled with (Stachowiak 2015). Lowers the noise
	 * of the stochastic path for one extra pass. Assigning a new value rebuilds the SSR material.
	 *
	 * @type {boolean}
	 */
	get rayReuse() {

		return this._rayReuse;

	}

	set rayReuse( value ) {

		if ( value !== this._rayReuse ) {

			this._rayReuse = value;
			this._buildSSRMaterial();

		}

	}

	/**
	 * Whether dielectrics are reflected in the non-stochastic path (compile-time constant).
	 * Assigning a new value rebuilds the SSR material.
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
	 * Rebuilds the SSR material's node graph by re-invoking the fragment `Fn`, which
	 * re-bakes the compile-time constants ({@link SSRNode#binaryRefine},
	 * {@link SSRNode#stepExponent}, {@link SSRNode#reflectNonMetals}) at their current
	 * values. A no-op until {@link SSRNode#setup} has captured the `Fn`.
	 *
	 * @private
	 */
	_buildSSRMaterial() {

		if ( this._ssrFn === null ) return;

		this._reusesRays = this.stochastic === true && this._rayReuse === true;

		const result = this._ssrFn();

		this._ssrMaterial.contextNode = context( this._sharedContext );
		this._ssrMaterial.fragmentNode = this.stochastic === false ? result : this._reusesRays
			? outputStruct( result.get( 'color' ), result.get( 'hitDistance' ), result.get( 'ray' ) )
			: outputStruct( result.get( 'color' ), result.get( 'hitDistance' ) );
		this._ssrMaterial.needsUpdate = true;

		if ( this._reusesRays ) {

			const resolved = this._resolveFn();

			this._resolveMaterial.contextNode = context( this._sharedContext );
			this._resolveMaterial.fragmentNode = outputStruct( resolved.get( 'color' ), resolved.get( 'hitDistance' ) );
			this._resolveMaterial.needsUpdate = true;

		}

	}

	/**
	 * Returns the result of the effect as a texture node.
	 *
	 * @return {PassTextureNode} A texture node that represents the result of the effect.
	 */
	getTextureNode() {

		return ( this.stochastic === false && this.roughnessNode !== null ) ? this._blurredTextureNode : this._textureNode;

	}

	/**
	 * Returns the blurred reflections at the blur level of the given roughness. Only for `stochastic=false`.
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
	 * Returns the world-space hit distance of the reflection, `ENV_RAY_LENGTH` for a miss and 0 without a reflection.
	 * Only available when `stochastic` is `true`.
	 *
	 * @return {?PassTextureNode} A texture node that represents the hit distance.
	 */
	getHitDistanceNode() {

		return this._hitDistanceNode;

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width of the effect.
	 * @param {number} height - The height of the effect.
	 */
	setSize( width, height ) {

		width = Math.round( this.resolutionScale * width );
		height = Math.round( this.resolutionScale * height );

		this._resolution.value.set( width, height );
		this._ssrRenderTarget.setSize( width, height );
		this._blurRenderTarget.setSize( width, height );
		if ( this._reusesRays ) this._traceRenderTarget.setSize( width, height );

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		const { renderer } = frame;

		this._cameraWorldMatrix.value.copy( this.camera.matrixWorld );
		this._cameraWorldPosition.value.copy( this.camera.position );

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		const ssrRenderTarget = this._ssrRenderTarget;
		const blurRenderTarget = this._blurRenderTarget;

		const size = renderer.getDrawingBufferSize( _size );

		_quadMesh.material = this._ssrMaterial;

		this.setSize( size.width, size.height );

		// Advance the noise index once per frame (matches SSGI / Denoise).
		this._noiseIndex.value = ( this._noiseIndex.value + 1 ) % 0x7fffffff;

		// clear

		renderer.setMRT( null );
		renderer.setClearColor( 0x000000, 0 );

		// ssr

		renderer.setRenderTarget( this._reusesRays ? this._traceRenderTarget : ssrRenderTarget );
		_quadMesh.name = 'SSR / Trace';
		_quadMesh.render( renderer );

		// resolve the reused rays (optional)

		if ( this._reusesRays ) {

			_quadMesh.material = this._resolveMaterial;

			renderer.setRenderTarget( ssrRenderTarget );
			_quadMesh.name = 'SSR / Resolve';
			_quadMesh.render( renderer );

		}

		// blur (optional)

		if ( this._blurEnabled === true ) {

			// blur mips but leave the base mip unblurred

			for ( let i = 0; i < blurRenderTarget.texture.mipmaps.length; i ++ ) {

				_quadMesh.material = ( i === 0 ) ? this._copyMaterial : this._blurMaterial;

				this._blurSpread.value = i;
				renderer.setRenderTarget( blurRenderTarget, 0, i );
				_quadMesh.name = `SSR / Blur / Mip ${ i }`;
				_quadMesh.render( renderer );

			}

		}

		// restore

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode}
	 */
	setup( builder ) {

		const uvNode = uv();

		const pointToLineDistance = Fn( ( [ point, linePointA, linePointB ] ) => {

			// https://mathworld.wolfram.com/Point-LineDistance3-Dimensional.html

			return cross( point.sub( linePointA ), point.sub( linePointB ) ).length().div( linePointB.sub( linePointA ).length() );

		}, { point: 'vec3', linePointA: 'vec3', linePointB: 'vec3', return: 'float' } );

		const pointPlaneDistance = Fn( ( [ point, planePoint, planeNormal ] ) => {

			// https://mathworld.wolfram.com/Point-PlaneDistance.html
			// https://en.wikipedia.org/wiki/Plane_(geometry)
			// http://paulbourke.net/geometry/pointlineplane/

			// planeNormal is already normalized, so the denominator is 1.
			const d = mul( planeNormal.x, planePoint.x ).add( mul( planeNormal.y, planePoint.y ) ).add( mul( planeNormal.z, planePoint.z ) ).negate().toVar();
			const distance = mul( planeNormal.x, point.x ).add( mul( planeNormal.y, point.y ) ).add( mul( planeNormal.z, point.z ) ).add( d );
			return distance;

		}, { point: 'vec3', planePoint: 'vec3', planeNormal: 'vec3', return: 'float' } );

		const sampleDepth = ( uv ) => projectionDepth( this.depthNode.sample( uv ).r, this._cameraNear, this._cameraFar );

		const sampleMarchNoise = this.stochastic === true ? ( this.sampleNoise ?? bindHierarchicalHashedWeyl( this._resolution, 47 ) ) : null;

		const computeScreenBorderFactor = Fn( ( [ uvCoord, borderWidth ] ) => {

			const border = borderWidth.max( 1e-4 );

			// Distance to the nearest screen edge — uniform falloff at corners.
			const edgeDist = min(
				min( uvCoord.x, float( 1 ).sub( uvCoord.x ) ),
				min( uvCoord.y, float( 1 ).sub( uvCoord.y ) )
			);

			// Two smoothsteps for a softer ease-in-out than a single ramp.
			const t = edgeDist.smoothstep( 0, border );

			return t.smoothstep( 0, 1 ).pow( 0.125 );

		}, { uvCoord: 'vec2', borderWidth: 'float', return: 'float' } );

		const outputs = struct( { color: 'vec4', hitDistance: 'float', ray: 'vec4' } );

		const ssr = Fn( () => {

			const noise = this.stochastic === true ? sampleMarchNoise( uvNode, this._noiseIndex ) : null;
			// reconstruct at the depth texel center

			const depthSize = vec2( textureSize( this.depthNode ) ).toConst();
			const uvPos = uvNode.mul( depthSize ).floor().add( 0.5 ).div( depthSize ).toVar();

			const depth = sampleDepth( uvPos ).toVar();

			// Skip background pixels (cleared far-plane depth); the target is cleared each frame.
			isBackgroundDepth( depth ).discard();

			const viewPosition = getViewPosition( uvPos, depth, this._cameraProjectionMatrixInverse ).toVar();
			const worldPosition = this._cameraWorldMatrix.mul( vec4( viewPosition, 1.0 ) ).xyz.toVar();
			const viewNormal = this.normalNode.rgb.toVar();

			const viewIncidentDir = ( ( this.camera.isPerspectiveCamera ) ? normalize( viewPosition ) : vec3( 0, 0, - 1 ) ).toVar();

			// The node system samples the metalness/roughness textures at the current uv,
			// so no explicit sample() is needed here.
			if ( this.stochastic === false && this._reflectNonMetals === false ) {

				float( this.metalnessNode ).lessThanEqual( 0.0 ).discard();

			}

			const roughness = float( this.roughnessNode ?? 0 );
			const glossiness = min( roughness.div( 0.25 ), 1 ).oneMinus();
			const hitBorderWidth = this.screenEdgeFade.mul( glossiness );

			const V = viewIncidentDir.negate().normalize().toVar();

			// the material applies its BRDF, so the rays gather plain radiance

			let viewReflectDir, specDominantFactor;
			let ray = vec4( 0 );

			if ( this.stochastic === false ) {

				viewReflectDir = reflect( viewIncidentDir, viewNormal ).normalize().toVar();
				specDominantFactor = float( 1 );

			} else {

				const Xi = noise.toVar();
				// mirror bias trades the unbiased GGX lobe for lower variance
				Xi.y.assign( mix( Xi.y, 0.0, this.mirrorBias.mul( Xi.w.sqrt() ) ) );

				viewReflectDir = ggxReflectionSample( viewNormal, V, roughness, Xi ).toVar();

				// Sometimes the GGX sample is facing away from the surface, so we need to re-sample.
				If( viewReflectDir.dot( viewNormal ).lessThan( 0 ), () => {

					viewReflectDir.assign( ggxReflectionSample( viewNormal, V, roughness, Xi.add( Xi.mul( 7 ) ).fract() ) );

				} );

				specDominantFactor = getSpecularDominantFactor( dot( viewNormal, V ).max( 0 ), roughness ).toVar();

				// the direction and its pdf, which ray reuse weights it by
				// ponytail: the plain VNDF pdf, mirrorBias and the re-sample above are not accounted for

				if ( this._reusesRays ) {

					const alpha = roughness.mul( roughness ).max( 0.001 );
					const dotNH = dot( viewNormal, normalize( V.add( viewReflectDir ) ) ).max( 0 );

					ray = vec4( viewReflectDir, D_GGX( { alpha, dotNH } ).div( vndfPdfScale( dot( viewNormal, V ).max( 1e-4 ), alpha ) ) );

				}

			}

			const maxReflectRayLen = this.maxDistance.div( dot( viewIncidentDir.negate(), viewNormal ).max( 1e-4 ) ).toVar();

			const d1viewPosition = viewPosition.add( viewReflectDir.mul( maxReflectRayLen ) ).toVar();

			// Camera type is fixed at build time, so guard the near-plane clamp with a JS branch
			// rather than a runtime uniform (the orthographic case compiles it out entirely).
			if ( this.camera.isPerspectiveCamera ) {

				If( d1viewPosition.z.greaterThan( this._cameraNear.negate() ), () => {

					const t = sub( this._cameraNear.negate(), viewPosition.z ).div( viewReflectDir.z );
					d1viewPosition.assign( viewPosition.add( viewReflectDir.mul( t ) ) );

				} );

			}

			// the ray in UV and projected depth, where it is linear, clipped to the screen so all steps land on visible texels

			const origin = vec3( uvPos, depth ).toConst();
			const rayEnd = getScreenPositionAndDepth( d1viewPosition, this._cameraProjectionMatrix ).toConst();
			const extent = rayEnd.xy.sub( uvPos ).toConst();
			const exitT = vec2(
				extent.x.greaterThanEqual( 0 ).select( uvPos.x.oneMinus(), uvPos.x ),
				extent.y.greaterThanEqual( 0 ).select( uvPos.y.oneMinus(), uvPos.y )
			).div( extent.abs().max( 1e-9 ) );
			const end = mix( origin, rayEnd, min( exitT.x, exitT.y ).min( 1 ) ).toConst();

			// dominant-axis ray length in texels (used for the per-step floor below)
			const pixels = end.xy.sub( uvPos ).mul( this._resolution ).abs().toConst();
			const rayLen = max( pixels.x, pixels.y ).max( 1 ).toVar();

			// Blur traces a single mirror ray, so spend steps in proportion to the ray's screen-space
			// length (cheap for the short rays that dominate). Scatter needs a fixed, bounded count for
			// coherent stochastic sampling; each step then spans the whole ray as rayVec / totalStep.
			const totalStep = int( this.stochastic === false
				? trunc( max( pixels.x, pixels.y ).mul( this.quality.clamp() ) ).max( int( 1 ) ).toConst()
				: this.quality.clamp().mul( MAX_STEPS ).max( float( 1 ) ) ).toConst();

			const uvPixelStepX = vec2( this._resolution.x.reciprocal(), float( 0 ) ).toVar();

			const output = vec4( 0 ).toVar();
			const hitDistance = this.stochastic === true ? float( 0 ).toVar() : null;
			const hit = float( 0 ).toVar();

			// Ray parameter s ∈ [0,1] for step `idx`. Blur marches uniformly (matching the original loop:
			// one ~texel step per iteration). Scatter uses an exponential remap `(idx/steps)^stepExponent`
			// that concentrates samples near the origin, floored to ≥1 texel/step; `jitter` dissolves banding.
			const sampleFraction = this.stochastic === false
				? ( idx ) => idx.div( totalStep )
				: ( idx ) => max(
					idx.add( noise.z.sub( 0.5 ) ).div( totalStep ).pow( this.stepExponent ),
					idx.div( rayLen )
				);

			// Trace toward d1, looking for an intersection with the depth buffer.

			const near = this._cameraNear;
			const far = this._cameraFar;

			// view-space point on the ray at s, the ray is linear in UV and projected depth

			const rayPointAt = ( s ) => getViewPosition( mix( origin.xy, end.xy, s ), mix( origin.z, end.z, s ), this._cameraProjectionMatrixInverse );

			// the distance of the surface at a depth from the ray and the thickness it has to be within

			const reach = ( uvS, raw ) => {

				const d = projectionDepth( raw, near, far );
				const vP = getViewPosition( uvS, d, this._cameraProjectionMatrixInverse );
				const minThickness = getViewPosition( uvS.add( uvPixelStepX ), d, this._cameraProjectionMatrixInverse ).x.sub( vP.x ).mul( 3 );

				return { d, away: pointToLineDistance( vP, viewPosition, d1viewPosition ), tk: max( minThickness, this.thickness ) };

			};

			const result = traceLinear( this.depthNode, origin, end, {
				steps: totalStep.sub( 1 ),
				parameter: ( index ) => sampleFraction( index.add( 1 ) ),
				near,
				far,
				refine: this.binaryRefine,
				acceptHit: ( uvS, s, raw, lastS ) => {

					// Gate by thickness so an occluder gap doesn't end the trace, and by the normal so the ray
					// reflects off a surface facing it.
					const { d, away, tk } = reach( uvS, raw );

					// A hit that gets refined may use a wider coarse tolerance.
					const tolerance = lastS !== undefined ? max( tk, distance( rayPointAt( lastS ), rayPointAt( s ) ) ) : tk;

					return isBackgroundDepth( d ).not()
						.and( away.lessThanEqual( tolerance ) )
						.and( dot( viewReflectDir, this.normalNode.sample( uvS ).rgb ).lessThan( 0 ) );

				},
				refineHit: ( uvS ) => dot( viewReflectDir, this.normalNode.sample( uvS ).rgb ).lessThan( 0 )
			} );

			const hitUvS = result.uv;
			const hitD = projectionDepth( result.depth, near, far ).toConst();

			If( result.hit, () => {

				// Shade the hit, reusing the depth fetched during the march (or refinement).
				const uvS = hitUvS;
				const vP = getViewPosition( uvS, hitD, this._cameraProjectionMatrixInverse ).toVar();

				// In blur mode the ratio² falloff re-grows past maxDistance, so over-range hits are
				// misses. The scatter path bounds reach via ray length, so every hit shades.
				const distancePointPlane = this.stochastic === false ? pointPlaneDistance( vP, viewPosition, viewNormal ).toVar() : float( 0 );
				const withinRange = distancePointPlane.lessThanEqual( this.maxDistance ).toVar();

				If( withinRange, () => {

					// the alpha of a reprojected beauty is its history support, zero where it is missing
					const reflectColor = this.colorNode.sample( uvS ).toConst();
					let weightedColor = reflectColor.rgb.mul( reflectColor.a );
					let coverage = reflectColor.a;

					if ( this.stochastic === true ) {

						// near the screen borders the material's environment takes over
						const borderFactor = computeScreenBorderFactor( uvS, hitBorderWidth ).toConst();
						weightedColor = weightedColor.mul( borderFactor );
						coverage = coverage.mul( borderFactor );

					} else {

						// the mirror path fades hits out toward maxDistance
						const ratio = float( 1 ).sub( distancePointPlane.div( this.maxDistance ) ).toVar();
						const fade = ratio.mul( ratio ).toConst();
						weightedColor = weightedColor.mul( fade );

						// the fade exceeds 1 for a hit behind the plane of the surface
						coverage = coverage.mul( fade.min( 1 ) );

					}

					hit.assign( 1 );
					output.assign( vec4( weightedColor, coverage ) );

					if ( this.stochastic === true ) {

						const hitWorldPosition = this._cameraWorldMatrix.mul( vec4( vP, 1.0 ) ).xyz;
						hitDistance.assign( distance( worldPosition, hitWorldPosition ).mul( specDominantFactor ) );

					}

				} );

			} );

			// a miss leaves the output empty, so the material's environment fills it

			if ( this.stochastic === true ) {

				If( hit.equal( 0 ), () => {

					hitDistance.assign( ENV_RAY_LENGTH );

				} );

			}

			const lum = luminance( output.rgb ).max( 1e-4 ).toVar();
			output.rgb.mulAssign( this.maxLuminance.div( lum ).min( 1 ) );

			// scale the reflection color by the user-controlled intensity
			output.rgb.mulAssign( this.intensity );

			output.a.mulAssign( this.intensity );

			return this.stochastic === true ? outputs( output.max( 0 ), hitDistance, ray ) : output.max( 0 );

		} );

		// Ray reuse, Stachowiak 2015: each ray is weighted by the BRDF of the pixel that reuses it over the
		// pdf it was sampled with, and the sum is normalized by the weights (a ratio estimator). The result
		// stays radiance premultiplied by coverage: the material applies its BRDF.

		const resolve = Fn( () => {

			const depthSize = vec2( textureSize( this.depthNode ) ).toConst();
			const uvPos = uvNode.mul( depthSize ).floor().add( 0.5 ).div( depthSize ).toVar();
			const depth = sampleDepth( uvPos ).toVar();

			isBackgroundDepth( depth ).discard();

			const traceColor = texture( this._traceRenderTarget.textures[ 0 ] );
			const traceRay = texture( this._traceRenderTarget.textures[ 2 ] );

			const viewPosition = getViewPosition( uvPos, depth, this._cameraProjectionMatrixInverse ).toVar();
			const N = this.normalNode.rgb.toVar();
			const V = ( this.camera.isPerspectiveCamera ? normalize( viewPosition ).negate() : vec3( 0, 0, 1 ) ).toVar();
			const dotNV = dot( N, V ).max( 1e-4 ).toVar();
			const alpha = float( this.roughnessNode ?? 0 ).pow2().max( 0.001 ).toVar();
			const pdfScale = vndfPdfScale( dotNV, alpha ).toVar();

			// the Fresnel term varies across the lobe of a dielectric, so it is part of the weight

			const f0 = this.metalnessNode !== null ? mix( float( 0.04 ), float( 1 ), float( this.metalnessNode ) ).toVar() : null;

			const pixelWidth = getViewPosition( uvPos.add( vec2( this._resolution.x.reciprocal(), 0 ) ), depth, this._cameraProjectionMatrixInverse ).x.sub( viewPosition.x ).toVar();

			const coord = ivec2( uvNode.mul( this._resolution ) ).toVar();
			const last = ivec2( this._resolution ).sub( 1 ).toVar();
			const own = textureLoad( traceColor, coord ).toVar();

			const angle = bindAnalyticNoise( this._resolution, 71 )( uvNode, this._noiseIndex ).x.mul( 2 * Math.PI ).toVar();
			const rotation = vec2( cos( angle ), sin( angle ) ).toVar();

			const sum = vec4( 0 ).toVar();
			const total = float( 0 ).toVar();

			const accumulate = ( texel, isOwn ) => {

				// The direction of the ray is reused, not its hit point: aiming at a hit that is as near as
				// the neighbor itself changes the direction, and with it the weight, by a large amount.

				const ray = textureLoad( traceRay, texel ).toVar();
				const L = ray.xyz;
				const dotNL = dot( N, L ).toVar();

				// a ray is usable when it was traced and leaves the surface of this pixel

				let usable = ray.w.greaterThan( 0 ).and( dotNL.greaterThan( 0 ) );

				if ( isOwn === false ) {

					// a neighbor on another surface sees other things

					const neighborUV = vec2( texel ).add( 0.5 ).div( this._resolution ).toVar();
					const neighborPosition = getViewPosition( neighborUV, sampleDepth( neighborUV ), this._cameraProjectionMatrixInverse );

					usable = usable.and( texel.notEqual( coord ).any() )
						.and( dot( N, this.normalNode.sample( neighborUV ).rgb ).greaterThan( 0.9 ) )
						.and( dot( N, neighborPosition.sub( viewPosition ) ).abs().lessThan( pixelWidth.mul( 2 ) ) );

				}

				If( usable, () => {

					const H = normalize( V.add( L ) ).toVar();

					// the distribution cancels against the pdf of the pixel's own ray, which keeps a mirror stable

					const lobe = isOwn ? pdfScale : D_GGX( { alpha, dotNH: dot( N, H ).max( 0 ) } ).div( ray.w );

					let weight = V_GGX_SmithCorrelated( { alpha, dotNL, dotNV } ).mul( dotNL ).mul( lobe );

					if ( f0 !== null ) weight = weight.mul( F_Schlick( { f0, f90: float( 1 ), dotVH: dot( V, H ).max( 0 ) } ) );

					weight = weight.toVar();

					sum.addAssign( textureLoad( traceColor, texel ).mul( weight ) );
					total.addAssign( weight );

				} );

			};

			accumulate( coord, true );

			for ( const [ x, y ] of REUSE_OFFSETS ) {

				const offset = vec2( rotation.x.mul( x ).sub( rotation.y.mul( y ) ), rotation.y.mul( x ).add( rotation.x.mul( y ) ) );

				accumulate( coord.add( ivec2( offset.round() ) ).clamp( ivec2( 0 ), last ).toVar(), false );

			}

			// without a usable ray the pixel keeps its own result

			const color = total.greaterThan( 0 ).select( sum.div( total.max( 1e-6 ) ), own );

			return outputs( color, textureLoad( texture( this._traceRenderTarget.textures[ 1 ] ), coord ).r, vec4( 0 ) );

		} );

		this._ssrFn = ssr;
		this._resolveFn = resolve;
		this._sharedContext = builder.getSharedContext();
		this._buildSSRMaterial();

		const reflectionBuffer = texture( this._ssrRenderTarget.texture );

		if ( this.stochastic === false ) {

			this._buildBlurMaterial();

		}

		this._copyMaterial.fragmentNode = reflectionBuffer;
		this._copyMaterial.needsUpdate = true;

		//

		return this.getTextureNode();

	}

	getRenderTarget() {

		return this._ssrRenderTarget;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._ssrRenderTarget.dispose();
		this._traceRenderTarget.dispose();
		this._blurRenderTarget.dispose();

		this._ssrMaterial.dispose();
		this._resolveMaterial.dispose();
		this._blurMaterial.dispose();
		this._copyMaterial.dispose();

	}

}

export default SSRNode;

/**
 * TSL function for creating screen space reflections (SSR).
 *
 * @tsl
 * @function
 * @param {Node<vec4>} colorNode - The node that represents the beauty pass.
 * @param {Node<float>} depthNode - A node that represents the beauty pass's depth.
 * @param {Node<vec3>} normalNode - A node that represents the beauty pass's unit view-space normals.
 * @param {SSRNodeOptions} [options] - Optional inputs for material data.
 * @returns {SSRNode}
 */
export const ssr = ( colorNode, depthNode, normalNode, options = {} ) => new SSRNode(
	nodeObject( colorNode ),
	nodeObject( depthNode ),
	nodeObject( normalNode ),
	options
);
