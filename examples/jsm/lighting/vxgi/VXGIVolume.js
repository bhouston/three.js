import { Box3, ClampToEdgeWrapping, HalfFloatType, LinearFilter, MathUtils, RepeatWrapping, RGBAFormat, Storage3DTexture, UnsignedByteType, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, computeKernel, countOneBits, float, hash, instanceIndex, int, ivec3, mix, select, texture3D, textureStore, uint, uniform, vec3, vec4 } from 'three/tsl';

import { createConeTracer, gather, sampleClipmap } from './VXGIConeTracer.js';

const BOUNCE_CONE_COUNT = 8;

const _box = /*@__PURE__*/ new Box3();
const _vector4 = /*@__PURE__*/ new Vector4();

/**
 * Holds the voxel representation of a scene for {@link VXGINode}: the anisotropic opacity and
 * the radiance with cached bounces of the levels of a {@link VoxelClipmap}, filtered for cone tracing.
 *
 * The representation is a clipmap variant of the pre-filtered voxel hierarchy of Crassin et al. 2011
 * (nested levels around the camera instead of a sparse octree, which keeps cone samples to four texture fetches):
 * opacity stores visibility per major axis and is filtered directionally (volumetric integration
 * along the axis, averaging across it), radiance is stored opacity-premultiplied and indirect bounces
 * are cached in the volume via cone tracing. Where a level overlaps the next finer one, it is filtered
 * from the voxels of that level. Even and odd levels are stored in separate textures, so a level can be
 * read while the next one is written.
 *
 * The clipmap voxelizes the scene and lights its voxels. Only outgoing diffuse radiance is stored
 * (no incoming direction distribution for glossy cones).
 *
 * The bounces are either solved again when the light changes, or traced continuously: one bounce per frame
 * with a few cones per voxel is blended into the existing radiance, the temporal feedback of NVIDIA VXGI,
 * which converges to any number of bounces at a fixed cost per frame.
 *
 * References:
 * - {@link https://research.nvidia.com/publication/2011-09_interactive-indirect-illumination-using-voxel-cone-tracing}:
 *   Crassin et al., Interactive Indirect Illumination Using Voxel Cone Tracing, Pacific Graphics 2011.
 * - {@link https://on-demand.gputechconf.com/gtc/2014/presentations/S4552-rt-voxel-based-global-illumination-gpus.pdf}:
 *   Panteleev, Practical Real-Time Voxel-Based Global Illumination for Current GPUs, GTC 2014.
 *
 * Note: This class can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * @three_import import { VXGIVolume } from 'three/addons/lighting/vxgi/VXGIVolume.js';
 */
class VXGIVolume {

