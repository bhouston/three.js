import { Fn, If, cross, distance, dot, float, getViewPosition, int, luminance, max, min, mix, nodeObject, normalize, outputStruct, passTexture, reference, struct, sub, textureSize, uniform, uv, vec2, vec3, vec4, context, isBackgroundDepth, projectionDepth, getScreenPositionAndDepth } from 'three/tsl';
import { HalfFloatType, Matrix4, NodeMaterial, NodeUpdateType, QuadMesh, RedFormat, RenderTarget, RendererUtils, Node, Vector2, Vector3 } from 'three/webgpu';
import { bindAnalyticNoise } from '../utils/RNoise.js';
import { ENV_RAY_LENGTH, getSpecularDominantFactor, ggxReflectionSample } from '../utils/SpecularHelpers.js';
import { traceLinear } from '../utils/traceLinear.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
let _rendererState;

// Maximum ray-march step count; `quality` (0..1) scales it to a fixed per-ray count.
const MAX_STEPS = 64;

// Screen-edge fade of a hit's coverage.
const computeScreenBorderFactor = /*@__PURE__*/ Fn( ( [ uvCoord, borderWidth ] ) => {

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

/**
 * @typedef {Object} SSRNodeOptions
 * @property {Node<float>} [roughnessNode=null] - Per-pixel roughness that drives the GGX sampling.
 * @property {boolean} [binaryRefine=false] - Sub-step binary-search refinement of detected hits. Compile-time constant (baked into the shader at construction).
 * @property {Camera} [camera=null] - Camera the scene is rendered with. Inferred from the color pass when omitted.
 */

/**
 * Post processing node for computing stochastic screen space reflections (SSR). Each pixel traces
 * a GGX-sampled ray, so the output is noisy and expects a temporal/spatial denoiser downstream.
 * For blurred mirror reflections, see {@link MirrorSSRNode}.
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
			roughnessNode = null,
			binaryRefine = false
		} = options;

		let camera = options.camera ?? null;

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
		 * Per-pixel roughness, used to drive the GGX reflection sampling. When `null`,
		 * the shader treats surfaces as fully smooth.
		 *
		 * @type {?Node<float>}
		 */
		this.roughnessNode = roughnessNode;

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
		 * takes over. `0` disables it.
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
		 * multiplies; assigning a new value recompiles the SSR material.
		 *
		 * @type {number}
		 * @default 2
		 */
		this._stepExponent = 2;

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
		this._ssrRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: 2 } );
		this._ssrRenderTarget.texture.name = 'SSR / Reflections';
		this._ssrRenderTarget.textures[ 1 ].name = 'SSR / Hit Distance';
		this._ssrRenderTarget.textures[ 1 ].format = RedFormat;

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
		this._sharedContext = null;

		/**
		 * The result of the effect is represented as a separate texture node.
		 *
		 * @private
		 * @type {PassTextureNode}
		 */
		this._textureNode = passTexture( this, this._ssrRenderTarget.texture );

		/**
		 * The hit distance of the reflection.
		 *
		 * @private
		 * @type {?PassTextureNode}
		 */
		this._hitDistanceNode = passTexture( this, this._ssrRenderTarget.textures[ 1 ] );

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
	 * Rebuilds the SSR material's node graph by re-invoking the fragment `Fn`, which
	 * re-bakes the compile-time constants (e.g. {@link SSRNode#binaryRefine}) at their
	 * current values. A no-op until {@link SSRNode#setup} has captured the `Fn`.
	 *
	 * @private
	 */
	_buildSSRMaterial() {

		if ( this._ssrFn === null ) return;

		this._ssrMaterial.contextNode = context( this._sharedContext );
		this._ssrMaterial.fragmentNode = this._ssrFragment( this._ssrFn() );
		this._ssrMaterial.needsUpdate = true;

	}

	/**
	 * Returns the SSR material's fragment output for the result of the fragment `Fn`.
	 *
	 * @private
	 * @param {Node} result - The result of the fragment `Fn`.
	 * @return {Node} The fragment output.
	 */
	_ssrFragment( result ) {

		return outputStruct( result.get( 'color' ), result.get( 'hitDistance' ) );

	}

	/**
	 * Returns the result of the effect as a texture node.
	 *
	 * @return {PassTextureNode} A texture node that represents the result of the effect.
	 */
	getTextureNode() {

		return this._textureNode;

	}

	/**
	 * Returns the world-space hit distance of the reflection, `ENV_RAY_LENGTH` for a miss and 0 without a reflection.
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

		const size = renderer.getDrawingBufferSize( _size );

		_quadMesh.material = this._ssrMaterial;

		this.setSize( size.width, size.height );

		// Advance the noise index once per frame (matches SSGI / Denoise).
		this._noiseIndex.value = ( this._noiseIndex.value + 1 ) % 0x7fffffff;

		// clear

		renderer.setMRT( null );
		renderer.setClearColor( 0x000000, 0 );

		// ssr

		renderer.setRenderTarget( ssrRenderTarget );
		_quadMesh.name = 'SSR / Trace';
		_quadMesh.render( renderer );

		// restore

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * Sets up how a pixel's reflection ray is sampled, stepped and shaded. Called inside the SSR fragment `Fn`.
	 *
	 * @private
	 * @param {Object} surface - The reconstructed surface (`uvNode`, `viewPosition`, `worldPosition`, `viewNormal`, `viewIncidentDir`).
	 * @return {Object} The ray's `direction`, `steps( pixels )`, `fraction( index, steps, rayLen )`, `shade( uv, viewPosition, output )` and `result( output )`.
	 */
	_setupRay( surface ) {

		const { uvNode, worldPosition, viewNormal, viewIncidentDir } = surface;

		const noise = bindAnalyticNoise( this._resolution, 47 )( uvNode, this._noiseIndex );

		const roughness = float( this.roughnessNode ?? 0 );
		const glossiness = min( roughness.div( 0.25 ), 1 ).oneMinus();
		const hitBorderWidth = this.screenEdgeFade.mul( glossiness );

		const V = viewIncidentDir.negate().normalize().toVar();

		// the material applies its BRDF, so the rays gather plain radiance

		const Xi = noise.toVar();
		// mirror bias trades the unbiased GGX lobe for lower variance
		Xi.y.assign( mix( Xi.y, 0.0, this.mirrorBias.mul( Xi.w.sqrt() ) ) );

		const viewReflectDir = ggxReflectionSample( viewNormal, V, roughness, Xi ).toVar();

		// Sometimes the GGX sample is facing away from the surface, so we need to re-sample.
		If( viewReflectDir.dot( viewNormal ).lessThan( 0 ), () => {

			viewReflectDir.assign( ggxReflectionSample( viewNormal, V, roughness, Xi.add( Xi.mul( 7 ) ).fract() ) );

		} );

		const specDominantFactor = getSpecularDominantFactor( dot( viewNormal, V ).max( 0 ), roughness ).toVar();

		// a miss keeps the environment ray length
		const hitDistance = float( ENV_RAY_LENGTH ).toVar();

		return {
			direction: viewReflectDir,
			// a fixed, bounded step count for coherent stochastic sampling
			steps: () => this.quality.clamp().mul( MAX_STEPS ).max( float( 1 ) ),
			// `(index/steps)^stepExponent` concentrates samples near the origin, floored to ≥1 texel/step; the jitter dissolves banding
			fraction: ( index, steps, rayLen ) => max(
				index.add( noise.z.sub( 0.5 ) ).div( steps ).pow( this.stepExponent ),
				index.div( rayLen )
			),
			shade: ( uvS, vP, output ) => {

				// the alpha of a reprojected beauty is its history support, zero where it is missing
				const reflectColor = this.colorNode.sample( uvS ).toConst();

				// near the screen borders the material's environment takes over
				const borderFactor = computeScreenBorderFactor( uvS, hitBorderWidth ).toConst();

				output.assign( vec4( reflectColor.rgb.mul( reflectColor.a ).mul( borderFactor ), reflectColor.a.mul( borderFactor ) ) );

				const hitWorldPosition = this._cameraWorldMatrix.mul( vec4( vP, 1.0 ) ).xyz;
				hitDistance.assign( distance( worldPosition, hitWorldPosition ).mul( specDominantFactor ) );

			},
			result: ( output ) => struct( { color: 'vec4', hitDistance: 'float' } )( output, hitDistance )
		};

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

		const sampleDepth = ( uv ) => projectionDepth( this.depthNode.sample( uv ).r, this._cameraNear, this._cameraFar );

		const ssr = Fn( () => {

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

			const ray = this._setupRay( { uvNode, viewPosition, worldPosition, viewNormal, viewIncidentDir } );
			const viewReflectDir = ray.direction;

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

			const totalStep = int( ray.steps( pixels ) ).toConst();

			const uvPixelStepX = vec2( this._resolution.x.reciprocal(), float( 0 ) ).toVar();

			const output = vec4( 0 ).toVar();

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
				parameter: ( index ) => ray.fraction( index.add( 1 ), totalStep, rayLen ),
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

			// a miss leaves the output empty, so the material's environment fills it

			If( result.hit, () => {

				// Shade the hit, reusing the depth fetched during the march (or refinement).
				const vP = getViewPosition( hitUvS, hitD, this._cameraProjectionMatrixInverse ).toVar();

				ray.shade( hitUvS, vP, output );

			} );

			const lum = luminance( output.rgb ).max( 1e-4 ).toVar();
			output.rgb.mulAssign( this.maxLuminance.div( lum ).min( 1 ) );

			// scale the reflection color by the user-controlled intensity
			output.rgb.mulAssign( this.intensity );

			output.a.mulAssign( this.intensity );

			return ray.result( output.max( 0 ) );

		} );


		this._ssrFn = ssr;
		this._sharedContext = builder.getSharedContext();
		this._buildSSRMaterial();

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
		this._ssrMaterial.dispose();

	}

}

export default SSRNode;

/**
 * TSL function for creating stochastic screen space reflections (SSR).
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
