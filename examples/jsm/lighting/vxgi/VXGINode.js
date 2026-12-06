import { RenderTarget, Vector2, Vector3, Node, QuadMesh, NodeMaterial, RendererUtils, HalfFloatType, RGBAFormat, RedFormat } from 'three/webgpu';
import { Fn, NodeUpdateType, uniform, reference, vec2, vec4, float, uv, mix, reflect, select, sample, texture, passTexture, property, getViewPosition, getNormalFromDepth, screenCoordinate, interleavedGradientNoise, normalize, floor, exp2, pow, min, max, PI, Loop, If, Break, outputStruct, context, projectionDepth, screenUV } from 'three/tsl';

import { jointBilateralUpsample } from '../../tsl/display/JointBilateralUpsample.js';
import { VXGIVolume } from './VXGIVolume.js';
import { createConeTracer, gather, clipmapLevel, clipmapUVW } from './VXGIConeTracer.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _upsampleMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();

const TEMPORAL_SHIFT = 5.588238;
const TEMPORAL_CYCLE = 64;

let _rendererState;

/**
 * Post processing node for voxel based global illumination. The scene is voxelized into a
 * {@link VXGIVolume}, a clipmap that follows the camera, and indirect diffuse light, ambient
 * occlusion and optionally glossy reflections are gathered per pixel with approximate voxel
 * cone tracing. The cones are traced at a reduced resolution and upsampled along depth and normals.
 *
 * The node is a middle path between SSGI and Light Probe Grids:
 *
 * - Compared to `SSGINode` it is free of screen-space artifacts and provides noticeably more
 *   consistent lighting, since off-screen surfaces and thin occluders contribute.
 *   However, it is less dynamic: only objects marked with `volume.setDynamic()` may move, other
 *   geometry changes require a re-voxelization (`needsUpdate = true`).
 * - Compared to `LightProbeGrid` it supports dynamic lighting without a new baking process and
 *   produces a better overall lighting quality with less light bleeding. However, it is more
 *   expensive and therefore less suitable for performance restricted use cases.
 *
 * The quality/performance of the effect mainly depend on the voxel resolution, the number of cones
 * traced per pixel as well as the apeture of the cones.
 *
 * Lights and their shadow maps are picked up automatically. Set `volume.environment` for exterior lighting.
 *
 * References:
 * - {@link https://research.nvidia.com/publication/2011-09_interactive-indirect-illumination-using-voxel-cone-tracing}:
 *   Crassin et al., Interactive Indirect Illumination Using Voxel Cone Tracing, Pacific Graphics 2011.
 *
 * Note: This node can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * @augments Node
 * @three_import import { vxgi } from 'three/addons/lighting/vxgi/VXGINode.js';
 */
class VXGINode extends Node {

	static get type() {

		return 'VXGINode';

	}

