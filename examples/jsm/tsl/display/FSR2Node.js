import { FloatType, HalfFloatType, LinearMipmapLinearFilter, Matrix4, NearestFilter, Node, NodeMaterial, NodeUpdateType, QuadMesh, RedFormat, RenderTarget, RendererUtils, RGFormat, StorageBufferAttribute, UnsignedByteType, Vector2 } from 'three/webgpu';
import { atomicMin, atomicStore, clampHalfFloat, computeKernel, context, convertToTexture, depthToViewZ, dot, float, floatBitsToUint, Fn, globalId, If, int, ivec2, length, max, min, mix, OnAfterRenderPipeline, OnBeforeRenderPipeline, outputStruct, passTexture, PI, sign, storage, struct, texture, uintBitsToFloat, uniform, uv, vec2, vec3, vec4, velocity } from 'three/tsl';
import { halton } from '../../math/Halton.js';

// FSR2Node is a port of FidelityFX Super Resolution 2.2:
// https://github.com/GPUOpen-Effects/FidelityFX-FSR2
//
// Copyright (c) 2022-2023 Advanced Micro Devices, Inc. All rights reserved.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
const _jitterMatrix = /*@__PURE__*/ new Matrix4();
const _dispatchSize = [ 1, 1, 1 ];

let _rendererState;

// constants of ffx_fsr2_common.h

const EPSILON = 1e-3;
const FP16_MAX = 65504;
const UPSAMPLE_WEIGHT_SCALE = 1 / 12;
const AVERAGE_WEIGHT_PER_FRAME = 0.74 * UPSAMPLE_WEIGHT_SCALE;
const SHADING_CHANGE_MIP_LEVEL = 4;

const _bilinearOffsets = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]];

const _neighborhood = [
	[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 0, - 1 ], [ - 1, 0 ],
	[ - 1, 1 ], [ 1, 1 ], [ - 1, - 1 ], [ 1, - 1 ]
];

/**
 * A special node that performs temporal upscaling with AMD FidelityFX Super Resolution 2.
 *
 * The inputs (beauty, depth, velocity) are expected at a lower resolution than the renderer's
 * drawing buffer, typically via {@link PassNode#setResolutionScale}. The result has the resolution
 * of the drawing buffer. The beauty must be linear and not tone mapped.
 *
 * References:
 * - {@link https://github.com/GPUOpen-Effects/FidelityFX-FSR2}
 * - Riley/Arcila, FidelityFX Super Resolution 2, GDC 2022, {@link https://gpuopen.com/download/GDC_FidelityFX_Super_Resolution_2_0.pdf}
 *
 * Note: This node requires a WebGPU backend. MSAA must be disabled when FSR 2 is in use.
 *
 * @augments Node
 * @three_import import { fsr2 } from 'three/addons/tsl/display/FSR2Node.js';
 */
class FSR2Node extends Node {

	static get type() {

		return 'FSR2Node';

	}