	/**
	 * Constructs a new volume.
	 *
	 * @param {VoxelClipmap} clipmap - The voxels of the scene, which the application updates.
	 */
	constructor( clipmap ) {

		/**
		 * The voxels of the scene.
		 *
		 * @type {VoxelClipmap}
		 * @readonly
		 */
		this.clipmap = clipmap;

		/**
		 * Number of cached indirect bounces stored in the volume. Should be in the range `[0, 2]`.
		 * Not used in continuous mode.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.bounces = 1;

		/**
		 * Whether to trace one bounce per frame and blend it into the existing radiance.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.continuous = false;

		/**
		 * Cones traced per occupied voxel in each bounce of the continuous mode. The directions
		 * rotate between bounces. A single cone also jitters its elevation.
		 *
		 * @type {UniformNode<uint>}
		 * @default 2
		 */
		this.continuousTracesPerBounce = uniform( 2, 'uint' );

		/**
		 * Weight of a new bounce when it is blended with the existing radiance in continuous mode.
		 * Lower values are smoother, higher values follow light changes faster.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.05
		 */
		this.continuousAccumulationFactor = uniform( 0.05 );

		/**
		 * The radiance of the exterior as a cube or an equirectangular texture, which the cones
		 * that leave the scene gather through their remaining transmittance.
		 *
		 * @type {?Texture}
		 * @default null
		 */
		this.environment = null;

		/**
		 * Multiplier for the environment radiance.
		 *
		 * @type {UniformNode<float>}
		 * @default 1
		 */
		this.environmentIntensity = uniform( 1 );

		/**
		 * Set to `true` to compute the cached bounces again in the next update. Not used in continuous mode.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.lightingNeedsUpdate = true;

		/**
		 * Maximum cone length in world units. `0` means unbounded.
		 *
		 * @type {UniformNode<float>}
		 * @default 0
		 */
		this.maxDistance = uniform( 0 );

		/**
		 * Step size relative to the voxel size of the sampled level.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.5
		 */
		this.stepScale = uniform( 0.5 );

		/**
		 * Aperture of the cones used for the cached bounces in degrees.
		 *
		 * @type {UniformNode<float>}
		 * @default 60
		 */
		this.bounceConeAngle = uniform( 60 );

		/**
		 * Anisotropic opacity of the even and the odd levels: rgb holds the opacity along the x, y and z axis, alpha the occupancy.
		 *
		 * @type {Array<Texture3DNode>}
		 */
		this.opacityNodes = this._createTextures( 'VXGI.Opacity', UnsignedByteType );

		// private

		this._traceDistance = this.maxDistance.greaterThan( 0 ).select( this.maxDistance, float( 1e10 ) );

		// a bounce reads one set of radiance textures and writes the other

		this._radianceSets = [ this._createTextures( 'VXGI.Radiance', HalfFloatType ), this._createTextures( 'VXGI.RadiancePingPong', HalfFloatType ) ];
		this._index = 0;

		/**
		 * Opacity-premultiplied radiance of the even and the odd levels including the cached bounces.
		 *
		 * @type {Array<Texture3DNode>}
		 */
		this.radianceNodes = this._radianceSets[ 0 ].map( node => texture3D( node.value ) );

		// the cones, the weight and the seed of a bounce

		this._coneCount = uniform( BOUNCE_CONE_COUNT, 'uint' );
		this._blend = uniform( 1 );
		this._frame = uniform( 0, 'uint' );

		// the level a kernel runs on, its minimum corner and the one of the next finer level, both in its voxels

		this._level = uniform( 0, 'int' );
		this._origin = uniform( new Vector3() );
		this._innerOrigin = uniform( new Vector3() );

		// the corners the levels had when they were seeded, voxels outside of that are new

		this._origins = Array.from( { length: clipmap.levelCount }, () => new Vector3() );
		this._previousOrigin = uniform( new Vector3() );
		this._isSeeded = false;

		this._kernels = null;

		// the state of the clipmap and the settings the volume was computed for

		this._version = - 1;
		this._lightVersion = - 1;
		this._min = new Vector3( Infinity, Infinity, Infinity );
		this._settings = new Vector4();
		this._environment = null;
		this._environmentIntensity = 1;

	}

	/**
	 * The effective maximum cone length as a node.
	 *
	 * @type {Node<float>}
	 */
	get traceDistanceNode() {

		return this._traceDistance;

	}

