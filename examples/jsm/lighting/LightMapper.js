import { BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, EquirectangularReflectionMapping, EquirectangularRefractionMapping, FloatType, FrontSide, HalfFloatType, Matrix4, Mesh, NearestFilter, NoBlending, NodeMaterial, OneFactor, OrthographicCamera, QuadMesh, RedFormat, RGFormat, RendererUtils, RenderTarget, Scene, StorageBufferAttribute, Vector2, Vector3, warnOnce } from 'three/webgpu';
import { Fn, If, Loop, abs, asin, atan, attribute, cos, cross, dFdx, dFdy, dot, float, fract, hash, instanceIndex, int, ivec2, length, luminance, mix, mrt, normalize, normalWorldGeometry, pmremTexture, positionWorld, round, screenCoordinate, select, sin, smoothstep, sqrt, storage, texture, textureLoad, uint, uniform, uv, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import { BVHComputeData, rayIntersectionResultStruct, rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';

// half float sums keep their rounding error small up to this many samples, and their weights are scaled
// down so a sum of this many samples of an irradiance of up to about 4000 stays below the largest half float

const HALF_FLOAT_SAMPLES = 1024;
const HALF_FLOAT_WEIGHT = 1 / 64;

// the noise is summed over blocks of texels into a target of at most this size, which is read back

const NOISE_SIZE = 64;

// a bake stops at the noise threshold after this many rays per texel, and casts this many samples per batch

const MIN_RAYS = 64;
const BATCH_SAMPLES = 4;

// the largest size of the bounce cache, and the number of samples it accumulates once its bounces are solved

const CACHE_SIZE = 512;
const CACHE_SAMPLES = 8;

// fixed point increments of the R2 and R3 low-discrepancy sequences, see
// https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/

const R2 = [ 3242174889, 2447445414 ];
const R3 = [ 3518319154, 2882110346, 2360945575 ];

// latitude-longitude cells of the sky, sampled by their power, which is measured with a grid of
// directions per cell

const SKY_COLUMNS = 128;
const SKY_ROWS = 64;
const SKY_CELLS = SKY_COLUMNS * SKY_ROWS;
const SKY_GRID = 8;

// vec4 items per material, emitter and light

const MATERIAL_STRIDE = 2;
const EMITTER_STRIDE = 4;
const LIGHT_STRIDE = 4;

const _a = /*@__PURE__*/ new Vector3();
const _b = /*@__PURE__*/ new Vector3();
const _c = /*@__PURE__*/ new Vector3();
const _normal = /*@__PURE__*/ new Vector3();
const _color = /*@__PURE__*/ new Color();

let _rendererState;

/**
 * Bakes diffuse global illumination into a light map with ray traced radiosity. Every sample rasterizes the
 * light-mapped meshes in UV space and casts cosine-distributed rays from each texel through a
 * {@link https://github.com/gkjohnson/three-mesh-bvh three-mesh-bvh} BVH of the scene. A ray that hits a
 * light-mapped surface reads the light leaving it from a small bounce cache, a lower resolution light map
 * that the bake solves iteratively first. Emissive surfaces, the sky and the directional, point and
 * spot lights are sampled directly with shadow rays.
 *
 * The light-mapped meshes are the visible meshes of the scene with light map UVs in `uv1`, e.g. generated
 * with {@link unwrapUVs}. The other meshes block light but do not reflect it. The scene is collected
 * when the light mapper is created: create a new one after changing the scene or the lighting.
 *
 * The light map stores linear diffuse irradiance in lux. The direct light of directional, point and spot
 * lights is left to the materials, but their bounces are baked. The light of emissive surfaces is baked, since
 * materials do not light each other, and so is the light of an equirectangular or cube texture in `scene.background`, scaled by `scene.backgroundIntensity`;
 * background colors are ignored. Only the colors of the materials are used, texture maps are ignored and
 * all surfaces are opaque. Skinned, instanced and batched meshes are ignored.
 *
 * Samples accumulate in float precision with the 'float32-blendable' renderer feature. Without it, they
 * accumulate in half float precision with jittered weights, up to 1024 samples. Atlas charts need at least
 * three texels of padding; the resolve fills two texels around covered surfaces. The alpha of the light map
 * is its coverage, e.g. for {@link SeamStitchGenerator} and {@link GutterFillGenerator}. The variance and,
 * with the `guides` option, the surface of each texel are the inputs of a denoiser like {@link DenoiseNode}.
 *
 * ```js
 * const lightMapper = new LightMapper( renderer, scene, 1024, { noiseThreshold: 0.04, maxRays: 256 } );
 * await lightMapper.bake();
 *
 * material.lightMap = lightMapper.texture;
 * ```
 *
 * This class can only be used with {@link WebGPURenderer} and a WebGPU backend.
 * Requires `three-mesh-bvh` 0.9.18 or later.
 *
 * @three_import import { LightMapper } from 'three/addons/lighting/LightMapper.js';
 */
class LightMapper {

	/**
	 * Constructs a new light mapper and collects the scene.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {number} size - The light map size in texels.
	 * @param {Object} [options] - Bake options.
	 * @param {number} [options.rays=8] - The number of rays cast per texel and sample.
	 * @param {number} [options.bounces=8] - The number of bounces solved in the bounce cache.
	 * @param {number} [options.noiseThreshold=0.04] - The noise below which the bake stops, see {@link LightMapper#noise}.
	 * @param {number} [options.maxRays=256] - The most rays per texel that the bake casts.
	 * @param {boolean} [options.guides=false] - Whether to also rasterize the surface of each texel into {@link LightMapper#positionTexture} and {@link LightMapper#normalTexture}.
	 */
	constructor( renderer, scene, size, { rays = 8, bounces = 8, noiseThreshold = 0.04, maxRays = 256, guides = false } = {} ) {

		/**
		 * The renderer.
		 *
		 * @type {WebGPURenderer}
		 */
		this.renderer = renderer;

		/**
		 * The light map size in texels.
		 *
		 * @type {number}
		 */
		this.size = size;

		/**
		 * The number of rays cast per texel and sample.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.rays = rays;

		/**
		 * The number of bounces solved in the bounce cache.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.bounces = bounces;

		/**
		 * World space distance that rays start above the receiving face, to avoid hitting it.
		 *
		 * @type {number}
		 * @default 0.001
		 */
		this.bias = 0.001;

		/**
		 * The number of accumulated samples.
		 *
		 * @type {number}
		 * @readonly
		 * @default 0
		 */
		this.samples = 0;

		/**
		 * The noise below which the bake stops, after at least 64 rays per texel. It can change between bakes.
		 *
		 * @type {number}
		 * @default 0.04
		 */
		this.noiseThreshold = noiseThreshold;

		/**
		 * The most rays per texel that the bake casts. It can change between bakes.
		 *
		 * @type {number}
		 * @default 256
		 */
		this.maxRays = maxRays;

		/**
		 * The noise of the light map: the root mean square of the standard errors of its texels, relative to their
		 * mean luminance, measured after each batch of the bake. It halves with four times the rays.
		 * Needs the 'float32-blendable' renderer feature, else the bake stops at `maxRays`.
		 *
		 * @type {number}
		 * @readonly
		 * @default Infinity
		 */
		this.noise = Infinity;

		// the samples accumulate as sums with their count in alpha, as floats where the renderer can blend them,
		// else as half floats with uneven weights, see _sampleWeight(). The luminances of the samples and their
		// squares accumulate in a second float target for the variance

		const floatSums = renderer.hasFeature( 'float32-blendable' );
		const accumulateMoments = floatSums;

		const createAccumulation = ( targetSize ) => {

			const target = new RenderTarget( targetSize, targetSize, { type: floatSums ? FloatType : HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, count: accumulateMoments ? 2 : 1 } );

			if ( accumulateMoments ) {

				target.textures[ 0 ].name = 'output';
				target.textures[ 1 ].name = 'moment';
				target.textures[ 1 ].type = FloatType;
				target.textures[ 1 ].format = RGFormat;

			}

			return target;

		};

		// the bounces are solved in a small cache first, the light map gathers them. Indirect light is smooth,
		// so the cache does not grow with large light maps

		const cacheSize = Math.min( Math.ceil( size / 4 ), CACHE_SIZE );

		this._accumulation = createAccumulation( size );
		this._cacheAccumulation = createAccumulation( cacheSize );
		this._cache = new RenderTarget( cacheSize, cacheSize, { type: HalfFloatType, depthBuffer: false } );
		this._renderTarget = new RenderTarget( size, size, { type: HalfFloatType, depthBuffer: false, count: accumulateMoments ? 2 : 1 } );

		if ( accumulateMoments ) {

			this._renderTarget.textures[ 0 ].name = 'output';
			this._renderTarget.textures[ 1 ].name = 'variance';
			this._renderTarget.textures[ 1 ].type = FloatType;
			this._renderTarget.textures[ 1 ].format = RedFormat;

		}

		/**
		 * The light map: linear diffuse irradiance in lux in `uv1`, not divided by pi, with the coverage in alpha.
		 *
		 * @type {Texture}
		 */
		this.texture = this._renderTarget.texture;

		/**
		 * The variance of the mean luminance of each texel, -1 without samples. Only with the
		 * 'float32-blendable' renderer feature, else `null`.
		 *
		 * @type {?Texture}
		 * @readonly
		 */
		this.varianceTexture = accumulateMoments ? this._renderTarget.textures[ 1 ] : null;

		// the world-space position with the chart index + 1 in alpha (0 without surface), and the normal

		this._guides = guides ? new RenderTarget( size, size, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, count: 2 } ) : null;

		if ( guides ) {

			this._guides.textures[ 0 ].name = 'position';
			this._guides.textures[ 1 ].name = 'normal';
			this._guides.textures[ 1 ].type = HalfFloatType;

		}

		/**
		 * The world-space position of the surface of each texel, with the index of its chart + 1 in alpha, or 0
		 * without a surface. Only with the `guides` option, else `null`.
		 *
		 * @type {?Texture}
		 * @readonly
		 */
		this.positionTexture = guides ? this._guides.textures[ 0 ] : null;

		/**
		 * The world-space normal of the surface of each texel. Only with the `guides` option, else `null`.
		 *
		 * @type {?Texture}
		 * @readonly
		 */
		this.normalTexture = guides ? this._guides.textures[ 1 ] : null;

		for ( const map of [ this.texture, this.varianceTexture, this.positionTexture, this.normalTexture ] ) if ( map !== null ) map.channel = 1;

		this._textureNodes = {};
		this._scene = new Scene();
		this._scene.name = 'Light Map / Accumulate';
		this._guideScene = new Scene();
		this._guideScene.name = 'Light Map / Guides';
		this._camera = new OrthographicCamera();
		this._jitter = uniform( new Vector2() );
		this._weight = uniform( 1 );
		this._floatSums = floatSums;
		this._charts = 0;

		this._environment = null;
		this._sky = null;
		this._environmentIntensity = uniform( 1 );
		this._environmentRotation = uniform( new Matrix4() );
		this._environmentInverseRotation = uniform( new Matrix4() );

		// the ray sequences continue with every render call of the bake materials

		this._firstRay = 0;
		this._firstRayNode = uniform( 0, 'uint' ).onRenderUpdate( () => {

			const first = this._firstRay;
			this._firstRay += this.rays;
			return first;

		} );
		this._raysNode = uniform( rays, 'uint' ).onRenderUpdate( () => this.rays );
		this._biasNode = uniform( this.bias ).onRenderUpdate( () => this.bias );
		this._directLights = uniform( false );
		this._baking = null;
		this._disposed = false;

		this._createResolve( accumulateMoments );
		const meshes = this._collect( scene );
		this._createSky();
		this._createTrace();

		this._frontMaterial = this._createBakeMaterial( false );
		this._backMaterial = this._createBakeMaterial( true );
		this._guideMaterials = guides ? [ this._createGuideMaterial( false ), this._createGuideMaterial( true ) ] : null;

		for ( const mesh of meshes ) this._addMesh( mesh );

	}

	/**
	 * Returns a texture of the light mapper: `'color'`, the light map, or the inputs of a denoiser like
	 * {@link DenoiseNode}: `'variance'` with the 'float32-blendable' feature, `'position'` and `'normal'` with
	 * the `guides` option.
	 *
	 * @param {('color'|'variance'|'position'|'normal')} [name='color'] - The name of the texture.
	 * @return {Texture} The texture.
	 */
	getTexture( name = 'color' ) {

		const map = { color: this.texture, variance: this.varianceTexture, position: this.positionTexture, normal: this.normalTexture }[ name ];

		if ( map === undefined ) throw new Error( `THREE.LightMapper: Unknown texture "${ name }".` );
		if ( map === null ) throw new Error( `THREE.LightMapper: The "${ name }" texture needs ${ name === 'variance' ? 'the \'float32-blendable\' renderer feature' : 'the guides option' }.` );

		return map;

	}

	/**
	 * Returns a texture of the light mapper as a texture node, see {@link LightMapper#getTexture}.
	 *
	 * @param {('color'|'variance'|'position'|'normal')} [name='color'] - The name of the texture.
	 * @return {TextureNode} The texture node.
	 */
	getTextureNode( name = 'color' ) {

		return this._textureNodes[ name ] ??= texture( this.getTexture( name ) );

	}

	/**
	 * Bakes the light map progressively, a batch of samples at a time, until its noise is below
	 * `noiseThreshold` or it has `maxRays` rays per texel. Another call continues the bake.
	 *
	 * @async
	 * @return {Promise} Resolves when the bake stops.
	 */
	bake() {

		return this._baking ??= this._bake().finally( () => this._baking = null );

	}

	/**
	 * Runs the bake, see {@link LightMapper#bake}.
	 *
	 * @private
	 * @async
	 * @return {Promise} Resolves when the bake stops.
	 */
	async _bake() {

		while ( this._disposed === false ) {

			const rays = this.samples * this.rays;

			if ( rays >= this.maxRays || ( rays >= MIN_RAYS && this.noise <= this.noiseThreshold ) ) break;

			const samples = this.samples;

			this._update( Math.min( BATCH_SAMPLES, Math.ceil( ( this.maxRays - rays ) / this.rays ) ) );

			// half float sums stop taking samples

			if ( this.samples === samples ) break;

			// the noise of the rays cast, the next batch is queued once the GPU has cast them

			const noise = await this._computeNoise();

			if ( this._disposed === false ) this.noise = noise;

		}

	}

	/**
	 * Accumulates samples into the light map. The first call also solves the bounce cache.
	 *
	 * @private
	 * @param {number} samples - The number of samples to add.
	 */
	_update( samples ) {

		const renderer = this.renderer;
		const first = this.samples;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderer.autoClear = false;
		renderer.setClearColor( 0x000000, 0 );

		// the cache is solved first: every discarded sample of one ray adds one bounce, reading the cache of
		// the one before, starting from none. Then it accumulates samples that read the converged bounces

		if ( first === 0 ) {

			const rays = this.rays;
			const cacheSize = this._cache.width;
			this.rays = 1;
			this._directLights.value = true;

			for ( let i = 0; i <= this.bounces + CACHE_SAMPLES; i ++ ) {

				if ( i === this.bounces ) this.rays = rays;

				renderer.setRenderTarget( this._cacheAccumulation );
				if ( i <= this.bounces ) renderer.clear();
				if ( i > 0 ) this._renderSample( Math.max( 0, i - this.bounces - 1 ), cacheSize );
				renderer.setRenderTarget( this._cache );
				this._cacheQuad.render( renderer );

			}

			renderer.setRenderTarget( this._accumulation );
			renderer.clear();

			this._directLights.value = false;

		}

		renderer.setRenderTarget( this._accumulation );

		for ( let i = 0; i < samples; i ++ ) {

			if ( this._floatSums === false && this.samples >= HALF_FLOAT_SAMPLES ) {

				warnOnce( `LightMapper: Half float sums are limited to ${ HALF_FLOAT_SAMPLES } samples, further samples are ignored. Use a renderer with the 'float32-blendable' feature for more.` );
				break;

			}

			this._renderSample( this.samples, this.size );
			this.samples ++;

		}

		if ( this._guides !== null ) this._renderGuides( first, this.samples );

		renderer.setRenderTarget( this._renderTarget );
		this._quad.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * Measures the noise of the light map, see {@link LightMapper#noise}. The readback waits for the GPU.
	 *
	 * @private
	 * @async
	 * @return {Promise<number>} The noise, `Infinity` with less than two samples or without variance.
	 */
	async _computeNoise() {

		if ( this.samples < 2 || this._noiseTarget === null ) return Infinity;
		const renderer = this.renderer;
		const target = this._noiseTarget;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderer.setRenderTarget( target );
		this._noiseQuad.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

		const sums = await renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height );

		let variance = 0, luminance = 0, count = 0;

		for ( let i = 0; i < sums.length; i += 4 ) {

			variance += sums[ i ];
			luminance += sums[ i + 1 ];
			count += sums[ i + 2 ];

		}

		return luminance > 0 ? Math.sqrt( variance / count ) / ( luminance / count ) : 0;

	}

	/**
	 * Frees all internal resources.
	 */
	dispose() {

		this._disposed = true;
		this._accumulation.dispose();
		this._cacheAccumulation.dispose();
		this._cache.dispose();
		this._cacheQuad.material.dispose();
		this._renderTarget.dispose();
		this._frontMaterial.dispose();
		this._backMaterial.dispose();
		this._quad.material.dispose();
		this._bvh.dispose();
		this._geometry.dispose();

		for ( const buffer of [ this._triangles, this._materials, this._lights, this._emitters, this._sky ] ) buffer?.value.dispose();

		if ( this._noiseTarget !== null ) {

			this._noiseTarget.dispose();
			this._noiseQuad.material.dispose();

		}

		if ( this._guides !== null ) {

			this._guides.dispose();
			for ( const material of this._guideMaterials ) material.dispose();

			// the guide proxies share the attributes of the meshes, only their chart attributes are freed.
			// The materials go first, with them the render objects that would free all attributes they used

			for ( const proxy of this._guideScene.children ) {

				const geometry = proxy.geometry;

				for ( const name of Object.keys( geometry.attributes ) ) {

					if ( name !== 'lightMapChart' ) geometry.deleteAttribute( name );

				}

				geometry.setIndex( null );
				geometry.dispose();

			}

		}

	}

	/**
	 * Renders one sample into the accumulation.
	 *
	 * @private
	 * @param {number} index - The index of the sample, for its jitter and weight.
	 * @param {number} size - The size of the render target.
	 */
	_renderSample( index, size ) {

		this._weight.value = this._sampleWeight( index );
		this._jitter.value.set( halton( index + 1, 2 ) - 0.5, halton( index + 1, 3 ) - 0.5 ).multiplyScalar( 2 / size );

		this.renderer.render( this._scene, this._camera );

	}

	/**
	 * Returns the weight of a sample. Similar samples added to a half float sum round in the same
	 * direction, so their weights are spread over the rounding step of the sum, and scaled down so the
	 * sums stay below the largest half float. Float sums weigh all samples the same.
	 *
	 * @private
	 * @param {number} index - The index of the sample.
	 * @return {number} The weight.
	 */
	_sampleWeight( index ) {

		if ( this._floatSums ) return 1;

		return ( 1 + ( 2 * halton( index + 1, 5 ) - 1 ) * Math.min( index / 2048, 1 ) ) * HALF_FLOAT_WEIGHT;

	}

	/**
	 * Creates the passes that normalize the accumulated samples and fill the chart padding, estimate the
	 * variance of each texel and sum the noise.
	 *
	 * @private
	 * @param {boolean} accumulateMoments - Whether the variance is estimated.
	 */
	_createResolve( accumulateMoments ) {

		const size = this.size;
		const moments = accumulateMoments ? this._accumulation.textures[ 1 ] : null;
		const maxCoord = ivec2( size - 1 );

		const resolve = ( accumulation, maxCoord ) => Fn( () => {

			const coord = ivec2( screenCoordinate.xy );
			const center = textureLoad( accumulation, coord ).toVar();
			const covered = center.a.greaterThan( 0 ).toVar();
			const sum = vec4( 0 ).toVar();

			If( center.a.equal( 0 ), () => {

				Loop( { start: - 2, end: 2, condition: '<=', name: 'x' }, { start: - 2, end: 2, condition: '<=', name: 'y' }, ( { x, y } ) => {

					const value = textureLoad( accumulation, coord.add( ivec2( x, y ) ).clamp( ivec2( 0 ), maxCoord ) );

					If( value.a.greaterThan( 0 ), () => {

						sum.addAssign( vec4( value.rgb.div( value.a ), 1 ) );

					} );

				} );

				center.assign( sum );

			} );

			// the coverage in alpha: the filled padding is not covered

			return vec4( center.rgb.div( center.a.max( 1e-4 ) ), covered.select( float( 1 ), float( 0 ) ) );

		} )();

		// the variance of the samples over their count is the variance of their mean

		const estimateVariance = Fn( () => {

			const coord = ivec2( screenCoordinate.xy );
			const count = textureLoad( accumulation, coord ).a;
			const moment = textureLoad( moments, coord ).rg.div( count.max( 1 ) );
			const variance = moment.y.sub( moment.x.pow2() ).max( 0 ).div( count.sub( 1 ).max( 1 ) );

			return count.greaterThan( 0 ).select( variance, - 1 );

		} );

		const resolveMaterial = new NodeMaterial();
		const accumulation = this._accumulation.texture;
		const lightMap = resolve( accumulation, maxCoord );
		resolveMaterial.fragmentNode = moments !== null ? mrt( { output: lightMap, variance: estimateVariance() } ) : lightMap;

		this._quad = new QuadMesh( resolveMaterial );
		this._quad.name = 'Light Map / Resolve';

		const cacheMaterial = new NodeMaterial();
		cacheMaterial.fragmentNode = resolve( this._cacheAccumulation.texture, ivec2( this._cache.width - 1 ) );

		this._cacheQuad = new QuadMesh( cacheMaterial );
		this._cacheQuad.name = 'Light Map / Resolve Cache';

		this._noiseTarget = null;
		this._noiseQuad = null;

		if ( accumulateMoments === false ) return;

		// each texel of a small target sums the variance, the luminance and the count of a block of covered texels

		const block = Math.ceil( size / NOISE_SIZE );
		const noiseSize = Math.ceil( size / block );
		const color = this._renderTarget.textures[ 0 ];
		const variance = this._renderTarget.textures[ 1 ];

		const sumNoise = Fn( () => {

			const origin = ivec2( screenCoordinate.xy ).mul( block );
			const sum = vec3( 0 ).toVar();

			Loop( { start: 0, end: block, name: 'x' }, { start: 0, end: block, name: 'y' }, ( { x, y } ) => {

				const coord = origin.add( ivec2( x, y ) );
				const value = textureLoad( variance, coord.min( maxCoord ) ).r;

				If( value.greaterThanEqual( 0 ).and( coord.x.lessThan( size ) ).and( coord.y.lessThan( size ) ), () => {

					sum.addAssign( vec3( value, luminance( textureLoad( color, coord ).rgb ), 1 ) );

				} );

			} );

			return vec4( sum, 1 );

		} );

		const noiseMaterial = new NodeMaterial();
		noiseMaterial.fragmentNode = sumNoise();

		this._noiseTarget = new RenderTarget( noiseSize, noiseSize, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } );
		this._noiseQuad = new QuadMesh( noiseMaterial );
		this._noiseQuad.name = 'Light Map / Noise';

	}

	/**
	 * Adds the proxies of a light-mapped mesh that rasterize it in UV space.
	 *
	 * @private
	 * @param {Mesh} object - The mesh.
	 */
	_addMesh( object ) {

		const proxy = ( geometry, front, back ) => {

			const pick = material => material.side === BackSide ? back : front;
			const mesh = new Mesh( geometry, Array.isArray( object.material ) ? object.material.map( pick ) : pick( object.material ) );
			mesh.matrixAutoUpdate = false;
			mesh.frustumCulled = false;
			mesh.matrix.copy( object.matrixWorld );
			return mesh;

		};

		this._scene.add( proxy( object.geometry, this._frontMaterial, this._backMaterial ) );

		if ( this._guides === null ) return;

		// the guides also carry the chart of each texel

		const source = object.geometry;
		const geometry = new BufferGeometry();

		for ( const name of [ 'position', 'normal', 'uv1' ] ) {

			if ( source.attributes[ name ] !== undefined ) geometry.setAttribute( name, source.attributes[ name ] );

		}

		geometry.setIndex( source.index );
		geometry.setDrawRange( source.drawRange.start, source.drawRange.count );
		for ( const group of source.groups ) geometry.addGroup( group.start, group.count, group.materialIndex );

		const chart = computeCharts( source );
		for ( let i = 0; i < chart.array.length; i ++ ) chart.array[ i ] += this._charts;
		this._charts += chart.count;
		geometry.setAttribute( 'lightMapChart', new BufferAttribute( chart.array, 1 ) );

		this._guideScene.add( proxy( geometry, ...this._guideMaterials ) );

	}

	/**
	 * Rasterizes the world-space positions, normals and chart indices into the guides with the jitters of a
	 * range of samples, so that they cover the texels that the samples cover. The texel centers come last.
	 *
	 * @private
	 * @param {number} start - The first sample, 0 clears the guides.
	 * @param {number} end - The sample after the last one.
	 */
	_renderGuides( start, end ) {

		const renderer = this.renderer;

		renderer.setRenderTarget( this._guides );

		if ( start === 0 ) renderer.clear();

		for ( let i = start; i <= end; i ++ ) {

			if ( i < end ) this._jitter.value.set( halton( i + 1, 2 ) - 0.5, halton( i + 1, 3 ) - 0.5 ).multiplyScalar( 2 / this.size );
			else this._jitter.value.set( 0, 0 );

			renderer.render( this._guideScene, this._camera );

		}

	}

	/**
	 * Creates a material that rasterizes meshes in UV space and accumulates the gathered irradiance.
	 *
	 * @private
	 * @param {boolean} flipNormal - Whether to flip the normal, for back-sided meshes.
	 * @return {NodeMaterial} The material.
	 */
	_createBakeMaterial( flipNormal ) {

		const material = new NodeMaterial();
		material.side = DoubleSide;
		material.depthTest = false;
		material.depthWrite = false;

		// additive blending, the sample count, the sum of the sample weights, accumulates in alpha

		material.blending = CustomBlending;
		material.blendSrc = OneFactor;
		material.blendDst = OneFactor;

		material.vertexNode = vec4( uv( 1 ).flipY().mul( 2 ).sub( 1 ).add( this._jitter ), 0, 1 );

		const normal = flipNormal ? normalWorldGeometry.negate() : normalWorldGeometry;
		const value = vec4( this._gather( positionWorld, normal ), 1 ).mul( this._weight );

		// for the variance, the luminance of each sample and its square accumulate in the second target

		material.fragmentNode = this._accumulation.textures.length > 1 ? mrt( { output: value, moment: vec2( luminance( value.rgb ), luminance( value.rgb ).pow2() ) } ) : value;

		return material;

	}

	/**
	 * Creates the material that rasterizes the guides in UV space.
	 *
	 * @private
	 * @param {boolean} flipNormal - Whether to flip the normal, for back-sided meshes.
	 * @return {NodeMaterial} The material.
	 */
	_createGuideMaterial( flipNormal ) {

		const material = new NodeMaterial();
		material.side = DoubleSide;
		material.depthTest = false;
		material.depthWrite = false;
		material.blending = NoBlending;

		material.vertexNode = vec4( uv( 1 ).flipY().mul( 2 ).sub( 1 ).add( this._jitter ), 0, 1 );

		const normal = flipNormal ? normalWorldGeometry.negate() : normalWorldGeometry;
		const chart = round( attribute( 'lightMapChart', 'float' ) ).add( 1 );

		material.fragmentNode = mrt( { position: vec4( positionWorld, chart ), normal: vec4( normal.normalize(), 1 ) } );

		return material;

	}

	/**
	 * Merges the visible meshes into one world space geometry, builds its BVH and stores the
	 * materials, emissive triangles and lights.
	 *
	 * @private
	 * @param {Scene} scene - The scene.
	 * @return {Array<Mesh>} The light-mapped meshes.
	 */
	_collect( scene ) {

		scene.updateMatrixWorld();

		// a background texture is the sky, oriented like the rendered background

		const background = scene.background;

		if ( background !== null && ( background.isCubeTexture === true || background.mapping === EquirectangularReflectionMapping || background.mapping === EquirectangularRefractionMapping ) ) {

			this._environment = background;
			this._environmentIntensity.value = scene.backgroundIntensity;
			this._environmentInverseRotation.value.makeRotationFromEuler( scene.backgroundRotation );
			this._environmentRotation.value.copy( this._environmentInverseRotation.value ).transpose();

		} else {

			this._environment = null;

		}

		const positions = [];
		const uvs = [];
		const triangles = [];
		const materials = [];
		const lights = [];
		const emitters = [];
		const entries = new Map();
		const meshes = [];

		// one entry per material and light map availability: the diffuse color and front side visibility,
		// then the emitted radiance and back side visibility. Without light map UVs the color is zero, since
		// the surface can not sample the cached bounces

		const getEntry = ( material, hasLightMapUV ) => {

			const key = material.uuid + hasLightMapUV;

			if ( entries.has( key ) === false ) {

				const color = new Color( 0, 0, 0 );
				const emission = new Color( 0, 0, 0 );

				if ( material.isMeshBasicMaterial === true ) {

					// unlit surfaces emit their color

					if ( material.color !== undefined ) emission.copy( material.color );

				} else {

					// metals have no diffuse color

					if ( material.color !== undefined && hasLightMapUV ) color.copy( material.color ).multiplyScalar( 1 - ( material.metalness ?? 0 ) );
					if ( material.emissive !== undefined ) emission.copy( material.emissive ).multiplyScalar( material.emissiveIntensity ?? 1 );

				}

				const front = material.side !== BackSide ? 1 : 0;
				const back = material.side !== FrontSide ? 1 : 0;

				entries.set( key, { index: entries.size, emission, side: material.side } );
				materials.push( color.r, color.g, color.b, front, emission.r, emission.g, emission.b, back );

			}

			return entries.get( key );

		};

		scene.traverseVisible( ( object ) => {

			// directional, point and spot lights: the direction to the light or its position and the type,
			// the color times the intensity, the cutoff distance, decay and cone of point and spot lights,
			// and the axis of spot lights

			if ( object.isDirectionalLight === true || object.isPointLight === true || object.isSpotLight === true ) {

				const color = _color.copy( object.color ).multiplyScalar( object.intensity );

				_a.setFromMatrixPosition( object.matrixWorld );

				if ( object.isDirectionalLight === true ) {

					object.target.updateWorldMatrix( true, false );
					_a.sub( _b.setFromMatrixPosition( object.target.matrixWorld ) ).normalize();
					lights.push( _a.x, _a.y, _a.z, 0, color.r, color.g, color.b, 0, 0, 0, 0, 0, 0, 0, 0, 0 );

				} else if ( object.isPointLight === true ) {

					lights.push( _a.x, _a.y, _a.z, 1, color.r, color.g, color.b, 0, object.distance, object.decay, 0, 0, 0, 0, 0, 0 );

				} else {

					// the cone and penumbra like SpotLightNode

					object.target.updateWorldMatrix( true, false );
					_b.setFromMatrixPosition( object.target.matrixWorld ).subVectors( _a, _b ).normalize();
					lights.push( _a.x, _a.y, _a.z, 2, color.r, color.g, color.b, 0, object.distance, object.decay, Math.cos( object.angle ), Math.cos( object.angle * ( 1 - object.penumbra ) ), _b.x, _b.y, _b.z, 0 );

				}

			}

			if ( object.isMesh !== true || object.isSkinnedMesh === true || object.isInstancedMesh === true || object.isBatchedMesh === true ) return;

			const geometry = object.geometry;
			const position = geometry.getAttribute( 'position' );
			const uv1 = geometry.getAttribute( 'uv1' );
			const index = geometry.getIndex();

			if ( uv1 !== undefined ) meshes.push( object );

			// mirrored transforms flip the winding of the world space triangles

			const order = object.matrixWorld.determinant() < 0 ? [ 0, 2, 1 ] : [ 0, 1, 2 ];

			const count = index !== null ? index.count : position.count;
			const drawStart = Math.max( 0, geometry.drawRange.start );
			const drawEnd = Math.min( count, geometry.drawRange.start + geometry.drawRange.count );
			// geometry groups only apply to material arrays

			const groups = Array.isArray( object.material ) ? geometry.groups : [ { start: 0, count: Infinity, materialIndex: 0 } ];

			for ( const group of groups ) {

				const material = Array.isArray( object.material ) ? object.material[ group.materialIndex ] : object.material;

				if ( material === undefined || material.visible === false ) continue;

				const entry = getEntry( material, uv1 !== undefined );
				const emissive = entry.emission.r + entry.emission.g + entry.emission.b > 0;

				const start = Math.max( drawStart, group.start );
				const end = Math.min( drawEnd, group.start + group.count );

				for ( let i = start; i + 2 < end; i += 3 ) {

					for ( const v of order ) {

						const vertex = index !== null ? index.getX( i + v ) : i + v;

						_a.fromBufferAttribute( position, vertex ).applyMatrix4( object.matrixWorld );
						positions.push( _a.x, _a.y, _a.z );
						uvs.push( uv1 !== undefined ? uv1.getX( vertex ) : 0, uv1 !== undefined ? uv1.getY( vertex ) : 0 );

					}

					triangles.push( entry.index );

					// emissive triangles are sampled with shadow rays

					if ( emissive ) {

						const p = positions.length - 9;

						_a.fromArray( positions, p );
						_b.fromArray( positions, p + 3 ).sub( _a );
						_c.fromArray( positions, p + 6 ).sub( _a );

						const area = _normal.crossVectors( _b, _c ).length() / 2;

						if ( area > 0 ) emitters.push( { a: _a.clone(), e1: _b.clone(), e2: _c.clone(), area, emission: entry.emission, side: entry.side } );

					}

				}

			}

		} );

		// the triangles are not shared, so each one carries its light map UVs

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( positions ), 3 ) );
		geometry.setAttribute( 'uv1', new BufferAttribute( new Float32Array( uvs ), 2 ) );
		geometry.setIndex( new BufferAttribute( new Uint32Array( positions.length / 3 ).map( ( value, i ) => i ), 1 ) );

		const bvh = new BVHComputeData( geometry, { attributes: { position: 'vec4f', uv1: 'vec2f' } } );
		bvh.update();

		// the material of each triangle. The BVH sorts the triangles of its index but the vertices keep
		// their order, so the first vertex of a hit gives its triangle

		const triangleMaterials = new Uint32Array( Math.max( triangles.length, 1 ) );
		triangleMaterials.set( triangles );

		this._geometry = geometry;
		this._bvh = bvh;
		this._triangles = storage( new StorageBufferAttribute( triangleMaterials, 1 ), 'uint' ).toReadOnly();
		this._materials = vec4Storage( materials );
		this._lights = vec4Storage( lights );
		this._lightCount = lights.length / ( LIGHT_STRIDE * 4 );
		this._emitters = vec4Storage( createEmitters( emitters ) );
		this._emitterCount = emitters.length;

		return meshes;

	}

	/**
	 * Builds the table that samples the sky by the power of its latitude-longitude cells, measured on
	 * the GPU from the radiance that the rays see. So any equirectangular or cube texture works, also
	 * without data on the CPU, like the textures of TextureLoader and CubeTextureLoader, and render
	 * targets. A cell stores its power and the sum of the powers of its row up to it. Then an item per
	 * row stores the power of the row, the sum of the powers of the rows up to it, and the factor that
	 * turns the power of a cell of the row into its density over the solid angle.
	 *
	 * @private
	 */
	_createSky() {

		const renderer = this.renderer;

		const environment = this._environment;

		if ( environment === null ) return;

		const attribute = new StorageBufferAttribute( new Float32Array( ( SKY_CELLS + SKY_ROWS ) * 4 ), 4 );
		const table = storage( attribute, 'vec4' );

		// the power of a cell is its mean luminance times its solid angle, from a grid of directions that
		// are distributed over the solid angle like the shadow rays, see _gather()

		const target = new RenderTarget( SKY_COLUMNS, SKY_ROWS, { type: FloatType, depthBuffer: false } );
		const material = new NodeMaterial();

		material.fragmentNode = Fn( () => {

			const cell = vec2( uvec2( screenCoordinate.xy ) ).toVar();
			const lower = sin( cell.y.div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ).toVar();
			const upper = sin( cell.y.add( 1 ).div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ).toVar();
			const sum = float( 0 ).toVar();

			Loop( SKY_GRID, SKY_GRID, ( { i, j } ) => {

				const phi = cell.x.add( float( i ).add( 0.5 ).div( SKY_GRID ) ).div( SKY_COLUMNS ).sub( 0.5 ).mul( 2 * Math.PI ).toVar();
				const z = mix( lower, upper, float( j ).add( 0.5 ).div( SKY_GRID ) ).toVar();
				const r = sqrt( z.mul( z ).oneMinus().max( 0 ) );

				sum.addAssign( luminance( pmremTexture( environment, vec3( r.mul( cos( phi ) ), z, r.mul( sin( phi ) ) ), float( 0 ) ).rgb ) );

			} );

			return vec4( sum.mul( upper.sub( lower ).mul( 2 * Math.PI / ( SKY_COLUMNS * SKY_GRID * SKY_GRID ) ) ), 0, 0, 1 );

		} )();

		const quad = new QuadMesh( material );
		quad.name = 'Light Map / Sky / Sample';

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		renderer.setRenderTarget( target );
		quad.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

		// the sums of the powers along the rows, then over the rows. Invalid and infinite powers count as none

		const sumRows = Fn( () => {

			const row = instanceIndex;
			const sum = float( 0 ).toVar();

			Loop( SKY_COLUMNS, ( { i } ) => {

				const power = textureLoad( target.texture, uvec2( i, row ) ).x.toVar();
				const value = select( power.greaterThan( 0 ).and( power.lessThan( 1e30 ) ), power, float( 0 ) ).toVar();

				sum.addAssign( value );
				table.element( row.mul( SKY_COLUMNS ).add( uint( i ) ) ).assign( vec4( value, sum, 0, 0 ) );

			} );

			table.element( row.add( SKY_CELLS ) ).assign( vec4( sum, 0, 0, 0 ) );

		} )().compute( SKY_ROWS ).setName( 'Light Map / Sky / Sum Rows' );

		const sumSky = Fn( () => {

			const total = float( 0 ).toVar();

			Loop( SKY_ROWS, ( { i } ) => {

				const item = table.element( uint( i ).add( SKY_CELLS ) );

				total.addAssign( item.x );
				item.assign( vec4( item.x, total, 0, 0 ) );

			} );

			// the density of a cell is its share of the total power over its solid angle

			Loop( SKY_ROWS, ( { i } ) => {

				const item = table.element( uint( i ).add( SKY_CELLS ) );
				const row = float( i );
				const solidAngle = sin( row.add( 1 ).div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ).sub( sin( row.div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ) ).mul( 2 * Math.PI / SKY_COLUMNS );

				item.assign( vec4( item.xy, select( total.greaterThan( 0 ), float( 1 ).div( total.mul( solidAngle ) ), float( 0 ) ), 0 ) );

			} );

		} )().compute( 1 ).setName( 'Light Map / Sky / Sum Irradiance' );

		const sumSkyNodes = [ sumRows, sumSky ];
		sumSkyNodes.name = 'Light Map / Sky / Build Distribution';
		renderer.compute( sumSkyNodes );

		sumRows.dispose();
		sumSky.dispose();
		material.dispose();
		target.dispose();

		this._sky = storage( attribute, 'vec4' ).toReadOnly();

	}

	/**
	 * Creates the functions that trace rays through the BVH.
	 *
	 * @private
	 */
	_createTrace() {

		const { raycastFirstHit, raycastAnyHit, sampleTrianglePoint } = this._bvh.fns;

		// traces a ray and returns the barycentric coordinates of the closest hit and its triangle plus
		// one, negated for back faces, or zeros if nothing is hit

		this._trace = wgslTagFn/* wgsl */`
			// fn
			fn rayTracedRadiosityTrace( origin: vec3f, direction: vec3f ) -> vec3f {

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = 0.0;

				var hit: ${ rayIntersectionResultStruct };
				${ raycastFirstHit }( ray, &hit );

				if ( ! hit.didHit ) {

					return vec3f( 0.0 );

				}

				return vec3f( hit.barycoord.yz, hit.side * ( f32( hit.indices.x / 3u ) + 1.0 ) );

			}
		`;

		// the light map UV of a hit

		this._surface = wgslTagFn/* wgsl */`
			// fn
			fn rayTracedRadiositySurface( hit: vec3f ) -> vec2f {

				let vertex = ( u32( abs( hit.z ) ) - 1u ) * 3u;

				return ${ sampleTrianglePoint }( vec3f( 1.0 - hit.x - hit.y, hit.xy ), vec3u( vertex, vertex + 1u, vertex + 2u ) ).uv1;

			}
		`;

		// shadow rays only need any blocker, not the closest hit; zero distance means unbounded

		this._visibility = wgslTagFn/* wgsl */`
			// fn
			fn rayTracedRadiosityVisibility( origin: vec3f, direction: vec3f, maxDist: f32 ) -> f32 {

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = maxDist;

				return select( 1.0, 0.0, ${ raycastAnyHit }( ray ) );

			}
		`;

	}

	/**
	 * Returns the irradiance gathered with rays at a world-space position and normal.
	 *
	 * @private
	 * @param {Node<vec3>} positionNode - The world-space position.
	 * @param {Node<vec3>} normalNode - The world-space normal.
	 * @return {Node<vec3>} The irradiance.
	 */
	_gather( positionNode, normalNode ) {

		return Fn( () => {

			const rays = this._raysNode;
			const trace = this._trace;
			const visibility = this._visibility;
			const materials = this._materials;
			const triangles = this._triangles;
			const lights = this._lights;
			const emitters = this._emitters;
			const emitterCount = this._emitterCount;
			const cache = texture( this._cache.texture );
			const environment = this._environment;
			const sky = this._sky;

			// the sky radiance in a world direction, times pi, and the density of sampling it by the sky table

			const skyRadiance = ( direction ) => pmremTexture( environment, this._environmentRotation.mul( direction ), float( 0 ) ).rgb.mul( this._environmentIntensity.mul( Math.PI ) );

			const skyDensity = ( direction ) => {

				const local = this._environmentRotation.mul( direction ).xyz.toVar();
				const column = int( atan( local.z, local.x ).div( 2 * Math.PI ).add( 0.5 ).mul( SKY_COLUMNS ) ).clamp( 0, SKY_COLUMNS - 1 );
				const row = int( asin( local.y.clamp( - 1, 1 ) ).div( Math.PI ).add( 0.5 ).mul( SKY_ROWS ) ).clamp( 0, SKY_ROWS - 1 );

				return sky.element( row.mul( SKY_COLUMNS ).add( column ) ).x.mul( sky.element( row.add( SKY_CELLS ) ).z );

			};

			// the first of the items of the sky table from an offset whose sum of powers exceeds a target, by
			// a binary search of a power of two items

			const searchSky = ( offset, count, target ) => {

				const low = int( 0 ).toVar();
				const high = int( count - 1 ).toVar();

				Loop( Math.log2( count ), () => {

					const middle = low.add( high ).shiftRight( 1 ).toVar();

					If( sky.element( middle.add( offset ) ).y.greaterThan( target ), () => {

						high.assign( middle );

					} ).Else( () => {

						low.assign( middle.add( 1 ) );

					} );

				} );

				return low;

			};

			// power heuristic of two strategies with one sample each

			const misWeight = ( density, otherDensity ) => density.mul( density ).div( density.mul( density ).add( otherDensity.mul( otherDensity ) ).max( 1e-20 ) );

			const position = positionNode.toVar();

			// a degenerate normal would poison the light map with NaNs

			const normalLength = length( normalNode ).toVar();
			const normal = select( normalLength.greaterThan( 1e-8 ), normalNode.div( normalLength ), vec3( 0, 1, 0 ) ).toVar();

			// rays start above the receiving face and must leave it, otherwise they would hit the face
			// itself or the inside of a curved surface

			const face = cross( dFdx( position ), dFdy( position ) ).toVar();
			const faceLength = length( face ).toVar();
			const faceNormal = select( faceLength.greaterThan( 1e-12 ), face.div( faceLength ), normal ).toVar();
			faceNormal.assign( select( dot( faceNormal, normal ).lessThan( 0 ), faceNormal.negate(), faceNormal ) );

			const origin = position.add( faceNormal.mul( this._biasNode ) ).toVar();

			const [ tangent, bitangent ] = orthonormalBasis( normal );

			// the low-discrepancy sequences continue over the samples, with one of nine random offsets per
			// pixel, which decorrelates neighbouring pixels but keeps the rays of a workgroup coherent

			const pixel = uvec2( screenCoordinate.xy );
			const seed = uint( hash( pixel.x.add( pixel.y.mul( 65536 ) ) ).mul( 9 ) ).min( 8 ).mul( 8 ).toVar();
			const offset = vec2( hash( seed ), hash( seed.add( 1 ) ) ).toVar();
			const emitterOffset = vec3( hash( seed.add( 2 ) ), hash( seed.add( 3 ) ), hash( seed.add( 4 ) ) ).toVar();
			const skyOffset = vec3( hash( seed.add( 5 ) ), hash( seed.add( 6 ) ), hash( seed.add( 7 ) ) ).toVar();

			const gathered = vec3( 0 ).toVar();

			Loop( { start: uint( 0 ), end: rays, type: 'uint', condition: '<' }, ( { i } ) => {

				const n = this._firstRayNode.add( i ).toVar();

				// cosine-distributed gathering ray

				const u = fract( offset.add( vec2( float( n.mul( R2[ 0 ] ) ), float( n.mul( R2[ 1 ] ) ) ).mul( 2 ** - 32 ) ) ).toVar();
				const radius = sqrt( u.x );
				const phi = u.y.mul( 2 * Math.PI );
				const direction = tangent.mul( radius.mul( cos( phi ) ) ).add( bitangent.mul( radius.mul( sin( phi ) ) ) ).add( normal.mul( sqrt( u.x.oneMinus().max( 0 ) ) ) ).toVar();

				If( dot( direction, faceNormal ).greaterThan( 0 ), () => {

					const hit = trace( origin, direction ).toVar();

					const surface = If( hit.z.notEqual( 0 ), () => {

						// light leaving the visible sides of the hit surface, times pi: the bounce cache reflected by the
						// diffuse color. The emitted light is sampled with the shadow rays below

						const base = int( triangles.element( int( abs( hit.z ) ).sub( 1 ) ) ).mul( MATERIAL_STRIDE ).toVar();
						const front = materials.element( base ).toVar();
						const facing = select( hit.z.lessThan( 0 ), materials.element( base.add( 1 ) ).w, front.w );

						gathered.addAssign( front.rgb.mul( cache.sample( this._surface( hit ) ).level( 0 ).rgb ).mul( facing ) );

					} );

					// rays that leave the scene see the sky, weighted against sampling it with the shadow rays

					if ( environment !== null ) {

						surface.Else( () => {

							gathered.addAssign( skyRadiance( direction ).mul( misWeight( dot( normal, direction ).div( Math.PI ), skyDensity( direction ) ) ) );

						} );

					}

				} );

				// shadow ray to a random point on an emitter, picked by its power with a binary search of the
				// cumulative powers

				if ( emitterCount > 0 ) {

					const v = fract( emitterOffset.add( vec3( float( n.mul( R3[ 0 ] ) ), float( n.mul( R3[ 1 ] ) ), float( n.mul( R3[ 2 ] ) ) ).mul( 2 ** - 32 ) ) ).toVar();

					const low = int( 0 ).toVar();
					const high = int( emitterCount - 1 ).toVar();

					Loop( Math.ceil( Math.log2( emitterCount ) ), () => {

						const middle = low.add( high ).shiftRight( 1 ).toVar();

						If( emitters.element( middle.mul( EMITTER_STRIDE ) ).w.lessThan( v.x ), () => {

							low.assign( middle.add( 1 ) );

						} ).Else( () => {

							high.assign( middle );

						} );

					} );

					const base = low.mul( EMITTER_STRIDE ).toVar();
					const corner = emitters.element( base ).toVar();
					const edge1 = emitters.element( base.add( 1 ) ).toVar();
					const edge2 = emitters.element( base.add( 2 ) ).toVar();
					const emission = emitters.element( base.add( 3 ) ).toVar();

					const s = sqrt( v.y );
					const point = corner.xyz.add( edge1.xyz.mul( s.mul( v.z.oneMinus() ) ) ).add( edge2.xyz.mul( s.mul( v.z ) ) );
					const toLight = point.sub( origin ).toVar();
					const distanceSq = dot( toLight, toLight ).max( 1e-8 ).toVar();
					const distance = sqrt( distanceSq ).toVar();
					const direction = toLight.div( distance ).toVar();

					// the cosine at the emitter, by its emitting sides

					const cosLight = dot( normalize( cross( edge1.xyz, edge2.xyz ) ), direction ).negate().toVar();
					cosLight.assign( select( edge2.w.equal( 2 ), abs( cosLight ), select( edge2.w.equal( 1 ), cosLight.negate(), cosLight ) ) );

					const cosReceiver = dot( normal, direction ).toVar();

					If( cosReceiver.greaterThan( 0 ).and( cosLight.greaterThan( 0 ) ).and( dot( direction, faceNormal ).greaterThan( 0 ) ), () => {

						// keep sample contributions unclamped to avoid bias

						const scale = cosReceiver.mul( cosLight ).mul( edge1.w ).div( distanceSq ).div( emission.w );

						gathered.addAssign( emission.rgb.mul( scale ).mul( visibility( origin, direction, distance.mul( 0.999 ) ) ) );

					} );

				}

				// shadow ray to the sky, to a cell picked by its power, first its row and then its column by the
				// sums of the powers, and a uniformly distributed direction in the cell

				if ( sky !== null ) {

					const v = fract( skyOffset.add( vec3( float( n.mul( R3[ 0 ] ) ), float( n.mul( R3[ 1 ] ) ), float( n.mul( R3[ 2 ] ) ) ).mul( 2 ** - 32 ) ) ).toVar();

					const target = v.x.mul( sky.element( SKY_CELLS + SKY_ROWS - 1 ).y ).toVar();
					const rowIndex = searchSky( SKY_CELLS, SKY_ROWS, target ).toVar();
					const rowItem = sky.element( rowIndex.add( SKY_CELLS ) ).toVar();

					target.subAssign( rowItem.y.sub( rowItem.x ) );

					const columnIndex = searchSky( rowIndex.mul( SKY_COLUMNS ), SKY_COLUMNS, target ).toVar();
					const density = sky.element( rowIndex.mul( SKY_COLUMNS ).add( columnIndex ) ).x.mul( rowItem.z ).toVar();

					const column = float( columnIndex );
					const row = float( rowIndex );
					const phi = column.add( v.y ).div( SKY_COLUMNS ).sub( 0.5 ).mul( 2 * Math.PI ).toVar();
					const z = mix( sin( row.div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ), sin( row.add( 1 ).div( SKY_ROWS ).sub( 0.5 ).mul( Math.PI ) ), v.z ).toVar();
					const r = sqrt( z.mul( z ).oneMinus().max( 0 ) );
					const direction = normalize( this._environmentInverseRotation.mul( vec3( r.mul( cos( phi ) ), z, r.mul( sin( phi ) ) ) ).xyz ).toVar();
					const cosReceiver = dot( normal, direction ).toVar();

					If( cosReceiver.greaterThan( 0 ).and( density.greaterThan( 0 ) ).and( dot( direction, faceNormal ).greaterThan( 0 ) ), () => {

						const weight = misWeight( density, cosReceiver.div( Math.PI ) );

						gathered.addAssign( skyRadiance( direction ).mul( cosReceiver.mul( weight ).mul( visibility( origin, direction, float( 0 ) ) ).div( density.mul( Math.PI ) ) ) );

					} );

				}

			} );

			const irradiance = gathered.div( float( rays ) ).toVar();

			// direct light of the directional, point and spot lights with a shadow ray to each one, only for the
			// bounce cache: the materials add it at runtime. The distance attenuation of point and spot lights,
			// see getDistanceAttenuation(), and the cone of spot lights, see SpotLightNode

			if ( this._lightCount > 0 ) If( this._directLights, () => {

				Loop( this._lightCount, ( { i } ) => {

					const location = lights.element( i.mul( LIGHT_STRIDE ) ).toVar();
					const color = lights.element( i.mul( LIGHT_STRIDE ).add( 1 ) ).toVar();
					const falloff = lights.element( i.mul( LIGHT_STRIDE ).add( 2 ) ).toVar();
					const axis = lights.element( i.mul( LIGHT_STRIDE ).add( 3 ) ).toVar();

					const isLocal = location.w.greaterThan( 0.5 );
					const toLight = select( isLocal, location.xyz.sub( origin ), location.xyz ).toVar();
					const distance = select( isLocal, length( toLight ), float( 0 ) ).toVar();
					const direction = select( isLocal, toLight.div( distance.max( 1e-8 ) ), toLight ).toVar();
					const cosReceiver = dot( normal, direction ).toVar();

					If( cosReceiver.greaterThan( 0 ).and( dot( direction, faceNormal ).greaterThan( 0 ) ), () => {

						const cutoff = select( falloff.x.greaterThan( 0 ), distance.div( falloff.x.max( 1e-8 ) ).pow( 4 ).oneMinus().clamp( 0, 1 ).pow2(), float( 1 ) );
						const spot = select( location.w.greaterThan( 1.5 ), smoothstep( falloff.z, falloff.w, dot( direction, axis.xyz ) ), float( 1 ) );
						const attenuation = select( isLocal, cutoff.mul( spot ).div( distance.pow( falloff.y ).max( 0.01 ) ), float( 1 ) );
						const light = color.rgb.mul( cosReceiver.mul( attenuation ) ).toVar();

						If( dot( light, vec3( 1 ) ).greaterThan( 0 ), () => {

							// the shadow ray ends just before point and spot lights, it is unbounded towards directional lights

							const reach = select( isLocal, distance.mul( 0.999 ).max( 1e-6 ), float( 0 ) );

							irradiance.addAssign( light.mul( visibility( origin, direction, reach ) ) );

						} );

					} );

				} );

			} );

			return irradiance;

		} )();

	}

}