	/**
	 * Constructs a new FSR 2 node.
	 *
	 * @param {TextureNode} beautyNode - The texture node that represents the input of the effect.
	 * @param {TextureNode} depthNode - A node that represents the scene's depth.
	 * @param {TextureNode} velocityNode - A node that represents the scene's velocity.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 */
	constructor( beautyNode, depthNode, velocityNode, camera ) {

		super( 'vec4' );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isFSR2Node = true;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		 * its effect once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * The texture node that represents the input of the effect.
		 *
		 * @type {TextureNode}
		 */
		this.beautyNode = beautyNode;

		/**
		 * A node that represents the scene's depth.
		 *
		 * @type {TextureNode}
		 */
		this.depthNode = depthNode;

		/**
		 * A node that represents the scene's velocity.
		 *
		 * @type {TextureNode}
		 */
		this.velocityNode = velocityNode;

		/**
		 * The camera the scene is rendered with.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The reactive mask at input resolution, read from the red channel. High values reduce the
		 * influence of the history, e.g. for particles.
		 *
		 * @type {?TextureNode}
		 * @default null
		 */
		this.reactiveNode = null;

		/**
		 * The transparency and composition mask at input resolution, read from the red channel. High
		 * values remove locks and tighten the history clipping, e.g. for animated textures.
		 *
		 * @type {?TextureNode}
		 * @default null
		 */
		this.transparencyNode = null;

		/**
		 * Whether to sharpen the result with RCAS.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.sharpening = true;

		/**
		 * The sharpness of RCAS in the range `[0,1]`.
		 *
		 * @type {number}
		 * @default 0.8
		 */
		this.sharpness = 0.8;

		/**
		 * The number of meters in a world unit.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.metersPerUnit = 1;

		/**
		 * Set to `true` to discard the history in the next frame, e.g. after a camera cut.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.needsReset = true;

		// render targets at input resolution

		this._lumaRenderTarget = createRenderTarget( 'Luma Pyramid', [[ RedFormat, HalfFloatType ]], { generateMipmaps: true, minFilter: LinearMipmapLinearFilter } );
		this._dilatedRenderTarget = createRenderTarget( 'Dilated', [[ RedFormat, FloatType ], [ RGFormat, HalfFloatType ], [ RedFormat, HalfFloatType ]] );
		this._previousDilatedRenderTarget = createRenderTarget( 'Previous Dilated', [[ RedFormat, FloatType ], [ RGFormat, HalfFloatType ], [ RedFormat, HalfFloatType ]] );
		this._preparedRenderTarget = createRenderTarget( 'Prepared Color', [[ undefined, HalfFloatType ], [ RGFormat, UnsignedByteType ]] );

		// render targets at output resolution

		this._accumulateRenderTarget = createRenderTarget( 'Accumulate', [[ undefined, HalfFloatType ], [ RGFormat, HalfFloatType ], [ undefined, UnsignedByteType ]] );
		this._historyRenderTarget = createRenderTarget( 'History', [[ undefined, HalfFloatType ], [ RGFormat, HalfFloatType ], [ undefined, UnsignedByteType ]] );
		this._outputRenderTarget = createRenderTarget( 'Output', [[ undefined, HalfFloatType ]] );

		// exposure and average log luminance

		this._exposureRenderTarget = createRenderTarget( 'Exposure', [[ RGFormat, FloatType ]] );
		this._previousExposureRenderTarget = createRenderTarget( 'Previous Exposure', [[ RGFormat, FloatType ]] );

		// textures

		this._lumaNode = texture( this._lumaRenderTarget.texture );
		this._dilatedDepthNode = texture( this._dilatedRenderTarget.textures[ 0 ] );
		this._dilatedMotionNode = texture( this._dilatedRenderTarget.textures[ 1 ] );
		this._lockLumaNode = texture( this._dilatedRenderTarget.textures[ 2 ] );
		this._previousDilatedMotionNode = texture( this._previousDilatedRenderTarget.textures[ 1 ] );
		this._preparedNode = texture( this._preparedRenderTarget.textures[ 0 ] );
		this._reactiveMasksNode = texture( this._preparedRenderTarget.textures[ 1 ] );
		this._accumulatedNode = texture( this._accumulateRenderTarget.textures[ 0 ] );
		this._historyNode = texture( this._historyRenderTarget.textures[ 0 ] );
		this._lockStatusNode = texture( this._historyRenderTarget.textures[ 1 ] );
		this._lumaHistoryNode = texture( this._historyRenderTarget.textures[ 2 ] );
		this._exposureNode = texture( this._exposureRenderTarget.texture );
		this._previousExposureNode = texture( this._previousExposureRenderTarget.texture );

		// storage written by scattering

		const previousDepth = new StorageBufferAttribute( 1, 1, Uint32Array );
		this._previousDepthAtomic = storage( previousDepth, 'uint' ).toAtomic();
		this._previousDepthNode = storage( previousDepth, 'uint' ).toReadOnly();

		const newLocks = new StorageBufferAttribute( 1, 1, Uint32Array );
		this._newLocksAtomic = storage( newLocks, 'uint' ).toAtomic();
		this._newLocksNode = storage( newLocks, 'uint' ).toReadOnly();

		// uniforms

		this._renderSize = uniform( new Vector2() );
		this._displaySize = uniform( new Vector2() );
		this._jitter = uniform( new Vector2() );
		this._cameraNearFar = uniform( new Vector2() );
		this._tanHalfFov = uniform( new Vector2() );
		this._metersPerUnit = uniform( 1 );
		this._lumaMaxLevel = uniform( 0 );
		this._deltaTime = uniform( 0 );
		this._jitterPhaseCount = uniform( 0 );
		this._frameId = uniform( 0, 'uint' );
		this._isReset = uniform( true, 'bool' );
		this._sharpness = uniform( 1 );

		// passes

		this._lumaMaterial = createMaterial( 'Luma Pyramid' );
		this._exposureMaterial = createMaterial( 'Exposure' );
		this._dilateMaterial = createMaterial( 'Dilate' );
		this._depthClipMaterial = createMaterial( 'Depth Clip' );
		this._accumulateMaterial = createMaterial( 'Accumulate' );
		this._sharpenMaterial = createMaterial( 'RCAS' );

		this._clearKernel = this._createClearKernel();
		this._reconstructKernel = this._createReconstructKernel();
		this._lockKernel = this._createLockKernel();

		/**
		 * The result of the effect is represented as a separate texture node.
		 *
		 * @private
		 * @type {PassTextureNode}
		 */
		this._textureNode = passTexture( this, this._outputRenderTarget.texture );

		/**
		 * Used to save the original/unjittered projection matrix.
		 *
		 * @private
		 * @type {Matrix4}
		 */
		this._originalProjectionMatrix = new Matrix4();

		/**
		 * Whether the jitter is currently applied to the camera.
		 *
		 * @private
		 * @type {boolean}
		 * @default false
		 */
		this._viewOffsetEnabled = false;

		/**
		 * The index of the current jitter offset.
		 *
		 * @private
		 * @type {number}
		 * @default 0
		 */
		this._jitterIndex = 0;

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
	 * Sets the size of the effect.
	 *
	 * @param {number} inputWidth - The width of the input buffers.
	 * @param {number} inputHeight - The height of the input buffers.
	 * @param {number} outputWidth - The output width (drawing buffer width).
	 * @param {number} outputHeight - The output height (drawing buffer height).
	 */
	setSize( inputWidth, inputHeight, outputWidth, outputHeight ) {

		const renderSize = this._renderSize.value;
		const displaySize = this._displaySize.value;

		if ( renderSize.x !== inputWidth || renderSize.y !== inputHeight ) {

			renderSize.set( inputWidth, inputHeight );

			const lumaWidth = Math.ceil( inputWidth / 2 );
			const lumaHeight = Math.ceil( inputHeight / 2 );

			this._lumaRenderTarget.setSize( lumaWidth, lumaHeight );
			this._lumaMaxLevel.value = Math.floor( Math.log2( Math.max( lumaWidth, lumaHeight ) ) );

			this._dilatedRenderTarget.setSize( inputWidth, inputHeight );
			this._previousDilatedRenderTarget.setSize( inputWidth, inputHeight );
			this._preparedRenderTarget.setSize( inputWidth, inputHeight );

			resizeStorage( inputWidth * inputHeight, this._previousDepthAtomic, this._previousDepthNode );

		}

		if ( displaySize.x !== outputWidth || displaySize.y !== outputHeight ) {

			displaySize.set( outputWidth, outputHeight );

			this._accumulateRenderTarget.setSize( outputWidth, outputHeight );
			this._historyRenderTarget.setSize( outputWidth, outputHeight );
			this._outputRenderTarget.setSize( outputWidth, outputHeight );

			resizeStorage( outputWidth * outputHeight, this._newLocksAtomic, this._newLocksNode );

			this.needsReset = true;

		}

	}

	/**
	 * Applies the current jitter to the projection matrix of the scene's camera.
	 *
	 * @param {number} inputWidth - The width of the input buffers the camera renders into.
	 * @param {number} inputHeight - The height of the input buffers the camera renders into.
	 * @param {number} outputWidth - The output width (drawing buffer width).
	 */
	setViewOffset( inputWidth, inputHeight, outputWidth ) {

		// save original/unjittered projection matrix for velocity pass

		this._originalProjectionMatrix.copy( this.camera.projectionMatrix );
		this._viewOffsetEnabled = true;

		velocity.setProjectionMatrix( this._originalProjectionMatrix );

		const index = this._jitterIndex % getJitterPhaseCount( inputWidth, outputWidth ) + 1;
		const jitterX = halton( index, 2 ) - 0.5;
		const jitterY = halton( index, 3 ) - 0.5;

		this._jitter.value.set( jitterX, jitterY );

		this.camera.projectionMatrix.premultiply( _jitterMatrix.makeTranslation(

			2 * jitterX / inputWidth,
			- 2 * jitterY / inputHeight,
			0

		) );

		this.camera.projectionMatrixInverse.copy( this.camera.projectionMatrix ).invert();

	}

	/**
	 * Restores the original projection matrix of the scene's camera.
	 */
	clearViewOffset() {

		if ( this._viewOffsetEnabled === false ) return;

		this._viewOffsetEnabled = false;

		this.camera.projectionMatrix.copy( this._originalProjectionMatrix );
		this.camera.projectionMatrixInverse.copy( this._originalProjectionMatrix ).invert();

		velocity.setProjectionMatrix( null );

		this._jitterIndex ++;

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		const { renderer } = frame;

		const { width, height } = this.beautyNode.value.image;
		const drawingBufferSize = renderer.getDrawingBufferSize( _size );

		this.setSize( width, height, drawingBufferSize.width, drawingBufferSize.height );

		// uniforms

		const projection = this._originalProjectionMatrix.elements;

		this._cameraNearFar.value.set( this.camera.near, this.camera.far );
		this._tanHalfFov.value.set( 1 / projection[ 0 ], 1 / projection[ 5 ] );
		this._metersPerUnit.value = this.metersPerUnit;
		this._deltaTime.value = Math.min( Math.max( frame.deltaTime, 0 ), 1 );

		// zero turns RCAS into a copy, which is still required since the alpha channel of the history is in use

		this._sharpness.value = this.sharpening ? 2 ** ( 2 * this.sharpness - 2 ) : 0;

		this._isReset.value = this.needsReset;
		this._frameId.value ++;

		// the phase count eases to its new value so that existing locks expire as planned

		const jitterPhaseCount = getJitterPhaseCount( width, drawingBufferSize.width );

		if ( this.needsReset ) this._jitterPhaseCount.value = jitterPhaseCount;
		else this._jitterPhaseCount.value += Math.sign( jitterPhaseCount - this._jitterPhaseCount.value );

		this.needsReset = false;

		this._swapTargets();

		//

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderQuad( renderer, this._lumaMaterial, this._lumaRenderTarget );
		renderQuad( renderer, this._exposureMaterial, this._exposureRenderTarget );
		renderQuad( renderer, this._dilateMaterial, this._dilatedRenderTarget );

		_dispatchSize[ 0 ] = Math.ceil( width / 8 );
		_dispatchSize[ 1 ] = Math.ceil( height / 8 );

		renderer.compute( this._clearKernel, _dispatchSize );
		renderer.compute( this._reconstructKernel, _dispatchSize );
		renderer.compute( this._lockKernel, _dispatchSize );

		renderQuad( renderer, this._depthClipMaterial, this._preparedRenderTarget );
		renderQuad( renderer, this._accumulateMaterial, this._accumulateRenderTarget );

		renderQuad( renderer, this._sharpenMaterial, this._outputRenderTarget );

		renderer.setRenderTarget( null );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode}
	 */
	setup( builder ) {

		this.depthNode.build( builder );
		this.velocityNode.build( builder );
		this.beautyNode.build( builder );

		if ( builder.renderPipeline && ! builder.context.renderPipelineState.viewOffsetOwner ) {

			const renderer = builder.renderer;

			builder.context.renderPipelineState.viewOffsetOwner = this;

			OnBeforeRenderPipeline( () => {

				const beautyRenderTarget = ( this.beautyNode.isRTTNode ) ? this.beautyNode.renderTarget : this.beautyNode.passNode.renderTarget;
				const { width, height } = beautyRenderTarget.texture;

				this.setViewOffset( width, height, renderer.getDrawingBufferSize( _size ).width );

			} );

			OnAfterRenderPipeline( () => {

				this.clearViewOffset();

			} );

		}

		const sharedContext = context( builder.getSharedContext() );

		const passes = [
			[ this._lumaMaterial, this._setupLuma() ],
			[ this._exposureMaterial, this._setupExposure() ],
			[ this._dilateMaterial, this._setupDilate() ],
			[ this._depthClipMaterial, this._setupDepthClip() ],
			[ this._accumulateMaterial, this._setupAccumulate() ],
			[ this._sharpenMaterial, this._setupSharpen() ]
		];

		for ( const [ material, fragmentNode ] of passes ) {

			material.contextNode = sharedContext;
			material.fragmentNode = fragmentNode;
			material.needsUpdate = true;

		}

		return this._textureNode;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._lumaRenderTarget.dispose();
		this._dilatedRenderTarget.dispose();
		this._previousDilatedRenderTarget.dispose();
		this._preparedRenderTarget.dispose();
		this._accumulateRenderTarget.dispose();
		this._historyRenderTarget.dispose();
		this._outputRenderTarget.dispose();
		this._exposureRenderTarget.dispose();
		this._previousExposureRenderTarget.dispose();

		this._previousDepthNode.value.dispose();
		this._newLocksNode.value.dispose();

		this._lumaMaterial.dispose();
		this._exposureMaterial.dispose();
		this._dilateMaterial.dispose();
		this._depthClipMaterial.dispose();
		this._accumulateMaterial.dispose();
		this._sharpenMaterial.dispose();

		this._clearKernel.dispose();
		this._reconstructKernel.dispose();
		this._lockKernel.dispose();

	}

	/**
	 * Swaps the targets that are read in the next frame.
	 *
	 * @private
	 */
	_swapTargets() {

		[ this._dilatedRenderTarget, this._previousDilatedRenderTarget ] = [ this._previousDilatedRenderTarget, this._dilatedRenderTarget ];
		[ this._accumulateRenderTarget, this._historyRenderTarget ] = [ this._historyRenderTarget, this._accumulateRenderTarget ];
		[ this._exposureRenderTarget, this._previousExposureRenderTarget ] = [ this._previousExposureRenderTarget, this._exposureRenderTarget ];

		this._dilatedDepthNode.value = this._dilatedRenderTarget.textures[ 0 ];
		this._dilatedMotionNode.value = this._dilatedRenderTarget.textures[ 1 ];
		this._lockLumaNode.value = this._dilatedRenderTarget.textures[ 2 ];
		this._previousDilatedMotionNode.value = this._previousDilatedRenderTarget.textures[ 1 ];
		this._accumulatedNode.value = this._accumulateRenderTarget.textures[ 0 ];
		this._historyNode.value = this._historyRenderTarget.textures[ 0 ];
		this._lockStatusNode.value = this._historyRenderTarget.textures[ 1 ];
		this._lumaHistoryNode.value = this._historyRenderTarget.textures[ 2 ];
		this._exposureNode.value = this._exposureRenderTarget.texture;
		this._previousExposureNode.value = this._previousExposureRenderTarget.texture;

	}

	/**
	 * Returns the exposure of the current frame.
	 *
	 * @private
	 * @return {Node<float>} The exposure.
	 */
	_getExposure() {

		return this._exposureNode.load( ivec2( 0 ) ).r.toConst();

	}

	/**
	 * Loads a texel of an input, clamped to its bounds.
	 *
	 * @private
	 * @param {TextureNode} textureNode - The texture.
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<vec4>} The value.
	 */
	_loadInput( textureNode, texel ) {

		return textureNode.load( texel.clamp( ivec2( 0 ), ivec2( this._renderSize ).sub( 1 ) ) );

	}

	/**
	 * Loads the distance to the camera plane from the scene's depth.
	 *
	 * @private
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<float>} The distance.
	 */
	_loadViewDepth( texel ) {

		return depthToViewZ( this._loadInput( this.depthNode, texel ).r, this._cameraNearFar.x, this._cameraNearFar.y, this.camera ).negate();

	}

	/**
	 * Loads the scene's velocity as an offset to the previous UV.
	 *
	 * @private
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<vec2>} The motion vector.
	 */
	_loadMotion( texel ) {

		return this._loadInput( this.velocityNode, texel ).xy.mul( vec2( - 0.5, 0.5 ) );

	}

	/**
	 * Returns whether a texel is inside of the input.
	 *
	 * @private
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<bool>} Whether the texel is inside.
	 */
	_isOnScreen( texel ) {

		return texel.greaterThanEqual( ivec2( 0 ) ).all().and( texel.lessThan( ivec2( this._renderSize ) ).all() );

	}

	/**
	 * Returns the index of an input texel in a storage buffer.
	 *
	 * @private
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<int>} The index.
	 */
	_getIndex( texel ) {

		return texel.y.mul( int( this._renderSize.x ) ).add( texel.x );

	}

	/**
	 * Computes the base level of the log luminance pyramid (ffx_fsr2_compute_luminance_pyramid.h).
	 *
	 * @private
	 * @return {Node<vec4>} The fragment node.
	 */
	_setupLuma() {

		return Fn( () => {

			const base = uv().mul( this._renderSize.mul( 0.5 ).ceil() ).floor().mul( 2 ).toConst();
			const halfTexel = vec2( 0.5 ).div( this._renderSize );
			const sum = float( 0 ).toVar();

			for ( const [ x, y ] of _bilinearOffsets ) {

				const tapUV = base.add( vec2( x + 0.5, y + 0.5 ) ).add( this._jitter ).div( this._renderSize ).clamp( halfTexel, halfTexel.oneMinus() );

				sum.addAssign( luma( clampHalfFloat( this.beautyNode.sample( tapUV ) ).rgb ).max( EPSILON ).log() );

			}

			return vec4( sum.mul( 0.25 ), 0, 0, 1 );

		} )();

	}

	/**
	 * Adapts the average log luminance over time and derives the exposure from it.
	 *
	 * @private
	 * @return {Node<vec4>} The fragment node.
	 */
	_setupExposure() {

		return Fn( () => {

			const current = this._lumaNode.sample( vec2( 0.5 ) ).level( this._lumaMaxLevel ).r.toConst();
			const previous = this._previousExposureNode.load( ivec2( 0 ) ).g;
			const average = this._isReset.select( current, mix( previous, current, this._deltaTime.negate().exp().oneMinus() ) ).toConst();

			// ComputeAutoExposureFromLavg()

			const exposureISO100 = average.exp().mul( 100 / 12.5 ).log2();
			const maxLuminance = exposureISO100.exp2().mul( 78 / ( 0.65 * 100 ) );

			return vec4( float( 1 ).div( maxLuminance ), average, 0, 1 );

		} )();

	}

	/**
	 * Dilates depth and motion vectors and computes the luminance for the lock pass
	 * (ffx_fsr2_reconstruct_dilated_velocity_and_previous_depth.h).
	 *
	 * @private
	 * @return {OutputStructNode} The fragment node.
	 */
	_setupDilate() {

		const result = Fn( () => {

			const texel = ivec2( uv().mul( this._renderSize ) ).toConst();

			const nearestDepth = float( this._loadViewDepth( texel ) ).toVar();
			const nearestTexel = ivec2( texel ).toVar();

			for ( const [ x, y ] of _neighborhood.slice( 1 ) ) {

				const neighbor = texel.add( ivec2( x, y ) ).toConst();
				const depth = float( this._loadViewDepth( neighbor ) ).toConst();

				If( this._isOnScreen( neighbor ).and( depth.lessThan( nearestDepth ) ), () => {

					nearestDepth.assign( depth );
					nearestTexel.assign( neighbor );

				} );

			}

			const color = tonemap( clampHalfFloat( this.beautyNode.load( texel ) ).rgb.mul( this._getExposure() ) );
			const lockLuma = perceivedLuma( color ).pow( 1 / 6 );

			return dilateStruct( nearestDepth, this._loadMotion( nearestTexel ), lockLuma );

		} )();

		return outputStruct( vec4( result.get( 'depth' ), 0, 0, 1 ), vec4( result.get( 'motion' ), 0, 1 ), vec4( result.get( 'lockLuma' ), 0, 0, 1 ) );

	}

	/**
	 * Creates the compute node that resets the reconstructed depth to the far plane.
	 *
	 * @private
	 * @return {ComputeNode} The compute node.
	 */
	_createClearKernel() {

		return computeKernel( Fn( () => {

			const texel = ivec2( globalId.xy ).toConst();

			If( this._isOnScreen( texel ), () => {

				atomicStore( this._previousDepthAtomic.element( this._getIndex( texel ) ), floatBitsToUint( this._cameraNearFar.y ) );

			} );

		} )(), [ 8, 8 ] ).setName( 'FSR2 / Clear' );

	}

	/**
	 * Creates the compute node that scatters the dilated depth to its previous position, keeping the nearest surface.
	 *
	 * @private
	 * @return {ComputeNode} The compute node.
	 */
	_createReconstructKernel() {

		return computeKernel( Fn( () => {

			const texel = ivec2( globalId.xy ).toConst();

			If( this._isOnScreen( texel ), () => {

				const depth = floatBitsToUint( this._dilatedDepthNode.load( texel ).r ).toConst();
				const motion = this._dilatedMotionNode.load( texel ).xy.toVar();
				motion.mulAssign( length( motion.mul( this._displaySize ) ).greaterThan( 0.1 ).select( 1, 0 ) );

				const bilinear = getBilinearData( vec2( texel ).add( 0.5 ).div( this._renderSize ).add( motion ), this._renderSize );

				for ( const { texel, weight } of bilinear ) {

					If( weight.greaterThan( 0.01 ).and( this._isOnScreen( texel ) ), () => {

						atomicMin( this._previousDepthAtomic.element( this._getIndex( texel ) ), depth );

					} );

				}

			} );

		} )(), [ 8, 8 ] ).setName( 'FSR2 / Reconstruct Previous Depth' );

	}

	/**
	 * Creates the compute node that detects thin features and locks their output pixels (ffx_fsr2_lock.h).
	 *
	 * @private
	 * @return {ComputeNode} The compute node.
	 */
	_createLockKernel() {

		return computeKernel( Fn( () => {

			const texel = ivec2( globalId.xy ).toConst();

			If( this._isOnScreen( texel ), () => {

				const nucleus = this._lockLumaNode.load( texel ).r.toConst();
				const dissimilarMin = float( FP16_MAX ).toVar();
				const dissimilarMax = float( 0 ).toVar();
				const similar = {};

				for ( const [ x, y ] of _neighborhood.slice( 1 ) ) {

					const sampleLuma = this._loadInput( this._lockLumaNode, texel.add( ivec2( x, y ) ) ).r.toConst();
					const isSimilar = max( sampleLuma, nucleus ).lessThan( min( sampleLuma, nucleus ).mul( 1.05 ) ).toConst();

					dissimilarMin.assign( isSimilar.select( dissimilarMin, min( dissimilarMin, sampleLuma ) ) );
					dissimilarMax.assign( isSimilar.select( dissimilarMax, max( dissimilarMax, sampleLuma ) ) );

					similar[ [ x, y ] ] = isSimilar;

				}

				const isRidge = nucleus.greaterThan( dissimilarMax ).or( nucleus.lessThan( dissimilarMin ) );

				// a 2×2 quadrant of similar luminance is wider than a thin feature

				const isFlat = ( x, y ) => similar[ [ x, 0 ] ].and( similar[ [ 0, y ] ] ).and( similar[ [ x, y ] ] );
				const isWide = isFlat( - 1, - 1 ).or( isFlat( 1, - 1 ) ).or( isFlat( - 1, 1 ) ).or( isFlat( 1, 1 ) );

				If( isRidge.and( isWide.not() ), () => {

					const outputTexel = ivec2( vec2( texel ).add( 0.5 ).sub( this._jitter ).div( this._renderSize ).mul( this._displaySize ).floor() ).toConst();

					If( outputTexel.greaterThanEqual( ivec2( 0 ) ).all().and( outputTexel.lessThan( ivec2( this._displaySize ) ).all() ), () => {

						// storing the frame id saves clearing the locks

						atomicStore( this._newLocksAtomic.element( outputTexel.y.mul( int( this._displaySize.x ) ).add( outputTexel.x ) ), this._frameId );

					} );

				} );

			} );

		} )(), [ 8, 8 ] ).setName( 'FSR2 / Lock' );

	}

	/**
	 * Computes the disocclusion, the motion divergence and the prepared color (ffx_fsr2_depth_clip.h).
	 *
	 * @private
	 * @return {OutputStructNode} The fragment node.
	 */
	_setupDepthClip() {

		const loadPreviousDepth = ( texel ) => uintBitsToFloat( this._previousDepthNode.element( this._getIndex( texel.clamp( ivec2( 0 ), ivec2( this._renderSize ).sub( 1 ) ) ) ) );

		const computeDepthClip = ( uvNode, depth ) => {

			const depthSum = float( 0 ).toVar();
			const weightSum = float( 0 ).toVar();

			// ratio of the distances to the corner and the center of the view

			const fovFactor = this.camera.isOrthographicCamera ? float( 1 ) : length( vec3( this._tanHalfFov, 1 ) );
			const separation = fovFactor.mul( length( this._renderSize ) ).mul( 1.37e-5 ).toConst();
			const power = mix( 1, 3, length( this._renderSize ).div( Math.hypot( 1920, 1080 ) ).saturate() ).toConst();

			for ( const { texel, weight } of getBilinearData( uvNode, this._renderSize ) ) {

				const previousDepth = loadPreviousDepth( texel ).toConst();
				const depthDifference = depth.sub( previousDepth ).toConst();

				If( this._isOnScreen( texel ).and( weight.greaterThan( 0.01 ) ).and( depthDifference.greaterThan( 0 ) ), () => {

					const requiredSeparation = separation.mul( max( depth, previousDepth ) );

					depthSum.addAssign( requiredSeparation.div( depthDifference ).saturate().pow( power ).mul( weight ) );
					weightSum.addAssign( weight );

				} );

			}

			return weightSum.greaterThan( 0 ).select( depthSum.div( weightSum.max( 1e-6 ) ).oneMinus().saturate(), 0 );

		};

		const computeMotionDivergence = ( texel ) => {

			const nucleus = this._loadMotion( texel ).toConst();
			const maxVelocity = length( nucleus ).toVar();
			const minConvergence = float( 1 ).toVar();

			If( length( nucleus.mul( this._renderSize ) ).greaterThan( 1e-2 ), () => {

				for ( const [ x, y ] of _neighborhood ) {

					const motion = this._loadMotion( texel.add( ivec2( x, y ) ) ).toConst();

					maxVelocity.assign( max( maxVelocity, length( motion ) ) );
					minConvergence.assign( min( minConvergence, dot( motion.div( maxVelocity ), nucleus.div( maxVelocity ) ) ) );

				}

			} );

			return minConvergence.oneMinus().saturate().mul( maxVelocity.div( 0.01 ).saturate() );

		};

		const computeDepthDivergence = ( texel ) => {

			const maxDistance = this._cameraNearFar.y.mul( this._metersPerUnit );
			const depthMin = float( maxDistance ).toVar();
			const depthMax = float( 0 ).toVar();

			for ( const [ x, y ] of _neighborhood ) {

				const neighbor = texel.add( ivec2( x, y ) ).toConst();
				const depth = this._isOnScreen( neighbor ).select( this._loadInput( this._dilatedDepthNode, neighbor ).r, 0 ).mul( this._metersPerUnit ).toConst();

				depthMin.assign( min( depthMin, depth ) );
				depthMax.assign( max( depthMax, depth ) );

			}

			// the neighborhood must not contain the background

			return depthMax.lessThan( maxDistance.mul( 1 - 1e-5 ) ).select( depthMin.div( depthMax ).oneMinus(), 0 );

		};

		const computeTemporalMotionDivergence = ( uvNode, motion ) => {

			const halfTexel = vec2( 0.5 ).div( this._renderSize );
			const previousMotion = this._previousDilatedMotionNode.sample( uvNode.add( motion ).clamp( halfTexel, halfTexel.oneMinus() ) ).xy;
			const distance = length( motion.mul( this._displaySize ) ).toConst();
			const change = length( previousMotion ).div( length( motion ) ).saturate().oneMinus();

			return distance.greaterThan( 1 ).select( change.mul( distance.div( 20 ).pow( 3 ).saturate() ), 0 );

		};

		const dilateMasks = ( texel, motionDivergence ) => {

			const factors = vec2( 0, motionDivergence ).toVar();

			if ( this.reactiveNode === null && this.transparencyNode === null ) return factors;

			const referenceColor = this._loadInput( this.beautyNode, texel ).rgb.toConst();

			for ( const [ x, y ] of _neighborhood ) {

				const neighbor = texel.add( ivec2( x, y ) ).toConst();
				const color = this._loadInput( this.beautyNode, neighbor ).rgb.toConst();

				const masks = vec2(
					this.reactiveNode !== null ? this._loadInput( this.reactiveNode, neighbor ).r : 0,
					this.transparencyNode !== null ? this._loadInput( this.transparencyNode, neighbor ).r : 0
				);

				// increase the power for dissimilar samples

				const similarity = dot( referenceColor, color ).div( max( dot( referenceColor, referenceColor ), dot( color, color ), 1e-6 ) );

				factors.assign( max( factors, masks.pow( vec2( similarity.oneMinus().mul( 6 ).add( 1 ) ) ) ) );

			}

			return factors;

		};

		const result = Fn( () => {

			const texel = ivec2( uv().mul( this._renderSize ) ).toConst();
			const uvNode = vec2( texel ).add( 0.5 ).div( this._renderSize ).toConst();

			const motion = this._dilatedMotionNode.load( texel ).xy.toConst();
			const clipMotion = motion.mul( length( motion.mul( this._displaySize ) ).greaterThan( 0.01 ).select( 1, 0 ) );

			// EvaluateSurface(): steep surfaces are not disoccluded

			const d0 = loadPreviousDepth( texel.add( ivec2( 0, - 1 ) ) ).toConst();
			const d1 = loadPreviousDepth( texel ).toConst();
			const d2 = loadPreviousDepth( texel.add( ivec2( 0, 1 ) ) ).toConst();
			const isSteep = d0.sub( d1 ).greaterThan( d1.mul( 0.01 ) ).and( d1.sub( d2 ).greaterThan( d2.mul( 0.01 ) ) );

			const depthClip = computeDepthClip( uvNode.add( clipMotion ), this._dilatedDepthNode.load( texel ).r.toConst() ).mul( isSteep.select( 0, 1 ) ).toConst();
			const color = rgbToYCoCg( clampHalfFloat( this.beautyNode.load( texel ) ).rgb.mul( this._getExposure() ).min( FP16_MAX ) ).toConst();

			const motionDivergence = computeMotionDivergence( texel );
			const temporalDivergence = computeTemporalMotionDivergence( uvNode, motion ).sub( computeDepthDivergence( texel ) ).saturate();

			return depthClipStruct( vec4( color, depthClip ), dilateMasks( texel, max( temporalDivergence, motionDivergence ) ) );

		} )();

		return outputStruct( result.get( 'color' ), vec4( result.get( 'masks' ), 0, 1 ) );

	}

	/**
	 * Updates the locks, reprojects and clips the history and accumulates the current frame (ffx_fsr2_accumulate.h).
	 *
	 * @private
	 * @return {OutputStructNode} The fragment node.
	 */
	_setupAccumulate() {

		const result = Fn( () => {

			const texel = ivec2( uv().mul( this._displaySize ) ).toConst();
			const uvNode = vec2( texel ).add( 0.5 ).div( this._displaySize ).toConst();
			const exposure = this._getExposure();

			// InitParams()

			const halfTexel = vec2( 0.5 ).div( this._renderSize );
			const jitteredUV = uvNode.add( this._jitter.div( this._renderSize ) ).clamp( halfTexel, halfTexel.oneMinus() ).toConst();

			const motion = this._dilatedMotionNode.load( ivec2( uvNode.mul( this._renderSize ) ) ).xy.toConst();
			const velocity = length( motion.mul( this._displaySize ) ).toConst();
			const historyUV = uvNode.add( motion ).toConst();
			const isExistingSample = isUVInside( historyUV ).toConst();
			const isNewSample = isExistingSample.not().or( this._isReset ).toConst();

			const depthClip = this._preparedNode.sample( jitteredUV ).a.saturate().toConst();
			const masks = this._reactiveMasksNode.sample( jitteredUV ).xy.toConst();
			const dilatedReactive = masks.x;
			const accumulationMask = masks.y;

			// reproject the history and the lock status

			const history = isNewSample.select( vec4( 0 ), sampleHistory( this._historyNode, historyUV, this._displaySize ) ).toConst();
			const historyColor = rgbToYCoCg( history.rgb.mul( exposure ).clamp( 0, FP16_MAX ) ).toVar();
			const temporalReactive = history.a.abs().saturate();
			const isInMotionLastFrame = history.a.lessThan( 0 );

			const lockStatus = isNewSample.select( vec2( 0 ), this._lockStatusNode.sample( historyUV ).xy ).toConst();
			const isNewLock = isNewSample.not().and( this._newLocksNode.element( texel.y.mul( int( this._displaySize.x ) ).add( texel.x ) ).equal( this._frameId ) ).toConst();

			const reactive = max( dilatedReactive, temporalReactive ).toVar();

			// UpdateLockStatus()

			const shadingLuma = this._lumaNode.sample( uvNode ).level( SHADING_CHANGE_MIP_LEVEL ).r.exp().mul( exposure ).pow( 1 / 6 ).toConst();
			const lifetime = lockStatus.x.toVar();
			const lockLuma = lockStatus.y.equal( 0 ).select( shadingLuma, lockStatus.y ).toVar();
			const lumaDifference = minDividedByMax( lockLuma, shadingLuma ).oneMinus().toConst();

			If( isNewLock, () => {

				lockLuma.assign( shadingLuma );
				lifetime.assign( lifetime.notEqual( 0 ).select( 2, 1 ) );

			} ).ElseIf( lifetime.lessThanEqual( 1 ), () => {

				lockLuma.assign( mix( lockLuma, shadingLuma, 0.5 ) );

			} ).ElseIf( lumaDifference.greaterThan( 0.1 ), () => {

				lifetime.assign( 0 );

			} );

			reactive.assign( max( reactive, lumaDifference.sub( 0.1 ).mul( 10 ).saturate() ) );

			lifetime.mulAssign( reactive.oneMinus() );
			lifetime.mulAssign( accumulationMask.oneMinus().saturate() );
			lifetime.mulAssign( depthClip.lessThan( 0.1 ).select( 1, 0 ) );

			const lockContribution = lifetime.sub( 1 ).saturate().mul( 4 ).saturate().mul( minDividedByMax( lockLuma, shadingLuma ).saturate() ).saturate().toConst();

			// ComputeUpsampledColorAndWeight()

			const outputPosition = uvNode.mul( this._renderSize ).toConst();
			const inputTexel = ivec2( outputPosition.floor() ).toConst();
			const baseOffset = vec2( inputTexel ).add( 0.5 ).sub( this._jitter ).sub( outputPosition ).toConst();

			const kernelReactive = max( reactive, isNewSample.select( 1, 0 ) ).toConst();
			const kernelBiasMax = this._displaySize.x.div( this._renderSize.x ).min( 1.99 ).mul( kernelReactive.oneMinus() ).toConst();
			const kernelBiasMin = kernelBiasMax.add( 1 ).mul( 0.3 ).max( 1 );
			const kernelBias = mix( kernelBiasMax, kernelBiasMin, max( depthClip.mul( 0.25 ), kernelReactive ) ).toConst();
			const rectificationBias = mix( - 2, - 3, velocity.div( 50 ).saturate() ).toConst();

			const color = vec3( 0 ).toVar();
			const weight = float( 0 ).toVar();
			const boxCenter = vec3( 0 ).toVar();
			const boxVec = vec3( 0 ).toVar();
			const boxWeight = float( 0 ).toVar();
			let aabbMin = null, aabbMax = null;

			for ( const [ x, y ] of _neighborhood ) {

				const tap = inputTexel.add( ivec2( x, y ) ).toConst();
				const tapColor = this._loadInput( this._preparedNode, tap ).xyz.toConst();
				const offset = baseOffset.add( vec2( x, y ) ).toConst();

				const tapWeight = this._isOnScreen( tap ).select( lanczos2ApproxSq( dot( offset.mul( kernelBias ), offset.mul( kernelBias ) ) ), 0 ).toConst();

				color.addAssign( tapColor.mul( tapWeight ) );
				weight.addAssign( tapWeight );

				const tapBoxWeight = dot( offset, offset ).mul( rectificationBias ).exp().toConst();

				boxCenter.addAssign( tapColor.mul( tapBoxWeight ) );
				boxVec.addAssign( tapColor.mul( tapColor ).mul( tapBoxWeight ) );
				boxWeight.addAssign( tapBoxWeight );

				aabbMin = aabbMin === null ? tapColor : min( aabbMin, tapColor );
				aabbMax = aabbMax === null ? tapColor : max( aabbMax, tapColor );

			}

			aabbMin = aabbMin.toConst();
			aabbMax = aabbMax.toConst();

			boxWeight.assign( boxWeight.greaterThan( EPSILON ).select( boxWeight, 1 ) );
			boxCenter.divAssign( boxWeight );
			boxVec.assign( boxVec.div( boxWeight ).sub( boxCenter.mul( boxCenter ) ).abs().sqrt() );

			If( weight.greaterThan( EPSILON ), () => {

				color.assign( color.div( weight ).clamp( aabbMin, aabbMax ) );
				weight.mulAssign( UPSAMPLE_WEIGHT_SCALE );

			} ).Else( () => {

				weight.assign( 0 );

			} );

			// ComputeLumaInstabilityFactor()

			const currentLuma = boxCenter.x.div( boxCenter.x.max( 0 ).add( 1 ) ).mul( 255 ).round().div( 255 ).toConst();
			const isLumaHistoryValid = max( depthClip, accumulationMask, lumaDifference ).lessThan( 0.1 ).and( isNewSample.not() );
			const lumaHistory = isLumaHistoryValid.select( this._lumaHistoryNode.sample( historyUV ), vec4( 0 ) ).toConst();

			const difference0 = currentLuma.sub( lumaHistory.x ).toConst();
			const minDifference = difference0.abs().toVar();
			const lumaInstability = float( 0 ).toVar();

			If( minDifference.greaterThanEqual( 1 / 255 ), () => {

				for ( const channel of [ 'y', 'z', 'w' ] ) {

					const difference = currentLuma.sub( lumaHistory[ channel ] ).toConst();

					minDifference.assign( sign( difference0 ).equal( sign( difference ) ).select( min( minDifference, difference.abs() ), minDifference ) );

				}

				const boxSizeFactor = boxVec.x.div( 0.1 ).saturate().pow( 6 );
				const isUnstable = minDifference.notEqual( difference0.abs() ).and( boxSizeFactor.greaterThan( 1 / 255 ) );

				lumaInstability.assign( isUnstable.select( max( accumulationMask, reactive.pow( 1 / 6 ) ).oneMinus(), 0 ) );

			} );

			// the oldest value must exist

			lumaInstability.mulAssign( lumaHistory.z.notEqual( 0 ).select( 1, 0 ) );

			// ComputeBaseAccumulationWeight()

			const accumulation = isExistingSample.select( 1, 0 ).mul( reactive.oneMinus() ).mul( depthClip.oneMinus() ).toVar();
			accumulation.assign( min( accumulation, mix( accumulation, weight.mul( 10 ), max( isInMotionLastFrame.select( 1, 0 ), velocity.mul( 10 ).saturate() ) ) ) );
			accumulation.assign( min( accumulation, mix( accumulation, weight, velocity.div( 20 ).saturate() ) ) );

			If( isNewSample, () => {

				historyColor.assign( yCoCgToRGB( color ) );

			} ).Else( () => {

				// RectifyHistory()

				const scaleFactorInfluence = this._displaySize.x.mul( this._displaySize.y ).div( this._renderSize.x.mul( this._renderSize.y ) ).pow( 3 ).min( 20 );
				const boxScale = mix( scaleFactorInfluence, 1, max( depthClip, accumulationMask, velocity.div( 20 ).saturate() ) ).toConst();

				const boxMin = max( aabbMin, boxCenter.sub( boxVec.mul( boxScale ) ) ).toConst();
				const boxMax = min( aabbMax, boxCenter.add( boxVec.mul( boxScale ) ) ).toConst();

				If( historyColor.lessThan( boxMin ).any().or( historyColor.greaterThan( boxMax ).any() ), () => {

					const contribution = max( lumaInstability, lockContribution ).mul( dilatedReactive.sqrt().oneMinus() ).saturate().toConst();

					historyColor.assign( mix( historyColor.clamp( boxMin, boxMax ), historyColor, contribution ) );
					accumulation.assign( mix( min( accumulation, 0.1 ), accumulation, contribution ) );

				} );

				// Accumulate(): blend tone mapped colors

				const alpha = weight.div( accumulation.add( weight ).max( EPSILON ) );
				const current = rgbToYCoCg( tonemap( yCoCgToRGB( color ) ) );
				const previous = rgbToYCoCg( tonemap( yCoCgToRGB( historyColor ) ) );

				historyColor.assign( inverseTonemap( yCoCgToRGB( mix( previous, current, alpha ) ) ) );

			} );

			const resolved = clampHalfFloat( vec4( historyColor.div( exposure ), 1 ) ).rgb;

			// FinalizeLockStatus(): expect similar motion in the next frame

			const lifetimeDecrease = weight.div( this._jitterPhaseCount.mul( AVERAGE_WEIGHT_PER_FRAME ) );

			lifetime.assign( isUVInside( uvNode.sub( motion ) ).select( lifetime.sub( lifetimeDecrease ).max( 0 ), 0 ) );

			// ComputeTemporalReactiveFactor(): the sign stores whether the pixel is in motion

			const newReactive = reactive.min( 0.99 ).toVar();
			newReactive.assign( max( newReactive, mix( newReactive, 0.4, velocity.saturate() ) ) );
			newReactive.assign( max( newReactive.mul( newReactive ), depthClip.mul( 0.1 ), dilatedReactive ) );
			newReactive.assign( isNewSample.select( 1, newReactive ) );
			newReactive.assign( velocity.mul( 10 ).greaterThanEqual( 1 ).select( newReactive.max( EPSILON ).negate(), newReactive ) );

			return accumulateStruct( vec4( resolved, newReactive ), vec2( lifetime, lockLuma ), vec4( currentLuma, lumaHistory.xyz ) );

		} )();

		return outputStruct( result.get( 'color' ), vec4( result.get( 'lockStatus' ), 0, 1 ), result.get( 'lumaHistory' ) );

	}

	/**
	 * Sharpens the result with robust contrast adaptive sharpening (ffx_fsr2_rcas.h, ffx_fsr1.h).
	 *
	 * @private
	 * @return {Node<vec4>} The fragment node.
	 */
	_setupSharpen() {

		return Fn( () => {

			const texel = ivec2( uv().mul( this._displaySize ) ).toConst();
			const exposure = this._getExposure();

			const load = ( x, y ) => this._accumulatedNode.load( texel.add( ivec2( x, y ) ).clamp( ivec2( 0 ), ivec2( this._displaySize ).sub( 1 ) ) ).rgb.mul( exposure ).clamp( 0, FP16_MAX ).toConst();

			const b = load( 0, - 1 );
			const d = load( - 1, 0 );
			const e = load( 0, 0 );
			const f = load( 1, 0 );
			const h = load( 0, 1 );

			// noise detection

			const [ bL, dL, eL, fL, hL ] = [ b, d, e, f, h ].map( ( color ) => dot( color, vec3( 0.5, 1, 0.5 ) ).toConst() );

			const range = max( bL, dL, eL, fL, hL ).sub( min( bL, dL, eL, fL, hL ) );
			const noise = bL.add( dL ).add( fL ).add( hL ).mul( 0.25 ).sub( eL ).abs().div( range.max( 1e-6 ) ).saturate().mul( - 0.5 ).add( 1 );

			// limit the negative lobe to what keeps the result in range

			const minRing = min( b, d, f, h ).toConst();
			const maxRing = max( b, d, f, h ).toConst();

			const hitMin = minRing.div( maxRing.mul( 4 ).max( 1e-6 ) );
			const hitMaxDenominator = minRing.mul( 4 ).sub( 4 ).toConst();
			const hitMax = maxRing.oneMinus().div( hitMaxDenominator.abs().lessThan( 1e-6 ).select( vec3( - 1e-6 ), hitMaxDenominator ) );

			const lobes = max( hitMin.negate(), hitMax ).toConst();
			const lobe = max( - ( 0.25 - 1 / 16 ), max( lobes.r, lobes.g, lobes.b ).min( 0 ) ).mul( this._sharpness ).mul( noise ).toConst();

			const color = b.add( d ).add( f ).add( h ).mul( lobe ).add( e ).div( lobe.mul( 4 ).add( 1 ) );

			return vec4( color.div( exposure ), 1 );

		} )();

	}

}

export default FSR2Node;

// helpers

const dilateStruct = /*@__PURE__*/ struct( { depth: 'float', motion: 'vec2', lockLuma: 'float' } );
const depthClipStruct = /*@__PURE__*/ struct( { color: 'vec4', masks: 'vec2' } );
const accumulateStruct = /*@__PURE__*/ struct( { color: 'vec4', lockStatus: 'vec2', lumaHistory: 'vec4' } );

const luma = ( color ) => dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
const tonemap = ( color ) => color.div( max( 0, color.r, color.g, color.b ).add( 1 ) );
const inverseTonemap = ( color ) => color.div( max( color.r, color.g, color.b ).oneMinus().max( 1 / FP16_MAX ) );
const minDividedByMax = ( a, b ) => min( a, b ).div( max( a, b, 1e-6 ) );
const isUVInside = ( uvNode ) => uvNode.greaterThanEqual( 0 ).all().and( uvNode.lessThanEqual( 1 ).all() );

const rgbToYCoCg = /*@__PURE__*/ Fn( ( [ color ] ) => vec3(
	dot( color, vec3( 0.25, 0.5, 0.25 ) ),
	dot( color, vec3( 0.5, 0, - 0.5 ) ),
	dot( color, vec3( - 0.25, 0.5, - 0.25 ) )
), { color: 'vec3', return: 'vec3' } );

const yCoCgToRGB = /*@__PURE__*/ Fn( ( [ color ] ) => vec3(
	color.x.add( color.y ).sub( color.z ),
	color.x.add( color.z ),
	color.x.sub( color.y ).sub( color.z )
), { color: 'vec3', return: 'vec3' } );

const perceivedLuma = /*@__PURE__*/ Fn( ( [ color ] ) => {

	const value = luma( color ).toConst();

	return value.lessThanEqual( 216 / 24389 ).select( value.mul( 24389 / 27 ), value.pow( 1 / 3 ).mul( 116 ).sub( 16 ) ).mul( 0.01 );

}, { color: 'vec3', return: 'float' } );

const lanczos2ApproxSq = /*@__PURE__*/ Fn( ( [ value ] ) => {

	const x2 = value.min( 4 ).toConst();
	const a = x2.mul( 2 / 5 ).sub( 1 ).toConst();
	const b = x2.mul( 1 / 4 ).sub( 1 ).toConst();

	return a.mul( a ).mul( 25 / 16 ).sub( 25 / 16 - 1 ).mul( b.mul( b ) );

}, { value: 'float', return: 'float' } );

const lanczos2 = /*@__PURE__*/ Fn( ( [ value ] ) => {

	const x = value.abs().min( 2 ).mul( PI ).toConst();

	return x.lessThan( EPSILON ).select( 1, x.sin().mul( x.mul( 0.5 ).sin() ).div( x.mul( x ).mul( 0.5 ).max( 1e-12 ) ) );

}, { value: 'float', return: 'float' } );

// 4×4 Lanczos2 filter, limited to the range of the closest 2×2 texels

function sampleHistory( textureNode, uvNode, size ) {

	const position = uvNode.mul( size ).sub( 0.5 ).clamp( vec2( 0 ), size ).toConst();
	const base = ivec2( position.floor() ).toConst();
	const f = position.fract().toConst();

	const offsets = [ - 1, 0, 1, 2 ];
	const weightsX = offsets.map( ( offset ) => lanczos2( float( offset ).sub( f.x ) ).toConst() );
	const weightsY = offsets.map( ( offset ) => lanczos2( float( offset ).sub( f.y ) ).toConst() );

	const normalization = weightsX.reduce( ( a, b ) => a.add( b ) ).mul( weightsY.reduce( ( a, b ) => a.add( b ) ) );
	const sum = vec4( 0 ).toVar();
	const closest = [];

	for ( let y = 0; y < 4; y ++ ) {

		for ( let x = 0; x < 4; x ++ ) {

			const tap = textureNode.load( base.add( ivec2( offsets[ x ], offsets[ y ] ) ).clamp( ivec2( 0 ), ivec2( size ).sub( 1 ) ) ).toConst();

			if ( ( x === 1 || x === 2 ) && ( y === 1 || y === 2 ) ) closest.push( tap );

			sum.addAssign( tap.mul( weightsX[ x ] ).mul( weightsY[ y ] ) );

		}

	}

	return sum.div( normalization ).clamp( min( ...closest ), max( ...closest ) );

}

function getBilinearData( uvNode, size ) {

	const position = uvNode.mul( size ).sub( 0.5 ).toConst();
	const base = ivec2( position.floor() ).toConst();
	const f = position.fract().toConst();

	return _bilinearOffsets.map( ( [ x, y ] ) => ( {
		texel: base.add( ivec2( x, y ) ).toConst(),
		weight: ( x === 0 ? f.x.oneMinus() : f.x ).mul( y === 0 ? f.y.oneMinus() : f.y ).toConst()
	} ) );

}

function getJitterPhaseCount( inputWidth, outputWidth ) {

	return Math.max( 1, Math.floor( 8 * ( outputWidth / inputWidth ) ** 2 ) );

}

function createRenderTarget( name, attachments, options = {} ) {

	const renderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: attachments.length, ...options } );

	attachments.forEach( ( [ format, type ], index ) => {

		const attachment = renderTarget.textures[ index ];

		attachment.name = `FSR2 / ${ name } ${ index }`;
		attachment.type = type;

		if ( format !== undefined ) attachment.format = format;
		if ( type === FloatType ) attachment.minFilter = attachment.magFilter = NearestFilter;

	} );

	return renderTarget;

}

function createMaterial( name ) {

	const material = new NodeMaterial();
	material.name = `FSR2 / ${ name }`;

	return material;

}

function resizeStorage( count, ...nodes ) {

	nodes[ 0 ].value.dispose();

	const attribute = new StorageBufferAttribute( count, 1, Uint32Array );

	for ( const node of nodes ) node.value = attribute;

}

function renderQuad( renderer, material, renderTarget ) {

	renderer.setRenderTarget( renderTarget );

	_quadMesh.material = material;
	_quadMesh.name = material.name;
	_quadMesh.render( renderer );

}

/**
 * TSL function for creating an FSR 2 node for temporal upscaling.
 *
 * @tsl
 * @function
 * @param {TextureNode} beautyNode - The texture node that represents the input of the effect.
 * @param {TextureNode} depthNode - A node that represents the scene's depth.
 * @param {TextureNode} velocityNode - A node that represents the scene's velocity.
 * @param {Camera} camera - The camera the scene is rendered with.
 * @return {FSR2Node}
 */
export const fsr2 = ( beautyNode, depthNode, velocityNode, camera ) => new FSR2Node( convertToTexture( beautyNode ), depthNode, velocityNode, camera );
