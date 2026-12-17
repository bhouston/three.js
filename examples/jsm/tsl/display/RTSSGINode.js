import { HalfFloatType, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Vector2 } from 'three/webgpu';
import { Fn, If, PI, context, convertToTexture, cos, cross, depthToViewZ, dot, float, getScreenPositionAndDepth, getViewPosition, fract, hash, uint, isBackgroundDepth, max, min, mix, normalize, passTexture, projectionDepth, reference, screenCoordinate, sin, sqrt, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { rSequence } from '../utils/RNoise.js';
import { traceLinear } from '../utils/traceLinear.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();

let _rendererState;

/**
 * Post processing node for ray traced screen space global illumination (RTSSGI).
 *
 * Traces cosine-weighted rays through the depth buffer per pixel and frame, jittered with
 * a per-pixel shifted R3 sequence. The output is the noisy indirect diffuse irradiance, which is
 * meant to be accumulated by a temporal denoiser, along with the hit fraction in alpha:
 *
 * ```js
 * const gi = rtssgi( beauty, depth, normal, camera );
 * const reprojected = temporalReproject( gi, depth, normalTexture, velocity, camera );
 * const denoised = recurrentDenoise( reprojected, camera, { depth, normal, raw: gi } );
 * reprojected.setHistoryTexture( denoised );
 * ```
 *
 * The effect is rendered at the resolution of the depth.
 *
 * @augments Node
 * @three_import import { rtssgi } from 'three/addons/tsl/display/RTSSGINode.js';
 */
class RTSSGINode extends Node {

	static get type() {

		return 'RTSSGINode';

	}

	/**
	 * Constructs a new RTSSGI node.
	 *
	 * @param {TextureNode} colorNode - The radiance of the scene, e.g. the reprojected beauty of the previous frame.
	 * @param {TextureNode} depthNode - The scene's depth.
	 * @param {Node<vec3>} normalNode - A sampleable node of the scene's unit view-space normals.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 */
	constructor( colorNode, depthNode, normalNode, camera ) {

		super( 'vec4' );

		this.colorNode = colorNode;
		this.depthNode = depthNode;
		this.normalNode = normalNode;
		this.camera = camera;

		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * The maximum ray length in world units.
		 *
		 * @type {UniformNode<float>}
		 * @default 8
		 */
		this.radius = uniform( 8 );

		/**
		 * The maximum ray length on screen, as a fraction of the screen width.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.5
		 */
		this.maxScreenDistance = uniform( 0.5 );

		/**
		 * The number of samples along a ray.
		 *
		 * @type {UniformNode<int>}
		 * @default 8
		 */
		this.stepCount = uniform( 8, 'int' );

		/**
		 * The exponent of the sample distribution. `1` is uniform, larger values put more samples near the ray origin.
		 *
		 * @type {UniformNode<float>}
		 * @default 2
		 */
		this.stepExponent = uniform( 2 );

		/**
		 * How far a ray can be behind the depth in view space and still hit it. Further back it passes behind the surface.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.5
		 */
		this.thickness = uniform( 0.5 );

		/**
		 * A multiplier for the irradiance.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.intensity = uniform( 1 );

		this._rayCount = 1;

		this._cameraProjectionMatrix = uniform( camera.projectionMatrix );
		this._cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );
		this._cameraNear = reference( 'near', 'float', camera );
		this._cameraFar = reference( 'far', 'float', camera );
		this._resolution = uniform( new Vector2() );
		this._frame = uniform( 0, 'uint' );

		this._renderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType } );
		this._renderTarget.texture.name = 'RTSSGI / Irradiance';

		this._material = new NodeMaterial();
		this._material.name = 'RTSSGI';

		this._fn = null;
		this._sharedContext = null;

		this._textureNode = passTexture( this, this._renderTarget.texture );

	}

	/**
	 * The number of rays per pixel and frame. It is baked into the shader, so a new value recompiles it.
	 *
	 * @type {number}
	 * @default 1
	 */
	get rayCount() {

		return this._rayCount;

	}

	set rayCount( value ) {

		if ( value === this._rayCount ) return;

		this._rayCount = value;
		this._buildMaterial();

	}

	/**
	 * Returns irradiance in RGB and the fraction of rays that hit in alpha.
	 *
	 * @return {PassTextureNode} The irradiance.
	 */
	getTextureNode() {

		return this._textureNode;

	}

	updateBefore( frame ) {

		const { renderer } = frame;
		const { width, height } = this.depthNode.value.image;

		this._resolution.value.set( width, height );
		this._renderTarget.setSize( width, height );
		this._frame.value = frame.frameId;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderer.setClearColor( 0x000000, 0 );
		renderer.setRenderTarget( this._renderTarget );

		_quadMesh.material = this._material;
		_quadMesh.name = 'RTSSGI';
		_quadMesh.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	_buildMaterial() {

		if ( this._fn === null ) return;

		this._material.contextNode = context( this._sharedContext );
		this._material.fragmentNode = this._fn();
		this._material.needsUpdate = true;

	}

	setup( builder ) {

		const uvNode = uv();
		const near = this._cameraNear;
		const far = this._cameraFar;
		const projectionMatrix = this._cameraProjectionMatrix;
		const projectionMatrixInverse = this._cameraProjectionMatrixInverse;

		this._fn = Fn( () => {

			const depth = projectionDepth( this.depthNode.sample( uvNode ).r, near, far ).toConst();
			isBackgroundDepth( depth ).discard();

			const viewPosition = getViewPosition( uvNode, depth, projectionMatrixInverse ).toConst();
			const normal = normalize( this.normalNode.sample( uvNode ).rgb ).toConst();

			// start a pixel above the surface so the ray does not hit it

			const pixelSize = projectionMatrixInverse.element( 1 ).y.abs().mul( 2 ).div( this._resolution.y ).mul( this.camera.isPerspectiveCamera ? viewPosition.z.abs() : 1 );
			const startPosition = viewPosition.add( normal.mul( pixelSize ) ).toConst();
			const origin = getScreenPositionAndDepth( startPosition, projectionMatrix ).toConst();

			const tangent = normalize( cross( normal.z.abs().lessThan( 0.999 ).select( vec3( 0, 0, 1 ), vec3( 1, 0, 0 ) ), normal ) ).toConst();
			const bitangent = cross( normal, tangent ).toConst();

			const radiance = vec3( 0 ).toVar();
			const hits = float( 0 ).toVar();

			// Shift each dimension independently per pixel. All rays share the shift,
			// taking consecutive points of the same sequence across frames.

			const seed = uint( screenCoordinate.x ).add( uint( screenCoordinate.y ).shiftLeft( 16 ) ).toConst();
			const shift = vec3( hash( seed ), hash( seed.bitXor( uint( 0x80000000 ) ) ), hash( seed.bitXor( uint( 0x40000000 ) ) ) ).toConst();

			for ( let i = 0; i < this._rayCount; i ++ ) {

				const index = this._frame.mul( uint( this._rayCount ) ).add( uint( i ) );
				const noise = fract( rSequence( index, 3 ).add( shift ) ).toConst();
				const u1 = noise.x;
				const u2 = noise.y;
				const jitter = noise.z;

				// cosine-weighted direction

				const r = sqrt( u1 ).toConst();
				const phi = u2.mul( PI ).mul( 2 ).toConst();
				const direction = tangent.mul( r.mul( cos( phi ) ) ).add( bitangent.mul( r.mul( sin( phi ) ) ) ).add( normal.mul( sqrt( u1.oneMinus() ) ) ).toConst();

				const endPosition = startPosition.add( direction.mul( this.radius ) ).toVar();

				if ( this.camera.isPerspectiveCamera ) {

					// clip the ray at the near plane

					If( endPosition.z.greaterThan( near.negate() ), () => {

						endPosition.assign( startPosition.add( direction.mul( near.negate().sub( startPosition.z ).div( direction.z ) ) ) );

					} );

				}

				// the ray in UV and projected depth, where it is linear, clipped to the screen and to its maximum length on it

				const rayEnd = getScreenPositionAndDepth( endPosition, projectionMatrix ).toConst();
				const extent = rayEnd.xy.sub( origin.xy ).toConst();
				const exitT = vec2(
					extent.x.greaterThanEqual( 0 ).select( origin.x.oneMinus(), origin.x ),
					extent.y.greaterThanEqual( 0 ).select( origin.y.oneMinus(), origin.y )
				).div( extent.abs().max( 1e-9 ) );
				const screenLength = extent.mul( vec2( 1, this._resolution.y.div( this._resolution.x ) ) ).length();
				const end = mix( origin, rayEnd, min( exitT.x, exitT.y ).min( this.maxScreenDistance.div( screenLength.max( 1e-9 ) ) ).min( 1 ) ).toConst();

				const pixels = end.xy.sub( origin.xy ).mul( this._resolution ).abs();
				const rayPixels = max( pixels.x, pixels.y ).max( 1 ).toConst();
				const steps = float( this.stepCount ).toConst();

				const rayZ = ( s ) => getViewPosition( mix( origin.xy, end.xy, s ), mix( origin.z, end.z, s ), projectionMatrixInverse ).z;

				const result = traceLinear( this.depthNode, origin, end, {
					steps: this.stepCount,
					// the steps grow along the ray, are at least a pixel long and end at the end of the ray
					parameter: ( index ) => max( index.add( jitter ).div( steps.sub( 1 ).add( jitter ).max( 1e-4 ) ).pow( this.stepExponent ), index.add( 1 ).div( rayPixels ) ),
					near,
					far,
					refine: true,
					acceptHit: ( uvS, s, raw, lastS, lastInFront ) => {

						// a ray further behind the depth than the thickness passes behind the surface, unless it crossed the depth
						// in this step, which the thickness then tests at the refined hit

						const behind = depthToViewZ( raw, near, far, this.camera ).sub( rayZ( s ) ).lessThan( this.thickness );

						return isBackgroundDepth( projectionDepth( raw, near, far ) ).not().and( lastInFront !== undefined ? lastInFront.or( behind ) : behind );

					}
				} );

				If( result.hit, () => {

					hits.addAssign( 1 );

					// the back of a surface is black

					If( dot( direction, this.normalNode.sample( result.uv ).rgb ).lessThan( 0 ), () => {

						radiance.addAssign( this.colorNode.sample( result.uv ).rgb );

					} );

				} );

			}

			// the cosine and the PDF cancel out, which leaves PI times the mean radiance

			return vec4( radiance.mul( this.intensity ).mul( Math.PI / this._rayCount ), hits.div( this._rayCount ) );

		} );

		this._sharedContext = builder.getSharedContext();
		this._buildMaterial();

		return this._textureNode;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._renderTarget.dispose();
		this._material.dispose();

	}

}

export default RTSSGINode;

/**
 * TSL function for creating a ray traced screen space global illumination (RTSSGI) effect.
 *
 * @tsl
 * @function
 * @param {Node<vec4>} colorNode - The radiance of the scene, e.g. the reprojected beauty of the previous frame.
 * @param {TextureNode} depthNode - The scene's depth.
 * @param {Node<vec3>} normalNode - A sampleable node of the scene's unit view-space normals.
 * @param {Camera} camera - The camera the scene is rendered with.
 * @return {RTSSGINode}
 */
export const rtssgi = ( colorNode, depthNode, normalNode, camera ) => new RTSSGINode( convertToTexture( colorNode ), depthNode, normalNode, camera );