	/**
	 * Constructs a new voxel GI node.
	 *
	 * @param {TextureNode} depthNode - A texture node that represents the scene's depth.
	 * @param {?TextureNode} normalNode - A texture node that represents the scene's view space normals.
	 * @param {Scene} scene - The scene to voxelize.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 * @param {number} [resolution=64] - Number of voxels along each axis of a clipmap level. Must be even.
	 */
	constructor( depthNode, normalNode, scene, camera, resolution = 64 ) {

		super( 'vec4' );

		/**
		 * A node that represents the scene's depth.
		 *
		 * @type {TextureNode}
		 */
		this.depthNode = depthNode;

		/**
		 * A node that represents the scene's normals. If `null`, normals are reconstructed from depth.
		 *
		 * @type {?TextureNode}
		 */
		this.normalNode = normalNode;

		/**
		 * A node that represents the scene's roughness. If set before the first render, a cone
		 * is traced along the reflection vector and `getSpecularNode()` holds its result.
		 *
		 * @type {?TextureNode}
		 * @default null
		 */
		this.roughnessNode = null;

		/**
		 * A node that represents the scene's velocity. If set before the first render, the result
		 * is accumulated over time, which resolves the noise of the reduced resolution.
		 *
		 * @type {?TextureNode}
		 * @default null
		 */
		this.velocityNode = null;

		/**
		 * The weight of the history in the temporal accumulation.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.9
		 */
		this.historyWeight = uniform( 0.9 );

		/**
		 * The resolution of the cone tracing relative to the drawing buffer. The result is upsampled if below `1`.
		 *
		 * @type {number}
		 * @default 0.5
		 */
		this.resolutionScale = 0.5;

		/**
		 * The scene to voxelize.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * The camera the scene is rendered with.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The voxel volume. Use it to configure the clipmap, layers and bounces.
		 *
		 * @type {VXGIVolume}
		 */
		this.volume = new VXGIVolume( resolution );

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		 * its effect once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * Number of cones traced per pixel. Should be in the range `[2, 8]`.
		 *
		 * Mainly defines the quality and precision of the Voxel Cone Tracing. A value of
		 * `2` - `4` is the recommended setting. Use `2` for performance restricted use cases.
		 *
		 * @type {UniformNode<uint>}
		 * @default 3
		 */
		this.coneCount = uniform( 3, 'uint' );

		/**
		 * Aperture of the diffuse cones in degrees. Wider cones are faster (fewer steps) but leak
		 * and over-occlude more, narrow cones are more precise but noisier and take more steps.
		 * Choose it together with {@link VXGINode#coneCount}. Should be in the range `[10, 90]`.
		 *
		 * @type {UniformNode<float>}
		 * @default 40
		 */
		this.coneAngle = uniform( 40 );

		/**
		 * Intensity of the indirect diffuse irradiance.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.giIntensity = uniform( 1 );

		/**
		 * Power function applied to AO to make it appear darker/lighter.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.aoIntensity = uniform( 1 );

		/**
		 * The darkest value the ambient occlusion can reach. Lifts creases and contact regions out
		 * of pure black, which voxel-traced occlusion tends to overestimate at the resolution of
		 * a voxel. `0` keeps the full occlusion range.
		 *
		 * @type {UniformNode<float>}
		 * @default 0
		 */
		this.aoMinVisibility = uniform( 0 );

		/**
		 * Occlusion is weighted by `1 / ( 1 + distance / aoDistance )` for AO, so occluders at this
		 * world-space distance count half. `0` disables the falloff.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.aoDistance = uniform( 1 );

		/**
		 * Offset of the cone origins along the surface normal in voxels of the level at the surface. The surface's own voxel
		 * can extend up to half a voxel above the surface and the trilinear footprint of a sample
		 * spans another half voxel, so 1.5 voxels avoid self-occlusion in every case.
		 *
		 * @type {UniformNode<float>}
		 * @default 1.5
		 */
		this.normalOffset = uniform( 1.5 );

		/**
		 * Debug visualization of the volume: `0` = off, `1` = radiance voxels, `2` = per-axis opacity voxels.
		 * The visualization replaces the GI output.
		 *
		 * @type {UniformNode<int>}
		 * @default 0
		 */
		this.debug = uniform( 0, 'int' );

		/**
		 * The clipmap level shown by the debug visualization.
		 *
		 * @type {UniformNode<float>}
		 * @default 0
		 */
		this.debugLevel = uniform( 0 );

		/**
		 * Whether to use temporal filtering or not. Setting this property to `true` requires the
		 * usage of `TRAANode`. Cone directions are then rotated per frame to converge the noise.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.useTemporalFiltering = true;

		// private uniforms

		this._resolution = uniform( new Vector2() );
		this._cameraPositionNode = uniform( new Vector3() ).onRenderUpdate( ( _, self ) => self.value.setFromMatrixPosition( camera.matrixWorld ) );
		this._frame = uniform( 0 );
		this._cameraProjectionMatrix = uniform( camera.projectionMatrix );
		this._cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );
		this._cameraWorldMatrix = uniform( camera.matrixWorld );
		this._cameraNear = reference( 'near', 'float', camera );
		this._cameraFar = reference( 'far', 'float', camera );

		/**
		 * The render target the cones are traced into. The textures hold the AO, the GI
		 * and the specular radiance.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._renderTarget = this._createRenderTarget();

		/**
		 * The render target the traced result is upsampled into.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._upsampleTarget = this._createRenderTarget();

		/**
		 * The upsampled result of the previous frame.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._historyTarget = this._createRenderTarget();

		this._historyNodes = this._historyTarget.textures.map( ( map ) => texture( map ) );

		this._material = new NodeMaterial();
		this._material.name = 'VXGI';

		this._upsampleMaterial = new NodeMaterial();
		this._upsampleMaterial.name = 'VXGI.Upsample';

		// the shared context of the last build and the environment the material was built with

		this._sharedContext = null;
		this._environment = null;

		this._aoNode = passTexture( this, this._upsampleTarget.textures[ 0 ] );
		this._giNode = passTexture( this, this._upsampleTarget.textures[ 1 ] );
		this._specularNode = passTexture( this, this._upsampleTarget.textures[ 2 ] );

	}

	_createRenderTarget() {

		const renderTarget = new RenderTarget( 1, 1, { depthBuffer: false, count: 3 } );
		const [ ao, gi, specular ] = renderTarget.textures;

		ao.name = 'VXGI / AO';
		ao.type = HalfFloatType;
		ao.format = RedFormat;

		gi.name = 'VXGI / GI';
		gi.type = HalfFloatType;
		gi.format = RGBAFormat;

		specular.name = 'VXGI / Specular';
		specular.type = HalfFloatType;
		specular.format = RGBAFormat;

		return renderTarget;

	}

	/**
	 * Number of cached indirect bounces. See {@link VXGIVolume#bounces}.
	 *
	 * @type {number}
	 */
	get bounces() {

		return this.volume.bounces;

	}

	set bounces( value ) {

		this.volume.bounces = value;
		this.volume.lightingNeedsUpdate = true;

	}

	/**
	 * Whether to trace one bounce per frame and accumulate it into the existing radiance.
	 * See {@link VXGIVolume#continuous}.
	 *
	 * @type {boolean}
	 */
	get continuous() {

		return this.volume.continuous;

	}

	set continuous( value ) {

		this.volume.continuous = value;
		this.volume.lightingNeedsUpdate = true;

	}

	/**
	 * Cones traced per voxel in each bounce of the continuous mode.
	 * See {@link VXGIVolume#continuousTracesPerBounce}.
	 *
	 * @type {UniformNode<uint>}
	 */
	get continuousTracesPerBounce() {

		return this.volume.continuousTracesPerBounce;

	}

	/**
	 * Weight of a new bounce in the radiance of the continuous mode.
	 * See {@link VXGIVolume#continuousAccumulationFactor}.
	 *
	 * @type {UniformNode<float>}
	 */
	get continuousAccumulationFactor() {

		return this.volume.continuousAccumulationFactor;

	}

	/**
	 * Set to `true` to re-voxelize the scene in the next frame.
	 *
	 * @type {boolean}
	 */
	get needsUpdate() {

		return this.volume.needsUpdate;

	}

	set needsUpdate( value ) {

		this.volume.needsUpdate = value;

	}

	/**
	 * Set to `true` to re-inject lighting in the next frame.
	 *
	 * @type {boolean}
	 */
	get lightingNeedsUpdate() {

		return this.volume.lightingNeedsUpdate;

	}

	set lightingNeedsUpdate( value ) {

		this.volume.lightingNeedsUpdate = value;

	}

	/**
	 * Returns the AO result of the effect as a texture node.
	 *
	 * @return {PassTextureNode} A texture node that represents the AO result of the effect.
	 */
	getAONode() {

		return this._aoNode;

	}

	/**
	 * Returns the GI result of the effect as a texture node. The texture holds the indirect
	 * diffuse irradiance, ready to be applied to the lighting via `builtinIndirectDiffuseContext()`.
	 *
	 * @return {PassTextureNode} A texture node that represents the GI result of the effect.
	 */
	getGINode() {

		return this._giNode;

	}

	/**
	 * Returns the GI as an indirect diffuse source for `builtinIndirectContext()`.
	 * It adds to the sources behind it.
	 *
	 * @return {Node<vec4>} The irradiance, with a coverage of zero.
	 */
	getDiffuseSource() {

		return vec4( this._giNode.sample( screenUV ).rgb, 0 );

	}

	/**
	 * Returns the specular result of the effect as a texture node. The texture holds the radiance
	 * arriving along the reflection vector. Requires {@link VXGINode#roughnessNode}.
	 *
	 * @return {PassTextureNode} A texture node that represents the specular result of the effect.
	 */
	getSpecularNode() {

		return this._specularNode;

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width of the effect.
	 * @param {number} height - The height of the effect.
	 */
	setSize( width, height ) {

		const scale = this.resolutionScale;

		this._resolution.value.set( Math.max( 1, Math.round( width * scale ) ), Math.max( 1, Math.round( height * scale ) ) );
		this._renderTarget.setSize( this._resolution.value.x, this._resolution.value.y );
		this._upsampleTarget.setSize( width, height );
		this._historyTarget.setSize( width, height );

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		const { renderer } = frame;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		//

		const size = renderer.getDrawingBufferSize( _size );
		this.setSize( size.width, size.height );

		// voxelization and light injection

		this.volume.update( renderer, this.scene, this.camera, frame.frameId );

		// the sampling code depends on the volume's environment

		if ( this._sharedContext !== null && this._environment !== this.volume.environment ) {

			this._setupMaterial();

		}

		// update temporal uniforms

		if ( this.useTemporalFiltering === true ) {

			this._frame.value = frame.frameId % TEMPORAL_CYCLE;

		} else {

			this._frame.value = 0;

		}

		//

		_quadMesh.material = this._material;
		_quadMesh.name = 'VXGI';

		// clear (white for the AO attachment)

		renderer.setClearColor( 0xffffff, 1 );

		renderer.setRenderTarget( this._renderTarget );
		_quadMesh.render( renderer );

		// at full resolution the traced result is the output

		let output = this._renderTarget;

		if ( this.resolutionScale < 1 || this.velocityNode !== null ) {

			output = this._upsampleTarget;

			this._historyNodes.forEach( ( node, i ) => node.value = this._historyTarget.textures[ i ] );

			_upsampleMesh.material = this._upsampleMaterial;
			_upsampleMesh.name = 'VXGI.Upsample';

			renderer.setRenderTarget( output );
			_upsampleMesh.render( renderer );

			this._upsampleTarget = this._historyTarget;
			this._historyTarget = output;

		}

		this._aoNode.value = output.textures[ 0 ];
		this._giNode.value = output.textures[ 1 ];
		this._specularNode.value = output.textures[ 2 ];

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

		this._sharedContext = builder.getSharedContext();
		this._setupMaterial();

		return this._aoNode;

	}

	/**
	 * Builds the TSL code of the effect into the internal pass material.
	 *
	 * @private
	 */
	_setupMaterial() {

		const volume = this.volume;
		this._environment = volume.environment;
		const uvNode = uv();

		const sampleDepth = ( uv ) => projectionDepth( this.depthNode.sample( uv ).r, this._cameraNear, this._cameraFar );

		const sampleNormal = ( uv ) => ( this.normalNode !== null ) ? this.normalNode.sample( uv ).rgb.normalize() : getNormalFromDepth( uv, this.depthNode.value, this._cameraProjectionMatrixInverse );

		const voxelSize = volume.voxelSizeNode;
		const projectionMatrixInverse = this._cameraProjectionMatrixInverse;

		const trace = createConeTracer( volume, { radianceNode: volume.radianceNode } );

		// the specular result leaves the functions below through a property

		const specularResult = property( 'vec3' );

		const gi = Fn( () => {

			const depth = sampleDepth( uvNode ).toConst();

			depth.greaterThanEqual( 1.0 ).discard();

			const viewPosition = getViewPosition( uvNode, depth, projectionMatrixInverse ).toConst();
			const worldPosition = this._cameraWorldMatrix.mul( vec4( viewPosition, 1 ) ).xyz.toConst();
			const viewNormal = sampleNormal( uvNode ).toConst();
			const worldNormal = normalize( this._cameraWorldMatrix.mul( vec4( viewNormal, 0 ) ).xyz ).toConst();

			// interleaved gradient noise for both values: its spatial structure converges well under temporal filtering

			const temporalShift = this._frame.mul( TEMPORAL_SHIFT ).toConst();
			const rotationNoise = interleavedGradientNoise( screenCoordinate.add( temporalShift ) ).toConst();
			const elevationNoise = interleavedGradientNoise( screenCoordinate.add( temporalShift ).add( vec2( 5.588238, 3.14159 ) ) ).toConst();

			const CONE_COUNT = this.coneCount.toConst();
			const tanHalfAngle = this.coneAngle.mul( 0.5 ).radians().tan().toConst();
			const traceDistance = volume.traceDistanceNode;
			const aoDistance = this.aoDistance;
			const surfaceVoxelSize = voxelSize.mul( exp2( clipmapLevel( volume, worldPosition ).lod ) );
			const origin = worldPosition.add( worldNormal.mul( surfaceVoxelSize.mul( this.normalOffset ) ) ).toConst();

			const { color: radiance, ao: occlusion } = gather( trace, origin, worldNormal, CONE_COUNT, tanHalfAngle, traceDistance, rotationNoise, elevationNoise, aoDistance );

			// glossy reflection: one cone along the reflection vector, as wide as the surface is rough

			specularResult.assign( 0 );

			if ( this.roughnessNode !== null ) {

				const roughness = this.roughnessNode.sample( uvNode ).r.toConst();
				const reflection = reflect( normalize( worldPosition.sub( this._cameraPositionNode ) ), worldNormal ).toConst();

				specularResult.assign( Fn( () => trace( origin, reflection, roughness.mul( roughness ).max( 0.03 ), traceDistance ).color )() );

			}

			// the mean radiance over the cosine-weighted hemisphere times PI is the irradiance

			const color = radiance.mul( this.giIntensity.mul( PI ) ).toVar();

			const ao = mix( this.aoMinVisibility, float( 1 ), pow( occlusion.oneMinus().clamp(), this.aoIntensity ) ).toVar();

			// debug visualization: march the voxels from the camera

			If( this.debug.greaterThan( 0 ), () => {

				const cameraPosition = this._cameraPositionNode;
				const direction = normalize( worldPosition.sub( cameraPosition ) ).toConst();
				const surfaceDistance = worldPosition.sub( cameraPosition ).length().toConst();
				const level = this.debugLevel.toConst();
				const texel = voxelSize.mul( exp2( level ) ).toConst();

				// the part of the view ray inside the level

				const halfExtent = volume.resolutionNode.mul( 0.5 ).sub( 3 ).mul( texel );
				const t0 = volume.centerNode.sub( halfExtent ).sub( cameraPosition ).div( direction.add( 1e-6 ) ).toConst();
				const t1 = volume.centerNode.add( halfExtent ).sub( cameraPosition ).div( direction.add( 1e-6 ) ).toConst();
				const tNear = min( t0, t1 ).toConst();
				const tFar = max( t0, t1 ).toConst();
				const tMax = min( min( tFar.x, tFar.y ), min( tFar.z, surfaceDistance ) ).toConst();
				const t = max( max( tNear.x, tNear.y ), max( tNear.z, 0 ) ).toVar();

				color.assign( 0 );
				ao.assign( 1 );

				Loop( { start: 0, end: 512, type: 'int', condition: '<', name: 's' }, () => {

					If( t.greaterThanEqual( tMax ), () => {

						Break();

					} );

					const position = cameraPosition.add( direction.mul( t ) ).toConst();
					const snapped = clipmapUVW( volume, floor( position.div( texel ) ).add( 0.5 ).mul( texel ), level ).toConst();

					If( this.debug.equal( 1 ), () => {

						const radiance = volume.radianceNode.sample( snapped ).level( 0 ).toConst();

						If( radiance.a.greaterThan( 0.01 ), () => {

							color.assign( radiance.rgb.div( radiance.a ) );
							Break();

						} );

					} ).Else( () => {

						const opacity = volume.opacityNode.sample( snapped ).level( 0 ).toConst();

						If( opacity.w.greaterThan( 0.01 ), () => {

							color.assign( opacity.xyz );
							Break();

						} );

					} );

					t.addAssign( texel.mul( 0.25 ) );

				} );

			} );

			return vec4( color, ao );

		} );

		const result = gi().toConst();

		this._material.contextNode = context( this._sharedContext );
		this._material.fragmentNode = outputStruct( result.w, vec4( result.xyz, 1 ), vec4( specularResult, 1 ) );
		this._material.needsUpdate = true;

		// joint bilateral upsample of the traced result, the depth of a traced pixel is the scene depth at its center

		const [ aoTexture, giTexture, specularTexture ] = this._renderTarget.textures.map( ( map ) => texture( map ) );

		const traced = sample( ( uv ) => vec4( giTexture.sample( uv ).rgb, aoTexture.sample( uv ).r ) );
		const tracedSpecular = sample( ( uv ) => specularTexture.sample( uv ) );
		const options = { size: this._resolution };

		const upsample = Fn( () => {

			this.depthNode.sample( uvNode ).r.greaterThanEqual( 1.0 ).discard();

			const color = jointBilateralUpsample( traced, this.depthNode, this.depthNode, this.camera, options ).sample( uvNode ).toVar();

			specularResult.assign( jointBilateralUpsample( tracedSpecular, this.depthNode, this.depthNode, this.camera, options ).sample( uvNode ).rgb );

			if ( this.velocityNode !== null ) {

				// the history is bound by the range of the four traced pixels around the pixel

				const base = uvNode.mul( this._resolution ).sub( 0.5 ).floor().toConst();
				const tapUVs = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]].map( ( offset ) => base.add( vec2( ...offset ) ).add( 0.5 ).div( this._resolution ).toConst() );
				const taps = tapUVs.map( ( tapUV ) => traced.sample( tapUV ).toConst() );
				const specularTaps = tapUVs.map( ( tapUV ) => tracedSpecular.sample( tapUV ).rgb.toConst() );

				const [ historyAO, historyGI, historySpecular ] = this._historyNodes;

				const historyUV = uvNode.sub( this.velocityNode.sample( uvNode ).xy.mul( vec2( 0.5, - 0.5 ) ) ).toConst();
				const historyWeight = select( historyUV.greaterThanEqual( 0 ).all().and( historyUV.lessThanEqual( 1 ).all() ), this.historyWeight, 0 ).toConst();

				const history = vec4( historyGI.sample( historyUV ).rgb, historyAO.sample( historyUV ).r ).clamp( taps.reduce( ( a, b ) => min( a, b ) ), taps.reduce( ( a, b ) => max( a, b ) ) );
				const specularHistory = historySpecular.sample( historyUV ).rgb.clamp( specularTaps.reduce( ( a, b ) => min( a, b ) ), specularTaps.reduce( ( a, b ) => max( a, b ) ) );

				color.assign( mix( color, history, historyWeight ) );
				specularResult.assign( mix( specularResult, specularHistory, historyWeight ) );

			}

			return color;

		} );

		const upsampled = upsample().toConst();

		this._upsampleMaterial.contextNode = context( this._sharedContext );
		this._upsampleMaterial.fragmentNode = outputStruct( upsampled.w, vec4( upsampled.xyz, 1 ), vec4( specularResult, 1 ) );
		this._upsampleMaterial.needsUpdate = true;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._renderTarget.dispose();
		this._upsampleTarget.dispose();
		this._historyTarget.dispose();
		this._material.dispose();
		this._upsampleMaterial.dispose();
		this.volume.dispose();

	}

}

export default VXGINode;

/**
 * TSL function for creating a voxel GI effect.
 *
 * @tsl
 * @function
 * @param {TextureNode} depthNode - A texture node that represents the scene's depth.
 * @param {?TextureNode} normalNode - A texture node that represents the scene's view space normals.
 * @param {Scene} scene - The scene to voxelize.
 * @param {Camera} camera - The camera the scene is rendered with.
 * @param {number} [resolution=64] - Number of voxels along each axis of a clipmap level. Must be even.
 * @returns {VXGINode}
 */
export const vxgi = ( depthNode, normalNode, scene, camera, resolution ) => new VXGINode( depthNode, normalNode, scene, camera, resolution );