/**
 * Finds the charts of a geometry: the sets of triangles that share light map vertices.
 *
 * @private
 * @param {BufferGeometry} geometry - A geometry with `uv1`.
 * @return {{array: Float32Array, count: number}} The chart index of each vertex and the number of charts.
 */
function computeCharts( geometry ) {

	const uv = geometry.getAttribute( 'uv1' );
	const index = geometry.getIndex();
	const parent = new Int32Array( uv.count );

	for ( let i = 0; i < parent.length; i ++ ) parent[ i ] = i;

	const find = ( i ) => {

		while ( parent[ i ] !== i ) i = parent[ i ] = parent[ parent[ i ] ];
		return i;

	};

	const union = ( a, b ) => {

		a = find( a );
		b = find( b );
		if ( a !== b ) parent[ Math.max( a, b ) ] = Math.min( a, b );

	};

	// vertices at the same light map position, and the vertices of each triangle

	const vertices = new Map();

	for ( let i = 0; i < uv.count; i ++ ) {

		const key = `${ uv.getX( i ) },${ uv.getY( i ) }`;
		const other = vertices.get( key );

		if ( other === undefined ) vertices.set( key, i );
		else union( i, other );

	}

	const count = index !== null ? index.count : uv.count;
	const vertex = ( i ) => index !== null ? index.getX( i ) : i;

	for ( let i = 0; i + 2 < count; i += 3 ) {

		union( vertex( i ), vertex( i + 1 ) );
		union( vertex( i ), vertex( i + 2 ) );

	}

	const array = new Float32Array( uv.count );
	const ids = new Map();

	for ( let i = 0; i < array.length; i ++ ) {

		const root = find( i );
		if ( ids.has( root ) === false ) ids.set( root, ids.size );
		array[ i ] = ids.get( root );

	}

	return { array, count: ids.size };

}