	/**
	 * Updates the volume if the clipmap, its light or the settings of the bounces have changed.
	 * In continuous mode a bounce is traced in every update.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {number} [frameId=0] - The frame, which rotates the cones of the continuous mode.
	 */
	update( renderer, frameId = 0 ) {

		const { clipmap } = this;

		// the kernels read the triangles of the clipmap and the environment

		const isVoxelized = clipmap.version !== this._version;

		if ( isVoxelized || this.environment !== this._environment ) {

			this._disposeKernels();
			this.lightingNeedsUpdate = true;

		}

		if ( isVoxelized ) this._isSeeded = false;

		if ( this._kernels === null ) {

			// one kernel for the even and one for the odd levels

			this._kernels = {
				resolve: [ 0, 1 ].map( parity => this._createResolveKernel( parity ) ),
				seed: [ 0, 1 ].map( parity => this._createSeedKernel( parity ) ),
				bounce: [ 0, 1 ].map( index => [ 0, 1 ].map( parity => this._createBounceKernel( index, parity ) ) )
			};

		}

		const kernels = this._kernels;
		const bounces = Math.max( 0, Math.round( this.bounces ) );
		const settings = _vector4.set( bounces, this.bounceConeAngle.value, this.stepScale.value, this.maxDistance.value );

		// every level moves with the finest one

		const min = clipmap.getLevelBounds( 0, _box ).min;
		const hasMoved = isVoxelized || min.equals( this._min ) === false;

		this._min.copy( min );

		if ( hasMoved ) this._compute( renderer, kernels.resolve );

		if ( this.continuous === true ) {

			// the voxels that entered a level start from their direct light

			if ( hasMoved || this._isSeeded === false ) this._compute( renderer, kernels.seed );

			this._coneCount.value = Math.max( this.continuousTracesPerBounce.value, 1 );
			this._blend.value = MathUtils.clamp( this.continuousAccumulationFactor.value, 0, 1 );
			this._frame.value = frameId;

			this._bounce( renderer );

		} else if ( hasMoved || this.lightingNeedsUpdate === true || clipmap.lightVersion !== this._lightVersion || settings.equals( this._settings ) === false || this.environmentIntensity.value !== this._environmentIntensity ) {

			// ponytail: all voxels are lit again when voxels enter a level, the continuous mode bounces without that

			this._isSeeded = false;
			this._compute( renderer, kernels.seed );

			this._coneCount.value = BOUNCE_CONE_COUNT;
			this._blend.value = 1;
			this._frame.value = 0;

			for ( let i = 0; i < bounces; i ++ ) this._bounce( renderer );

		}

		this._settings.copy( settings );
		this._environment = this.environment;
		this._environmentIntensity = this.environmentIntensity.value;
		this._version = clipmap.version;
		this._lightVersion = clipmap.lightVersion;
		this._isSeeded = true;
		this.lightingNeedsUpdate = false;

	}

	/**
	 * Returns the cached radiance of the voxel at a position, for the `Radiance` mode of {@link VoxelClipmapHelper}.
	 *
	 * @param {Node<vec3>} position - The position in world space.
	 * @param {Node<float>} level - The level.
	 * @return {Node<vec3>} The radiance.
	 */
	getRadiance( position, level ) {

		const radiance = sampleClipmap( this.clipmap, this.radianceNodes, position, level ).toConst();

		return radiance.rgb.div( radiance.a.max( 0.01 ) );

	}

	/**
	 * Frees the GPU resources of the volume.
	 */
	dispose() {

		this._disposeKernels();

		for ( const node of [ ...this.opacityNodes, ...this._radianceSets.flat() ] ) node.value.dispose();

	}

	// Traces a bounce of the current radiance into the other set of textures.

	_bounce( renderer ) {

		this._index = 1 - this._index;
		this._compute( renderer, this._kernels.bounce[ this._index ] );

		for ( let i = 0; i < 2; i ++ ) this.radianceNodes[ i ].value = this._radianceSets[ this._index ][ i ].value;

	}

	// Runs the kernels on all voxels of every level, from the finest to the coarsest one.

	_compute( renderer, kernels ) {

		const { clipmap } = this;
		const { resolution } = clipmap;
		const isSeed = kernels === this._kernels.seed;

		for ( let level = 0; level < clipmap.levelCount; level ++ ) {

			const origin = this._origin.value;

			this._level.value = level;
			this._innerOrigin.value.copy( origin ).multiplyScalar( 0.5 );

			origin.copy( clipmap.getLevelBounds( level, _box ).min ).divideScalar( clipmap.voxelSize * 2 ** level ).round();

			if ( isSeed ) {

				// without a seed all voxels are new

				if ( this._isSeeded === false ) this._origins[ level ].copy( origin ).addScalar( resolution );

				this._previousOrigin.value.copy( this._origins[ level ] );
				this._origins[ level ].copy( origin );

			}

			renderer.compute( kernels[ level % 2 ], resolution ** 3 );

		}

	}

	// The levels are stacked along z, each with a guard slice on both sides for the toroidal filtering.

