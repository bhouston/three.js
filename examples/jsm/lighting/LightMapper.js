import { BackSide, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, FloatType, HalfFloatType, Mesh, NearestFilter, NoBlending, NodeMaterial, OneFactor, OrthographicCamera, QuadMesh, RedFormat, RGFormat, RendererUtils, RenderTarget, Scene, Vector2, warnOnce } from 'three/webgpu';
import { Fn, If, Loop, attribute, float, ivec2, luminance, mrt, normalWorldGeometry, positionWorld, round, screenCoordinate, texture, textureLoad, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { halton } from '../math/Halton.js';
import { RayTracedScene } from './RayTracedScene.js';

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

let _rendererState;

/**
 * Bakes diffuse global illumination into a light map with ray traced radiosity, through a {@link RayTracedScene}.
 * Every sample rasterizes the light-mapped meshes in UV space and gathers rays from each texel. A ray that hits a
 * light-mapped surface reads the light leaving it from a small bounce cache, a lower resolution light map that
 * the bake solves iteratively first.
 *
 * The light-mapped meshes are the visible meshes with light map UVs in `uv1`, e.g. generated with
 * {@link unwrapUVs}. See {@link RayTracedScene} for how the rest of the scene is traced. Create a new light
 * mapper after changing the scene or the lighting.
 *
 * The light map stores linear diffuse irradiance in lux. The direct light of directional, point, spot and rect
 * area lights is left to the materials, but their bounces are baked, and so is the light of emissive surfaces and the sky.
 *
 * Samples accumulate in float precision with the 'float32-blendable' renderer feature. Without it, they
 * accumulate in half float precision with jittered weights, up to 1024 samples. Atlas charts need at least
 * three texels of padding; the resolve fills two texels around covered surfaces. The alpha of the light map
 * is its coverage, e.g. for {@link SeamStitchGenerator} and {@link GutterFillGenerator}. The variance and,
 * with the `guides` option, the surface of each texel are the inputs of a denoiser like {@link DenoiseNode}.
 *
 * ```js
 * const lightMapper = new LightMapper( renderer, scene, 1024, { noiseThreshold: 0.04, maxRaysPerTexel: 512 } );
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
	 * @param {number} [options.maxRaysPerTexel=512] - The most rays per texel that the bake casts.
	 * @param {boolean} [options.guides=false] - Whether to also rasterize the surface of each texel into {@link LightMapper#positionTexture} and {@link LightMapper#normalTexture}.
	 */
	constructor( renderer, scene, size, { rays = 8, bounces = 8, noiseThreshold = 0.04, maxRaysPerTexel = 512, guides = false } = {} ) {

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
		 * The number of bounces solved in the bounce cache.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.bounces = bounces;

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
		 * @default 512
		 */
		this.maxRaysPerTexel = maxRaysPerTexel;

		/**
		 * The noise of the light map: the root mean square of the standard errors of its texels, relative to their
		 * mean luminance, measured after each batch of the bake. It halves with four times the rays.
		 * Needs the 'float32-blendable' renderer feature, else the bake stops at `maxRaysPerTexel`.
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

		this._tracer = new RayTracedScene( renderer, scene, { rays } );
		this._directLights = uniform( false );
		this._run = null;
		this._disposed = false;

		this._createResolve( accumulateMoments );
		this._frontMaterial = this._createBakeMaterial( false );
		this._backMaterial = this._createBakeMaterial( true );
		this._guideMaterials = guides ? [ this._createGuideMaterial( false ), this._createGuideMaterial( true ) ] : null;

		for ( const mesh of this._tracer.meshes ) this._addMesh( mesh );

	}

	/**
	 * The number of rays cast per texel and sample.
	 *
	 * @type {number}
	 * @default 8
	 */
	get rays() {

		return this._tracer.rays;

	}

	set rays( value ) {

		this._tracer.rays = value;

	}

	/**
	 * World space distance that rays start above the receiving face, to avoid hitting it.
	 *
	 * @type {number}
	 * @default 0.001
	 */
	get bias() {

		return this._tracer.bias;

	}

	set bias( value ) {

		this._tracer.bias = value;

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
	 * `noiseThreshold` or it reaches `maxRaysPerTexel`. Another call continues the bake from its samples, and
	 * stops a running bake, whose promise then rejects with an `AbortError`.
	 *
	 * @async
	 * @param {Object} [options] - The options.
	 * @param {?function({samples: number, noise: number})} [options.onProgress=null] - Called after each batch of samples.
	 * @param {?AbortSignal} [options.signal=null] - Stops the bake, the promise then rejects with the reason of the signal.
	 * @return {Promise<{samples: number, noise: number}>} Resolves when the bake stops.
	 */
	async bake( { onProgress = null, signal = null } = {} ) {

		signal?.throwIfAborted();

		const run = this._run = {};

		try {

			await this._bake( run, onProgress, signal );

		} finally {

			if ( this._run === run ) this._run = null;

		}

		return { samples: this.samples, noise: this.noise };

	}

	/**
	 * Runs the bake, see {@link LightMapper#bake}.
	 *
	 * @private
	 * @async
	 * @param {Object} run - The token of this bake, replaced by a later bake.
	 * @param {?function({samples: number, noise: number})} onProgress - Called after each batch of samples.
	 * @param {?AbortSignal} signal - Stops the bake.
	 * @return {Promise} Resolves when the bake stops.
	 */
	async _bake( run, onProgress, signal ) {

		while ( this._disposed === false ) {

			const rays = this.samples * this.rays;

			if ( rays >= this.maxRaysPerTexel || ( rays >= MIN_RAYS && this.noise <= this.noiseThreshold ) ) break;

			const samples = this.samples;

			this._update( Math.min( BATCH_SAMPLES, Math.ceil( ( this.maxRaysPerTexel - rays ) / this.rays ) ) );

			// half float sums stop taking samples

			if ( this.samples === samples ) break;

			// the noise of the rays cast, the next batch is queued once the GPU has cast them

			const noise = await this._computeNoise();

			// a stopped bake leaves the noise to the bake that replaced it

			if ( signal?.aborted ) throw signal.reason;
			if ( this._run !== run ) throw new DOMException( 'The bake was superseded by another one.', 'AbortError' );
			if ( this._disposed ) break;

			this.noise = noise;
			onProgress?.( { samples: this.samples, noise } );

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
		this._tracer.dispose();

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
		const value = vec4( this._tracer.gather( positionWorld, normal, this._cache.texture, this._directLights ), 1 ).mul( this._weight );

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

export { LightMapper };