function halton( index, base ) {

	let result = 0;
	let f = 1;

	while ( index > 0 ) {

		f /= base;
		result += f * ( index % base );
		index = Math.floor( index / base );

	}

	return result;

}

/**
 * Packs the emissive triangles for sampling by their power: the corner and the cumulative share of
 * the power, the edges with the area and the emitting sides, and the emission with the share of the
 * power of the triangle.
 *
 * @private
 * @param {Array<Object>} emitters - The emissive triangles.
 * @return {Array<number>} The emitters, four vectors per triangle.
 */
function createEmitters( emitters ) {

	const powers = emitters.map( ( { area, emission, side } ) => area * ( 0.2126 * emission.r + 0.7152 * emission.g + 0.0722 * emission.b ) * ( side === DoubleSide ? 2 : 1 ) );
	const total = powers.reduce( ( sum, power ) => sum + power, 0 );
	const data = [];

	let cumulative = 0;

	for ( let i = 0; i < emitters.length; i ++ ) {

		const { a, e1, e2, area, emission, side } = emitters[ i ];

		cumulative += powers[ i ];

		data.push(
			a.x, a.y, a.z, i === emitters.length - 1 ? 1 : cumulative / total,
			e1.x, e1.y, e1.z, area,
			e2.x, e2.y, e2.z, side === DoubleSide ? 2 : ( side === BackSide ? 1 : 0 ),
			emission.r, emission.g, emission.b, powers[ i ] / total
		);

	}

	return data;

}