	_createTextures( name, type ) {

		const { resolution, levelCount } = this.clipmap;

		return [ 'Even', 'Odd' ].map( ( parity ) => {

			const texture = new Storage3DTexture( resolution, resolution, Math.ceil( levelCount / 2 ) * ( resolution + 2 ) );
			texture.name = name + parity;
			texture.type = type;
			texture.format = RGBAFormat;
			texture.generateMipmaps = false;
			texture.minFilter = texture.magFilter = LinearFilter;
			texture.wrapS = texture.wrapT = RepeatWrapping;
			texture.wrapR = ClampToEdgeWrapping;

			return texture3D( texture );

		} );

	}

	_disposeKernels() {

		if ( this._kernels === null ) return;

		const { resolve, seed, bounce } = this._kernels;

		for ( const kernel of [ ...resolve, ...seed, ...bounce.flat() ] ) kernel.dispose();

		this._kernels = null;

	}

	// The voxel of the level a kernel invocation works on, and whether the next finer level holds it.

	_getVoxel() {

		const { resolution } = this.clipmap;

		const i = int( instanceIndex ).toConst();
		const voxel = ivec3( this._origin ).add( ivec3( i.mod( resolution ), i.div( resolution ).mod( resolution ), i.div( resolution ** 2 ) ) ).toConst();
		const inner = voxel.sub( ivec3( this._innerOrigin ) ).toConst();
		const isCovered = this._level.greaterThan( 0 ).and( inner.greaterThanEqual( ivec3( 0 ) ).all() ).and( inner.lessThan( ivec3( resolution / 2 ) ).all() ).toConst();

		return { voxel, isCovered };

	}

	// The texel of a voxel, which keeps it while its level moves.

	_getCoords( voxel, level ) {

		const { resolution } = this.clipmap;
		const texel = voxel.mod( resolution ).add( resolution ).mod( resolution ).toConst();

		return ivec3( texel.xy, level.div( 2 ).mul( resolution + 2 ).add( 1 ).add( texel.z ) ).toConst();

	}

	// Loads the voxels of the next finer level inside a voxel.

	_loadChildren( node, voxel ) {

		const children = [];

		for ( let i = 0; i < 8; i ++ ) {

			const child = voxel.mul( 2 ).add( ivec3( i & 1, ( i >> 1 ) & 1, ( i >> 2 ) & 1 ) );

			children.push( node.load( this._getCoords( child, this._level.sub( 1 ) ) ).level( 0 ).toConst() );

		}

		return children;

	}

	// Stores a voxel, which also fills the guard slices of the level.

	_store( node, voxel, value ) {

		const { resolution } = this.clipmap;
		const coords = this._getCoords( voxel, this._level );
		const z = coords.z.mod( resolution + 2 ).toConst();

		textureStore( node.value, coords, value );

		If( z.equal( 1 ), () => {

			textureStore( node.value, coords.add( ivec3( 0, 0, resolution ) ), value );

		} );

		If( z.equal( resolution ), () => {

			textureStore( node.value, coords.sub( ivec3( 0, 0, resolution ) ), value );

		} );

	}

	_createResolveKernel( parity ) {

		return computeKernel( Fn( () => {

			const { voxel, isCovered } = this._getVoxel();
			const opacity = vec4( 0 ).toVar();

			If( isCovered, () => {

				const children = this._loadChildren( this.opacityNodes[ 1 - parity ], voxel );
				const getChild = ( x, y, z ) => children[ x + y * 2 + z * 4 ];
				const combine = ( a, b ) => a.oneMinus().mul( b.oneMinus() ).oneMinus();

				// along each axis the two children are combined, across the axis they are averaged

				let x = float( 0 ), y = float( 0 ), z = float( 0 ), occupancy = float( 0 );

				for ( let a = 0; a < 2; a ++ ) {

					for ( let b = 0; b < 2; b ++ ) {

						x = x.add( combine( getChild( 0, a, b ).x, getChild( 1, a, b ).x ) );
						y = y.add( combine( getChild( a, 0, b ).y, getChild( a, 1, b ).y ) );
						z = z.add( combine( getChild( a, b, 0 ).z, getChild( a, b, 1 ).z ) );

					}

				}

				for ( const child of children ) occupancy = occupancy.add( child.w );

				opacity.assign( vec4( vec3( x, y, z ).div( 4 ), occupancy.div( 8 ) ) );

			} ).Else( () => {

				const { bits, getOpacity } = this.clipmap.getVoxel( voxel, this._level );

				opacity.assign( vec4( getOpacity(), float( countOneBits( bits ) ).div( 8 ) ) );

			} );

			this._store( this.opacityNodes[ parity ], voxel, opacity );

		} )() ).setName( 'VXGI / Resolve' );

	}

