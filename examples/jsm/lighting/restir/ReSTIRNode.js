import { HalfFloatType, Matrix4, NearestFilter, Node, NodeUpdateType, RGBAIntegerFormat, StorageTexture, UnsignedIntType, Vector2, Vector3 } from 'three/webgpu';
import { Break, D_GGX, DFGLUT, F_Schlick, Fn, If, Loop, V_GGX_SmithCorrelated, abs, bool, cos, distance, dot, float, floatBitsToUint, floor, fract, getViewPosition, globalId, int, isBackgroundDepth, ivec2, length, luminance, max, mix, normalize, packHalf2x16, packNormalToOctahedral, packSnorm2x16, packUnorm2x16, packUnorm4x8, passTexture, projectionDepth, select, sin, sqrt, texture, textureStore, uint, uintBitsToFloat, uniform, unpackHalf2x16, unpackOctahedralToNormal, unpackSnorm2x16, unpackUnorm4x8, uvec2, uvec4, vec2, vec3, vec4 } from 'three/tsl';

import { ENV_RAY_LENGTH, getSpecularDominantFactor, ggxReflectionSample } from '../../tsl/utils/SpecularHelpers.js';
import { cosineDirection, random4 } from './ReSTIRScene.js';

const LIGHT_CANDIDATES = 8;
const NEIGHBORS = 2;
const MAX_JACOBIAN = 3;
const SKY_DISTANCE = 1e4;
const TRAIN_RATE = 1 / 8; // the share of tiles whose hits update the radiance cache

// smoother surfaces see the emissive triangles in their reflection, rougher ones sample them

const REFLECTED_LIGHT_ROUGHNESS = 0.3;

const MIN_ROUGHNESS = 0.0525; // like the materials

// offsets of the random numbers

const DIMENSION_LIGHT = 0;
const DIMENSION_TEMPORAL = 16;
const DIMENSION_INDIRECT = 17;
const DIMENSION_TILE = 18;
const DIMENSION_HIT = 20;
const DIMENSION_SPATIAL = 40;
const DIMENSION_REFLECTION = 50;
const DIMENSION_REFLECTION_HIT = 60;

/**
 * The change of the solid angle of a sample point when it is reused from another surface, or 0 when it is not reusable.
 *
 * @tsl
 */
const reconnectionJacobian = /*@__PURE__*/ Fn( ( [ position, newPosition, point, normal ] ) => {

	const a = position.sub( point ).toVar();
	const b = newPosition.sub( point ).toVar();
	const a2 = dot( a, a ).max( 1e-8 ).toVar();
	const b2 = dot( b, b ).max( 1e-8 ).toVar();
	const cosA = dot( normal, a ).div( sqrt( a2 ) ).toVar();
	const cosB = dot( normal, b ).div( sqrt( b2 ) ).toVar();
	const jacobian = cosB.mul( a2 ).div( cosA.mul( b2 ).max( 1e-12 ) ).toVar();

	return select( cosA.greaterThan( 1e-4 ).and( cosB.greaterThan( 1e-4 ) ).and( jacobian.lessThan( MAX_JACOBIAN ) ).and( jacobian.greaterThan( 1 / MAX_JACOBIAN ) ), jacobian, float( 0 ) );

}, { position: 'vec3', newPosition: 'vec3', point: 'vec3', normal: 'vec3', return: 'float' } );

/**
 * The resampling target of indirect light, the luminance of its irradiance.
 *
 * @tsl
 */
const indirectTarget = /*@__PURE__*/ Fn( ( [ position, normal, point, pointNormal, radiance ] ) => {

	const direction = normalize( point.sub( position ) ).toVar();

	return select( dot( pointNormal, direction ).lessThan( 0 ), luminance( radiance ).mul( dot( normal, direction ).max( 0 ) ), float( 0 ) );

}, { position: 'vec3', normal: 'vec3', point: 'vec3', pointNormal: 'vec3', radiance: 'vec3', return: 'float' } );

const packNormal = ( normal ) => packSnorm2x16( packNormalToOctahedral( normal ) );
const unpackNormal = ( value ) => unpackOctahedralToNormal( unpackSnorm2x16( value ) );
const packPosition = ( position, w ) => uvec4( floatBitsToUint( position.x ), floatBitsToUint( position.y ), floatBitsToUint( position.z ), w );
const unpackPosition = ( value ) => vec3( uintBitsToFloat( value.x ), uintBitsToFloat( value.y ), uintBitsToFloat( value.z ) );

/**
 * @typedef {Object} ReSTIRGBuffer
 * @property {TextureNode} depth - The depth.
 * @property {TextureNode} normal - The view space normal, packed with `packNormalToOctahedral()`.
 * @property {TextureNode} color - The base color.
 * @property {TextureNode} metalRoughness - The metalness and roughness.
 * @property {TextureNode} velocity - The velocity and its view z, `vec3( velocity, velocityViewZ )`.
 */

/**
 * Lights a scene with ray tracing in real time. The camera rays are rasterized, and per pixel and frame the node
 * resamples the lights (ReSTIR DI), the diffuse indirect light (ReSTIR GI) and traces a reflection. The later bounces
 * come from the world space radiance cache of the {@link ReSTIRScene}.
 *
 * `getDiffuseNode()` returns irradiance for `builtinIndirectDiffuseContext()` and `getSpecularNode()` radiance for
 * `builtinIndirectSpecularContext()`, so the materials apply their own BRDF. Both contain direct light: keep the
 * lights out of the beauty pass, e.g. with layers. Both are noisy and need a denoiser.
 *
 * References:
 * - {@link https://research.nvidia.com/labs/rtr/publication/bitterli2020spatiotemporal/}
 * - {@link https://research.nvidia.com/publication/2021-06_restir-gi-path-resampling-real-time-path-tracing}
 * - {@link https://github.com/meshy-dev/ThreeRT}
 *
 * This node can only be used with a WebGPU backend.
 *
 * @augments Node
 * @three_import import { restir } from 'three/addons/lighting/restir/ReSTIRNode.js';
 */