/**
 * Returns a tangent and bitangent around a unit vector, see "Building an Orthonormal Basis,
 * Revisited" (Duff et al., 2017).
 *
 * @private
 * @param {Node<vec3>} normal - The unit vector.
 * @return {Array<Node<vec3>>} The tangent and bitangent.
 */
function orthonormalBasis( normal ) {

	const signZ = select( normal.z.greaterThanEqual( 0 ), float( 1 ), float( - 1 ) );
	const a = float( - 1 ).div( signZ.add( normal.z ) );
	const b = normal.x.mul( normal.y ).mul( a );
	const tangent = vec3( normal.x.mul( normal.x ).mul( a ).mul( signZ ).add( 1 ), b.mul( signZ ), normal.x.mul( signZ ).negate() ).toVar();
	const bitangent = vec3( b, normal.y.mul( normal.y ).mul( a ).add( signZ ), normal.y.negate() ).toVar();

	return [ tangent, bitangent ];

}

/**
 * Creates a read-only storage buffer of vec4 values.
 *
 * @private
 * @param {Array<number>|Float32Array} data - The values, four per item.
 * @return {StorageBufferNode} The storage buffer.
 */
function vec4Storage( data ) {

	const array = new Float32Array( Math.max( data.length, 4 ) );
	array.set( data );

	return storage( new StorageBufferAttribute( array, 4 ), 'vec4' ).toReadOnly();

}

export { LightMapper };