	// Fills the voxels that entered a level with the direct light.

	_createSeedKernel( parity ) {

		const { resolution } = this.clipmap;

		return computeKernel( Fn( () => {

			const { voxel, isCovered } = this._getVoxel();
			const offset = voxel.sub( ivec3( this._previousOrigin ) ).toConst();

			If( offset.lessThan( ivec3( 0 ) ).any().or( offset.greaterThanEqual( ivec3( resolution ) ).any() ), () => {

				const radiance = vec4( 0 ).toVar();

				If( isCovered, () => {

					for ( const child of this._loadChildren( this._radianceSets[ 0 ][ 1 - parity ], voxel ) ) radiance.addAssign( child.div( 8 ) );

				} ).Else( () => {

					const { bits, getDirect } = this.clipmap.getVoxel( voxel, this._level );
					const occupancy = float( countOneBits( bits ) ).div( 8 ).toConst();

					radiance.assign( vec4( getDirect().mul( occupancy ), occupancy ) );

				} );

				for ( const nodes of this._radianceSets ) this._store( nodes[ parity ], voxel, radiance );

			} );

		} )() ).setName( 'VXGI / Seed' );

	}

	// Blends a bounce of the light in the other radiance textures and the direct light into the radiance.

	_createBounceKernel( index, parity ) {

		const { clipmap } = this;
		const sets = this._radianceSets;

		const trace = createConeTracer( this, { radianceNodes: sets[ 1 - index ] } );
		const tanHalfAngle = this.bounceConeAngle.mul( 0.5 ).radians().tan();

		return computeKernel( Fn( () => {

			const { voxel, isCovered } = this._getVoxel();
			const { bits, getDirect, getSurface } = clipmap.getVoxel( voxel, this._level );
			const radiance = vec4( 0 ).toVar();

			If( isCovered, () => {

				for ( const child of this._loadChildren( sets[ index ][ 1 - parity ], voxel ) ) radiance.addAssign( child.div( 8 ) );

			} ).ElseIf( bits.notEqual( uint( 0 ) ), () => {

				const { normal, albedo } = getSurface();
				const occupancy = float( countOneBits( bits ) ).div( 8 ).toConst();

				const level = float( this._level ).toConst();
				const voxelSize = clipmap.getVoxelSize( level ).toConst();
				const origin = vec3( voxel ).add( 0.5 ).add( normal.mul( 1.5 ) ).mul( voxelSize ).toConst();

				const seed = instanceIndex.add( uint( this._level ).mul( clipmap.resolution ** 3 ) ).add( this._frame.mul( uint( 0x9e3779b9 ) ) ).toConst();
				const rotation = hash( seed ).toConst();
				const elevation = select( this._coneCount.equal( uint( 1 ) ), hash( seed.add( uint( 0x85ebca6b ) ) ), 0.5 ).toConst();

				// a voxel gathers from its own level and coarser ones, finer voxels around it would occlude it

				const { color } = gather( trace, origin, normal, this._coneCount, tanHalfAngle, this._traceDistance, rotation, elevation, null, level );

				const previous = sets[ 1 - index ][ parity ].load( this._getCoords( voxel, this._level ) ).level( 0 ).rgb;

				radiance.assign( vec4( mix( previous, getDirect().add( albedo.mul( color ) ).mul( occupancy ), this._blend ), occupancy ) );

			} );

			this._store( sets[ index ][ parity ], voxel, radiance );

		} )() ).setName( 'VXGI / Bounce' );

	}

}

export { VXGIVolume };