class ReSTIRNode extends Node {

	static get type() {

		return 'ReSTIRNode';

	}

	/**
	 * Constructs a new ReSTIR node.
	 *
	 * @param {ReSTIRScene} scene - The initialized scene.
	 * @param {ReSTIRGBuffer} gBuffer - The surfaces that the camera sees.
	 * @param {Camera} camera - The camera.
	 */
	constructor( scene, gBuffer, camera ) {

		super( 'vec4' );

		/**
		 * The traced scene.
		 *
		 * @type {ReSTIRScene}
		 */
		this.scene = scene;

		/**
		 * The surfaces that the camera sees.
		 *
		 * @type {ReSTIRGBuffer}
		 */
		this.gBuffer = gBuffer;

		/**
		 * The camera.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * Whether reservoirs are reused from the last frame.
		 *
		 * @type {UniformNode<bool>}
		 */
		this.temporalReuse = uniform( true, 'bool' );

		/**
		 * Whether reservoirs are reused from neighbors.
		 *
		 * @type {UniformNode<bool>}
		 */
		this.spatialReuse = uniform( true, 'bool' );

		/**
		 * The radius of the spatial reuse in pixels.
		 *
		 * @type {UniformNode<float>}
		 */
		this.radius = uniform( 8 );

		/**
		 * The most frames that light samples are reused for.
		 *
		 * @type {UniformNode<float>}
		 */
		this.lightHistory = uniform( 12 );

		/**
		 * The most frames that indirect samples are reused for. Lower values follow moving lights faster.
		 *
		 * @type {UniformNode<float>}
		 */
		this.indirectHistory = uniform( 8 );

		/**
		 * What the diffuse output shows instead of the irradiance, for debugging: `'samples'` is the light of the indirect
		 * sample that each pixel ends up with, `'radianceCache'` the irradiance that the cache of the scene holds.
		 *
		 * @type {?('samples'|'radianceCache')}
		 * @default null
		 */
		this.debugView = null;

		this.updateBeforeType = NodeUpdateType.FRAME;

		this._resolution = uniform( new Vector2() );
		this._cameraWorldMatrix = uniform( new Matrix4() );
		this._cameraProjectionMatrixInverse = uniform( new Matrix4() );
		this._halfPixel = uniform( 0 ); // half the height of a pixel at a distance of 1
		this._cameraNear = uniform( 0 );
		this._cameraFar = uniform( 0 );
		this._previousViewMatrix = uniform( new Matrix4() );
		this._previousCameraPosition = uniform( new Vector3() );

		const createTexture = ( name, isInteger = true ) => {

			const result = new StorageTexture( 1, 1 );
			result.name = `ReSTIR / ${ name }`;
			result.generateMipmaps = false;

			if ( isInteger === true ) {

				result.format = RGBAIntegerFormat;
				result.type = UnsignedIntType;
				result.minFilter = result.magFilter = NearestFilter;

			} else {

				result.type = HalfFloatType;

			}

			return result;

		};

		// a surface, a light sample, the point of an indirect sample and its light. The history is the reservoirs before
		// the spatial reuse: their shadows are not known to the neighbors, and would spread

		const banks = [ 0, 1 ].map( ( i ) => ( {
			surface: createTexture( `Surface ${ i }` ),
			light: createTexture( `Light ${ i }` ),
			point: createTexture( `Indirect Point ${ i }` ),
			indirect: createTexture( `Indirect ${ i }` )
		} ) );

		this._diffuseTexture = createTexture( 'Diffuse', false );
		this._specularTexture = createTexture( 'Specular', false );
		this._hitDistanceTexture = createTexture( 'Hit Distance', false );
		this._textures = [ ...banks.flatMap( Object.values ), this._diffuseTexture, this._specularTexture, this._hitDistanceTexture ];

		this._diffuseNode = passTexture( this, this._diffuseTexture );
		this._specularNode = passTexture( this, this._specularTexture );
		this._hitDistanceNode = passTexture( this, this._hitDistanceTexture );

		// plain textures for the kernels, since the passes of the g-buffer can't be built in compute shaders

		this._inputs = {};
		for ( const name in gBuffer ) this._inputs[ name ] = texture( gBuffer[ name ].value );

		this._banks = banks;
		this._sceneData = null;
		this._debugView = null;
		this._kernels = [];
		this._createKernels();
		this._bank = 0;

	}

	/**
	 * Returns the irradiance, with a coverage of 1 in alpha.
	 *
	 * @return {PassTextureNode} The irradiance.
	 */
	getDiffuseNode() {

		return this._diffuseNode;

	}

	/**
	 * Returns the specular radiance without the BRDF, with a coverage of 1 in alpha.
	 *
	 * @return {PassTextureNode} The specular radiance.
	 */
	getSpecularNode() {

		return this._specularNode;

	}

	/**
	 * Returns the hit distance of the reflections, for the denoisers.
	 *
	 * @return {PassTextureNode} The hit distance.
	 */
	getHitDistanceNode() {

		return this._hitDistanceNode;

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width.
	 * @param {number} height - The height.
	 */
	setSize( width, height ) {

		this._resolution.value.set( width, height );
		for ( const storageTexture of this._textures ) storageTexture.setSize( width, height );

	}

	/**
	 * Traces the light of the frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( { renderer } ) {

		const { camera } = this;
		const depthTexture = this.gBuffer.depth.value;
		const { width, height } = depthTexture;

		// the kernels are compiled for the format of the depth, which changes with a downsampled g-buffer

		if ( this._inputs.depth.value !== depthTexture ) {

			for ( const kernel of this._kernels.flat() ) kernel.needsUpdate = true;

		}

		for ( const name in this._inputs ) this._inputs[ name ].value = this.gBuffer[ name ].value;

		this.setSize( width, height );
		this.scene.update( renderer, camera );

		// A newly emissive material can grow the light buffer and change the sampling kernels.

		if ( this._sceneData !== this.scene._data || this._debugView !== this.debugView ) this._createKernels();

		this._cameraWorldMatrix.value.copy( camera.matrixWorld );
		this._cameraProjectionMatrixInverse.value.copy( camera.projectionMatrixInverse );
		this._halfPixel.value = camera.projectionMatrixInverse.elements[ 5 ] / this._resolution.value.y;
		this._cameraNear.value = camera.near;
		this._cameraFar.value = camera.far;

		const groups = [ Math.ceil( width / 8 ), Math.ceil( height / 8 ), 1 ];
		for ( const kernel of this._kernels[ this._bank ] ) renderer.compute( kernel, groups );

		this._bank = 1 - this._bank;
		this._previousViewMatrix.value.copy( camera.matrixWorldInverse );
		this._previousCameraPosition.value.setFromMatrixPosition( camera.matrixWorld );

	}

	/**
	 * This method is used to setup the effect.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode} The irradiance.
	 */
	setup( builder ) {

		// the passes of the g-buffer render before this node

		for ( const node of Object.values( this.gBuffer ) ) node.build( builder );

		return this._diffuseNode;

	}

	/**
	 * Builds the kernels for the current light buffer.
	 *
	 * @private
	 */
	_createKernels() {

		for ( const kernel of this._kernels.flat() ) kernel.dispose();

		this._sceneData = this.scene._data;
		this._debugView = this.debugView;
		this._createFunctions();
		this._kernels = this._banks.map( ( bank, i ) => [ this._createSampleKernel( bank, this._banks[ 1 - i ] ), this._createShadeKernel( bank ) ] );

	}

	/**
	 * Creates the TSL functions shared by the kernels.
	 *
	 * @private
	 */
	_createFunctions() {

		const { scene } = this;

		// the resampling target of a light sample: the luminance it reflects without its shadow, for the
		// luminance of the base color, the roughness and the metalness

		this._lightTarget = Fn( ( [ index, packedUV, position, normal, view, material ] ) => {

			const vector = scene.lightVector( index, packedUV, position ).toVar();
			const dotNL = dot( normal, vector.xyz ).toVar();
			const target = float( 0 ).toVar();

			If( dotNL.greaterThan( 0 ), () => {

				target.assign( material.x.mul( material.z.oneMinus() ).div( Math.PI ) );

				If( this._hasSpecular( index, material.y ), () => {

					target.addAssign( this._specularBRDF( vector.xyz, normal, view, material.y, vec3( mix( 0.04, material.x, material.z ) ) ).x );

				} );

				target.mulAssign( luminance( scene.lightRadiance( index, vector ) ).mul( dotNL ) );

			} );

			return target;

		}, { index: 'uint', packedUV: 'uint', position: 'vec3', normal: 'vec3', view: 'vec3', material: 'vec4', return: 'float' } );

		this._specularBRDF = Fn( ( [ direction, normal, view, roughness, f0 ] ) => {

			const alpha = roughness.mul( roughness ).toVar();
			const halfway = normalize( direction.add( view ) ).toVar();
			const dotNV = dot( normal, view ).clamp( 1e-4, 1 );

			return F_Schlick( { f0, f90: float( 1 ), dotVH: dot( view, halfway ).clamp() } )
				.mul( D_GGX( { alpha, dotNH: dot( normal, halfway ).clamp() } ) )
				.mul( V_GGX_SmithCorrelated( { alpha, dotNL: dot( normal, direction ).clamp(), dotNV } ) );

		}, { direction: 'vec3', normal: 'vec3', view: 'vec3', roughness: 'float', f0: 'vec3', return: 'vec3' } );

		this._hasSpecular = ( index, roughness ) => roughness.greaterThanEqual( REFLECTED_LIGHT_ROUGHNESS ).or( scene.isAnalyticLight( index ) );

	}

	/**
	 * Lifts a visible point off its surface, by at least the error of a downsampled depth.
	 *
	 * @private
	 * @param {Node<vec3>} position - The world position.
	 * @param {Node<vec3>} normal - The world normal.
	 * @param {Node<vec3>} cameraPosition - The position of the camera that sees the point.
	 * @return {Node<vec3>} The origin for rays.
	 */
	_rayOrigin( position, normal, cameraPosition ) {

		return position.add( normal.mul( distance( cameraPosition, position ).mul( this._halfPixel ).add( this.scene.bias ) ) );

	}

	/**
	 * Samples the lights and the indirect light, and merges them with the reservoirs of the last frame.
	 *
	 * @private
	 * @param {Object} current - The textures to write.
	 * @param {Object} previous - The textures of the last frame.
	 * @return {ComputeNode} The kernel.
	 */
	_createSampleKernel( current, previous ) {

		const { scene, _inputs: inputs } = this;
		const { frame } = scene;

		const previousSurface = texture( previous.surface );
		const previousPoint = texture( previous.point );
		const previousIndirect = texture( previous.indirect );
		const previousLight = texture( previous.light );

		return Fn( () => {

			const pixel = globalId.xy.toVar();
			const texel = ivec2( pixel ).toVar();
			const depth = projectionDepth( inputs.depth.load( texel ).r, this._cameraNear, this._cameraFar ).toVar();

			If( isBackgroundDepth( depth ), () => {

				for ( const target of [ current.surface, current.point, current.indirect, current.light ] ) textureStore( target, pixel, uvec4( 0 ) );

			} ).Else( () => {

				const uvNode = vec2( pixel ).add( 0.5 ).div( this._resolution ).toVar();
				const viewPosition = getViewPosition( uvNode, depth, this._cameraProjectionMatrixInverse ).toVar();
				const position = this._cameraWorldMatrix.mul( vec4( viewPosition, 1 ) ).xyz.toVar();
				const viewNormal = unpackOctahedralToNormal( inputs.normal.load( texel ).rg );
				const normal = normalize( this._cameraWorldMatrix.mul( vec4( viewNormal, 0 ) ).xyz ).toVar();
				const view = normalize( scene.cameraPosition.sub( position ) ).toVar();
				const metalRoughness = inputs.metalRoughness.load( texel ).rg.toVar();
				const material = vec4( luminance( inputs.color.load( texel ).rgb ).max( 0.02 ), metalRoughness.g.max( MIN_ROUGHNESS ), metalRoughness.r, 1 ).toVar();
				const origin = this._rayOrigin( position, normal, scene.cameraPosition ).toVar();

				// light: candidates picked by their power

				const lightIndex = uint( 0 ).toVar();
				const lightUV = uint( 0 ).toVar();
				const lightTarget = float( 0 ).toVar();
				const lightWeight = float( 0 ).toVar();
				const lightSamples = float( 1 ).toVar();

				if ( scene.lightCount > 0 && ! scene.singleDeltaLight ) {

					Loop( { start: uint( 0 ), end: uint( LIGHT_CANDIDATES ), type: 'uint', condition: '<' }, ( { i } ) => {

						const u = random4( pixel, frame, i.add( DIMENSION_LIGHT ) ).toVar();
						const index = scene.sampleLight( u.x ).toVar();
						const packedUV = packUnorm2x16( u.yz ).toVar();
						const target = this._lightTarget( index, packedUV, origin, normal, view, material ).toVar();

						If( target.greaterThan( 0 ), () => {

							const weight = target.div( scene.lightDensity( index ) ).toVar();

							lightWeight.addAssign( weight );

							If( u.w.mul( lightWeight ).lessThan( weight ), () => {

								lightIndex.assign( index );
								lightUV.assign( packedUV );
								lightTarget.assign( target );

							} );

						} );

					} );

					lightWeight.assign( select( lightTarget.greaterThan( 0 ), lightWeight.div( lightTarget.mul( LIGHT_CANDIDATES ).max( 1e-20 ) ), float( 0 ) ) );

				}

				// indirect light: a ray, whose hit is lit by the radiance cache

				const point = vec3( 0 ).toVar();
				const pointNormal = vec3( 0, 1, 0 ).toVar();
				const radiance = vec3( 0 ).toVar();
				const indirectWeight = float( 0 ).toVar();
				const indirectSamples = float( 0 ).toVar();

				If( material.z.lessThan( 1 ), () => {

					const direction = cosineDirection( normal, random4( pixel, frame, uint( DIMENSION_INDIRECT ) ).xy ).toVar();
					const hit = scene.trace( origin, direction );

					If( hit.isMiss, () => {

						point.assign( origin.add( direction.mul( SKY_DISTANCE ) ) );
						pointNormal.assign( direction.negate() );
						radiance.assign( scene.skyRadiance( direction ) );

					} ).Else( () => {

						pointNormal.assign( hit.normal );
						point.assign( origin.add( direction.mul( hit.distance ) ).add( pointNormal.mul( scene.bias ) ) );

						// a cell is too coarse for a hit that is closer than its size

						const train = random4( pixel.shiftRight( uvec2( 3 ) ), frame, uint( DIMENSION_TILE ) ).x.lessThan( TRAIN_RATE );
						const isNear = hit.distance.lessThan( scene.getCellSize( point ) );

						radiance.assign( scene.hitIrradiance( point, pointNormal, pixel, uint( DIMENSION_HIT ), train, isNear ).mul( scene.hitMaterial( hit ).color ).div( Math.PI ) );

					} );

					indirectWeight.assign( float( Math.PI ).div( dot( normal, direction ).max( 1e-4 ) ) );
					indirectSamples.assign( 1 );

				} );

				// temporal reuse: the first of the closest texels that shows the same surface

				If( this.temporalReuse, () => {

					const velocity = inputs.velocity.load( texel ).xyz.toVar();
					const history = uvNode.sub( velocity.xy.mul( vec2( 0.5, - 0.5 ) ) ).mul( this._resolution ).sub( 0.5 ).toVar();
					const nearest = ivec2( fract( history ).round() ).toVar();
					const expectedZ = viewPosition.z.sub( velocity.z ).toVar();

					const found = bool( false ).toVar();
					const previousTexel = ivec2( 0 ).toVar();
					const surface = uvec4( 0 ).toVar();

					Loop( 4, ( { i } ) => {

						const flip = ivec2( i.bitAnd( 1 ), i.shiftRight( 1 ) );
						const candidate = ivec2( floor( history ) ).add( nearest.add( flip ).bitAnd( ivec2( 1 ) ) ).toVar();
						const inside = candidate.x.greaterThanEqual( 0 ).and( candidate.y.greaterThanEqual( 0 ) ).and( candidate.x.lessThan( int( this._resolution.x ) ) ).and( candidate.y.lessThan( int( this._resolution.y ) ) );

						If( inside, () => {

							surface.assign( previousSurface.load( candidate ) );

							const candidateZ = this._previousViewMatrix.mul( vec4( unpackPosition( surface ), 1 ) ).z;
							const sameSurface = dot( unpackNormal( surface.w ), normal ).greaterThan( 0.9 ).and( abs( candidateZ.sub( expectedZ ) ).lessThan( abs( expectedZ ).mul( 0.05 ) ) );

							If( previousIndirect.load( candidate ).w.notEqual( 0 ).and( sameSurface ), () => {

								found.assign( true );
								previousTexel.assign( candidate );
								Break();

							} );

						} );

					} );

					If( found, () => {

						const u = random4( pixel, frame, uint( DIMENSION_TEMPORAL ) ).toVar();
						const indirect = previousIndirect.load( previousTexel ).toVar();
						const packed = unpackHalf2x16( indirect.y ).toVar();

						const domain = {
							position: unpackPosition( surface ).toVar(),
							normal: unpackNormal( surface.w ).toVar(),
							material: unpackUnorm4x8( indirect.w ).toVar()
						};

						domain.view = normalize( this._previousCameraPosition.sub( domain.position ) ).toVar();
						domain.position.assign( this._rayOrigin( domain.position, domain.normal, this._previousCameraPosition ) );

						if ( scene.lightCount > 0 && ! scene.singleDeltaLight ) {

							const light = previousLight.load( previousTexel ).toVar();
							const weight = uintBitsToFloat( light.z ).toVar();

							// A light that just switched on had no chance of being selected last frame.

							const samples = select( scene.lightHistoryValid, uintBitsToFloat( light.w ).min( this.lightHistory ), float( 0 ) ).toVar();
							const sum = float( 0 ).toVar();

							If( lightTarget.greaterThan( 0 ), () => {

								const otherTarget = this._lightTarget( lightIndex, lightUV, domain.position, domain.normal, domain.view, domain.material );

								sum.assign( lightTarget.div( samples.mul( otherTarget ).add( lightTarget ) ).mul( lightTarget ).mul( lightWeight ) );

							} );

							If( samples.greaterThan( 0 ).and( weight.greaterThan( 0 ) ), () => {

								const target = this._lightTarget( light.x, light.y, origin, normal, view, material ).toVar();
								const otherTarget = this._lightTarget( light.x, light.y, domain.position, domain.normal, domain.view, domain.material ).mul( samples ).toVar();

								If( target.greaterThan( 0 ).and( otherTarget.greaterThan( 0 ) ), () => {

									const share = otherTarget.div( otherTarget.add( target ) ).mul( target ).mul( weight ).toVar();

									sum.addAssign( share );

									If( u.x.mul( sum ).lessThan( share ), () => {

										lightIndex.assign( light.x );
										lightUV.assign( light.y );
										lightTarget.assign( target );

									} );

								} );

							} );

							lightWeight.assign( select( lightTarget.greaterThan( 0 ), sum.div( lightTarget.max( 1e-20 ) ), float( 0 ) ) );
							lightSamples.addAssign( samples );

						}

						If( indirectSamples.greaterThan( 0 ), () => {

							const previousPointData = previousPoint.load( previousTexel ).toVar();
							const otherPoint = unpackPosition( previousPointData ).toVar();
							const otherNormal = unpackNormal( previousPointData.w ).toVar();
							const otherRadiance = vec3( unpackHalf2x16( indirect.x ), packed.x ).toVar();
							const weight = uintBitsToFloat( indirect.z ).toVar();
							const samples = packed.y.min( this.indirectHistory ).toVar();
							const sum = float( 0 ).toVar();
							const chosenTarget = indirectTarget( origin, normal, point, pointNormal, radiance ).toVar();

							If( chosenTarget.greaterThan( 0 ), () => {

								const otherTarget = indirectTarget( domain.position, domain.normal, point, pointNormal, radiance ).mul( reconnectionJacobian( origin, domain.position, point, pointNormal ) );

								sum.assign( chosenTarget.div( samples.mul( otherTarget ).add( chosenTarget ) ).mul( chosenTarget ).mul( indirectWeight ) );

							} );

							If( weight.greaterThan( 0 ), () => {

								const jacobian = reconnectionJacobian( domain.position, origin, otherPoint, otherNormal ).toVar();
								const target = indirectTarget( origin, normal, otherPoint, otherNormal, otherRadiance ).toVar();
								const shifted = target.mul( jacobian ).toVar();
								const otherTarget = indirectTarget( domain.position, domain.normal, otherPoint, otherNormal, otherRadiance ).mul( samples ).toVar();

								If( shifted.greaterThan( 0 ).and( otherTarget.greaterThan( 0 ) ), () => {

									const share = otherTarget.div( otherTarget.add( shifted ) ).mul( shifted ).mul( weight ).toVar();

									sum.addAssign( share );

									If( u.y.mul( sum ).lessThan( share ), () => {

										point.assign( otherPoint );
										pointNormal.assign( otherNormal );
										radiance.assign( otherRadiance );
										chosenTarget.assign( target );

									} );

								} );

							} );

							indirectWeight.assign( select( chosenTarget.greaterThan( 0 ), sum.div( chosenTarget.max( 1e-20 ) ), float( 0 ) ) );
							indirectSamples.addAssign( samples );

						} );

					} );

				} );

				textureStore( current.surface, pixel, packPosition( position, packNormal( normal ) ) );
				textureStore( current.point, pixel, packPosition( point, packNormal( pointNormal ) ) );
				textureStore( current.indirect, pixel, uvec4( packHalf2x16( radiance.rg ), packHalf2x16( vec2( radiance.b, indirectSamples ) ), floatBitsToUint( indirectWeight ), packUnorm4x8( material ) ) );
				if ( ! scene.singleDeltaLight ) textureStore( current.light, pixel, uvec4( lightIndex, lightUV, floatBitsToUint( lightWeight ), floatBitsToUint( lightSamples ) ) );

			} );

		} )().computeKernel( [ 8, 8, 1 ] ).setName( 'ReSTIR / Sample' );

	}

	/**
	 * Merges the reservoirs with those of neighbors, traces the shadow rays of the result and a reflection.
	 *
	 * @private
	 * @param {Object} current - The textures of the frame.
	 * @return {ComputeNode} The kernel.
	 */
	_createShadeKernel( current ) {

		const { scene, _inputs: inputs } = this;
		const { frame } = scene;

		const surfaces = texture( current.surface );
		const points = texture( current.point );
		const indirects = texture( current.indirect );
		const lights = texture( current.light );

		return Fn( () => {

			const pixel = globalId.xy.toVar();
			const texel = ivec2( pixel ).toVar();
			const indirect = indirects.load( texel ).toVar();

			If( indirect.w.equal( 0 ), () => {

				for ( const target of [ this._diffuseTexture, this._specularTexture, this._hitDistanceTexture ] ) textureStore( target, pixel, vec4( 0 ) );

			} ).Else( () => {

				const surface = surfaces.load( texel ).toVar();
				const normal = unpackNormal( surface.w ).toVar();
				const position = unpackPosition( surface ).toVar();
				const origin = this._rayOrigin( position, normal, scene.cameraPosition ).toVar();
				const view = normalize( scene.cameraPosition.sub( position ) ).toVar();
				const viewDistance = distance( scene.cameraPosition, position ).toVar();
				const material = unpackUnorm4x8( indirect.w ).toVar();
				const roughness = material.y;

				const light = scene.singleDeltaLight ? uvec4( 0 ) : lights.load( texel ).toVar();
				const lightWeight = scene.singleDeltaLight ? float( 1 ) : uintBitsToFloat( light.z ).toVar();
				const lightSamples = uintBitsToFloat( light.w );

				const pointData = points.load( texel ).toVar();
				const point = unpackPosition( pointData ).toVar();
				const pointNormal = unpackNormal( pointData.w ).toVar();
				const packed = unpackHalf2x16( indirect.y ).toVar();
				const radiance = vec3( unpackHalf2x16( indirect.x ), packed.x ).toVar();
				const indirectWeight = uintBitsToFloat( indirect.z ).toVar();
				const indirectSamples = packed.y;

				// spatial reuse: neighbors on similar surfaces, merged with pairwise weights

				If( this.spatialReuse, () => {

					const u = random4( pixel, frame, uint( DIMENSION_SPATIAL ) ).toVar();
					const neighbors = [];
					const count = float( 0 ).toVar();

					for ( let i = 0; i < NEIGHBORS; i ++ ) {

						const angle = u.x.mul( 2 * Math.PI ).add( i * 2.3999632 );
						const offset = vec2( cos( angle ), sin( angle ) ).mul( this.radius.mul( sqrt( mix( 0.1, 1, i === 0 ? u.y : u.z ) ) ) ).round();
						const neighborTexel = texel.add( ivec2( offset ) ).clamp( ivec2( 0 ), ivec2( this._resolution ).sub( 1 ) ).toVar();
						const neighborSurface = surfaces.load( neighborTexel ).toVar();
						const neighborIndirect = indirects.load( neighborTexel ).toVar();

						const neighbor = {
							texel: neighborTexel,
							indirect: neighborIndirect,
							normal: unpackNormal( neighborSurface.w ).toVar(),
							position: unpackPosition( neighborSurface ).toVar(),
							material: unpackUnorm4x8( neighborIndirect.w ).toVar()
						};

						neighbor.valid = neighborIndirect.w.notEqual( 0 )
							.and( neighborTexel.equal( texel ).all().not() )
							.and( dot( neighbor.normal, normal ).greaterThan( 0.9 ) )
							.and( abs( dot( normal, neighbor.position.sub( position ) ) ).lessThan( viewDistance.mul( 0.02 ) ) )
							.and( abs( neighbor.material.y.sub( roughness ) ).lessThan( 0.15 ) )
							.and( abs( neighbor.material.z.sub( material.z ) ).lessThan( 0.15 ) ).toVar();

						neighbor.view = normalize( scene.cameraPosition.sub( neighbor.position ) ).toVar();
						neighbor.position.assign( this._rayOrigin( neighbor.position, neighbor.normal, scene.cameraPosition ) );

						count.addAssign( select( neighbor.valid, float( 1 ), float( 0 ) ) );
						neighbors.push( neighbor );

					}

					If( count.greaterThan( 0 ), () => {

						const v = random4( pixel, frame, uint( DIMENSION_SPATIAL + 1 ) ).toVar();
						const w = random4( pixel, frame, uint( DIMENSION_SPATIAL + 2 ) ).toVar();

						if ( scene.lightCount > 0 && ! scene.singleDeltaLight ) {

							const own = light.toVar();
							const ownTarget = select( lightWeight.greaterThan( 0 ), this._lightTarget( own.x, own.y, origin, normal, view, material ), float( 0 ) ).toVar();
							const chosenTarget = float( 0 ).toVar();
							const ownShare = float( 0 ).toVar();
							const sum = float( 0 ).toVar();

							neighbors.forEach( ( neighbor, i ) => {

								If( neighbor.valid, () => {

									const other = lights.load( neighbor.texel ).toVar();
									const weight = uintBitsToFloat( other.z ).toVar();
									const samples = uintBitsToFloat( other.w ).mul( count ).toVar();

									If( ownTarget.greaterThan( 0 ), () => {

										const otherTarget = this._lightTarget( own.x, own.y, neighbor.position, neighbor.normal, neighbor.view, neighbor.material );
										const mass = lightSamples.mul( ownTarget );

										ownShare.addAssign( mass.div( samples.mul( otherTarget ).add( mass ) ).div( count ) );

									} );

									If( weight.greaterThan( 0 ), () => {

										const target = this._lightTarget( other.x, other.y, origin, normal, view, material ).toVar();
										const otherTarget = this._lightTarget( other.x, other.y, neighbor.position, neighbor.normal, neighbor.view, neighbor.material ).mul( samples ).toVar();

										If( target.greaterThan( 0 ).and( otherTarget.greaterThan( 0 ) ), () => {

											const share = otherTarget.div( otherTarget.add( lightSamples.mul( target ) ) ).div( count ).mul( target ).mul( weight ).toVar();

											sum.addAssign( share );

											If( ( i === 0 ? v.x : v.y ).mul( sum ).lessThan( share ), () => {

												light.assign( other );
												chosenTarget.assign( target );

											} );

										} );

									} );

								} );

							} );

							const share = ownShare.mul( ownTarget ).mul( lightWeight ).toVar();

							sum.addAssign( share );

							If( share.greaterThan( 0 ).and( v.z.mul( sum ).lessThan( share ) ), () => {

								light.assign( own );
								chosenTarget.assign( ownTarget );

							} );

							lightWeight.assign( select( chosenTarget.greaterThan( 0 ), sum.div( chosenTarget.max( 1e-20 ) ), float( 0 ) ) );

						}

						If( indirectSamples.greaterThan( 0 ), () => {

							const own = { point: point.toVar(), normal: pointNormal.toVar(), radiance: radiance.toVar() };
							const ownTarget = select( indirectWeight.greaterThan( 0 ), indirectTarget( origin, normal, point, pointNormal, radiance ), float( 0 ) ).toVar();
							const chosenTarget = float( 0 ).toVar();
							const ownShare = float( 0 ).toVar();
							const sum = float( 0 ).toVar();

							neighbors.forEach( ( neighbor, i ) => {

								If( neighbor.valid, () => {

									const otherPacked = unpackHalf2x16( neighbor.indirect.y ).toVar();
									const otherData = points.load( neighbor.texel ).toVar();
									const otherPoint = unpackPosition( otherData ).toVar();
									const otherNormal = unpackNormal( otherData.w ).toVar();
									const otherRadiance = vec3( unpackHalf2x16( neighbor.indirect.x ), otherPacked.x ).toVar();
									const weight = uintBitsToFloat( neighbor.indirect.z ).toVar();
									const samples = otherPacked.y.mul( count ).toVar();

									If( ownTarget.greaterThan( 0 ), () => {

										const otherTarget = indirectTarget( neighbor.position, neighbor.normal, own.point, own.normal, own.radiance ).mul( reconnectionJacobian( origin, neighbor.position, own.point, own.normal ) );
										const mass = indirectSamples.mul( ownTarget );

										ownShare.addAssign( mass.div( samples.mul( otherTarget ).add( mass ) ).div( count ) );

									} );

									If( weight.greaterThan( 0 ), () => {

										const jacobian = reconnectionJacobian( neighbor.position, origin, otherPoint, otherNormal ).toVar();
										const target = indirectTarget( origin, normal, otherPoint, otherNormal, otherRadiance ).toVar();
										const shifted = target.mul( jacobian ).toVar();
										const otherTarget = indirectTarget( neighbor.position, neighbor.normal, otherPoint, otherNormal, otherRadiance ).mul( samples ).toVar();

										If( shifted.greaterThan( 0 ).and( otherTarget.greaterThan( 0 ) ), () => {

											const share = otherTarget.div( otherTarget.add( indirectSamples.mul( shifted ) ) ).div( count ).mul( shifted ).mul( weight ).toVar();

											sum.addAssign( share );

											If( ( i === 0 ? w.x : w.y ).mul( sum ).lessThan( share ), () => {

												point.assign( otherPoint );
												pointNormal.assign( otherNormal );
												radiance.assign( otherRadiance );
												chosenTarget.assign( target );

											} );

										} );

									} );

								} );

							} );

							const share = ownShare.mul( ownTarget ).mul( indirectWeight ).toVar();

							sum.addAssign( share );

							If( share.greaterThan( 0 ).and( w.z.mul( sum ).lessThan( share ) ), () => {

								point.assign( own.point );
								pointNormal.assign( own.normal );
								radiance.assign( own.radiance );
								chosenTarget.assign( ownTarget );

							} );

							indirectWeight.assign( select( chosenTarget.greaterThan( 0 ), sum.div( chosenTarget.max( 1e-20 ) ), float( 0 ) ) );

						} );

					} );

				} );

				const diffuse = vec3( 0 ).toVar();
				const specular = vec3( 0 ).toVar();
				const hitDistance = float( 0 ).toVar();

				const color = inputs.color.load( texel ).rgb;
				const f0 = mix( vec3( 0.04 ), color, material.z ).toVar();
				const dotNV = dot( normal, view ).clamp( 1e-4, 1 ).toVar();

				// the light, with its shadow

				if ( scene.lightCount > 0 ) {

					If( lightWeight.greaterThan( 0 ), () => {

						const vector = scene.lightVector( light.x, light.y, origin ).toVar();

						If( scene.visible( origin, vector.xyz, vector.w.mul( 0.999 ) ), () => {

							const irradiance = scene.lightRadiance( light.x, vector ).mul( dot( normal, vector.xyz ).max( 0 ).mul( lightWeight ) ).toVar();

							diffuse.assign( irradiance );

							If( this._hasSpecular( light.x, roughness ), () => {

								// the material multiplies with the environment BRDF

								const fab = DFGLUT( { roughness, dotNV } ).toVar();

								specular.assign( irradiance.mul( this._specularBRDF( vector.xyz, normal, view, roughness, f0 ) ).div( f0.mul( fab.x ).add( fab.y ).max( 1e-3 ) ) );

							} );

						} );

					} );

				}

				// the indirect light

				If( indirectWeight.greaterThan( 0 ), () => {

					const offset = point.sub( origin ).toVar();
					const reach = length( offset ).max( 1e-6 ).toVar();
					const direction = offset.div( reach ).toVar();

					If( scene.visible( origin, direction, reach.mul( 0.998 ) ), () => {

						diffuse.addAssign( radiance.mul( dot( normal, direction ).max( 0 ).mul( indirectWeight ) ) );

					} );

				} );

				// the reflection

				const reflection = ggxReflectionSample( normal, view, roughness, random4( pixel, frame, uint( DIMENSION_REFLECTION ) ) ).toVar();

				If( dot( reflection, normal ).greaterThan( 0 ), () => {

					const hit = scene.trace( origin, reflection );

					If( hit.isMiss, () => {

						specular.addAssign( scene.skyRadiance( reflection ) );
						hitDistance.assign( ENV_RAY_LENGTH );

					} ).Else( () => {

						const hitNormal = hit.normal.toVar();
						const hitPosition = origin.add( reflection.mul( hit.distance ) ).add( hitNormal.mul( scene.bias ) ).toVar();
						const surfaceMaterial = scene.hitMaterial( hit );
						const sharp = roughness.lessThan( REFLECTED_LIGHT_ROUGHNESS ).or( hit.distance.lessThan( scene.getCellSize( hitPosition ) ) );

						specular.addAssign( scene.hitIrradiance( hitPosition, hitNormal, pixel, uint( DIMENSION_REFLECTION_HIT ), bool( false ), sharp ).mul( surfaceMaterial.color ).div( Math.PI ) );
						specular.addAssign( select( roughness.lessThan( REFLECTED_LIGHT_ROUGHNESS ), surfaceMaterial.emission, vec3( 0 ) ) );
						hitDistance.assign( hit.distance.mul( getSpecularDominantFactor( dotNV, roughness ) ) );

					} );

				} );

				if ( this._debugView === 'samples' ) {

					diffuse.assign( select( indirectWeight.greaterThan( 0 ), radiance.mul( Math.PI ), vec3( 0 ) ) );

				} else if ( this._debugView === 'radianceCache' ) {

					diffuse.assign( scene.hitIrradiance( origin, normal, pixel, uint( DIMENSION_REFLECTION_HIT ), bool( false ), bool( false ) ) );

				}

				const suppressFireflies = ( value ) => value.mul( scene._maxIrradiance.div( max( luminance( value ), 1e-4 ) ).min( 1 ) );

				textureStore( this._diffuseTexture, pixel, vec4( suppressFireflies( diffuse ), 1 ) );
				textureStore( this._specularTexture, pixel, vec4( suppressFireflies( specular ), 1 ) );
				textureStore( this._hitDistanceTexture, pixel, vec4( hitDistance, 0, 0, 1 ) );

			} );

		} )().computeKernel( [ 8, 8, 1 ] ).setName( 'ReSTIR / Shade' );

	}

	/**
	 * Frees internal resources. The scene is not disposed.
	 */
	dispose() {

		super.dispose();

		for ( const storageTexture of this._textures ) storageTexture.dispose();
		for ( const kernel of this._kernels.flat() ) kernel.dispose();

	}

}

export default ReSTIRNode;

/**
 * TSL function for creating a ReSTIR node.
 *
 * @tsl
 * @function
 * @param {ReSTIRScene} scene - The initialized scene.
 * @param {ReSTIRGBuffer} gBuffer - The surfaces that the camera sees.
 * @param {Camera} camera - The camera.
 * @return {ReSTIRNode} The node.
 */
export const restir = ( scene, gBuffer, camera ) => new ReSTIRNode( scene, gBuffer, camera );
