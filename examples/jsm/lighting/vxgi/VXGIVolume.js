import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat, Storage3DTexture, UnsignedByteType, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, computeKernel, countOneBits, float, hash, instanceIndex, int, ivec3, texture3D, textureStore, uint, uniform, vec3, vec4 } from 'three/tsl';

import { createConeTracer, gather, sampleClipmap } from './VXGIConeTracer.js';

const BOUNCE_CONE_COUNT = 8;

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
		 *
		 * @type {number}
		 * @default 1
		 */
		this.bounces = 1;

		/**
		 * Set to `true` to compute the cached bounces again in the next update.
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

		/**
		 * Opacity-premultiplied radiance of the even and the odd levels including the cached bounces.
		 *
		 * @type {Array<Texture3DNode>}
		 */
		this.radianceNodes = this._createTextures( 'VXGI.Radiance', HalfFloatType );

		// private

		this._traceDistance = this.maxDistance.greaterThan( 0 ).select( this.maxDistance, float( 1e10 ) );
		this._pingPongNodes = this._createTextures( 'VXGI.RadiancePingPong', HalfFloatType );

		// the box of voxels a kernel runs on and the minimum corner of the next finer level, in voxels of its level

		this._level = uniform( 0, 'int' );
		this._regionMin = uniform( new Vector3() );
		this._regionSize = uniform( new Vector3() );
		this._innerOrigin = uniform( new Vector3() );

		// one kernel for the even and one for the odd levels

		this._resolveKernels = null;
		this._seedKernels = null;
		this._bounceKernels = null;

		// the state of the clipmap and the settings the volume was computed for

		this._version = - 1;
		this._lightVersion = - 1;
		this._origins = Array.from( { length: clipmap.levelCount }, () => new Vector3() );
		this._settings = new Vector4();
		this._regions = [];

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
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	update( renderer ) {

		const { clipmap } = this;
		const { resolution, levelCount } = clipmap;
		const regions = this._regions;
		const isNew = clipmap.version !== this._version;

		if ( this._resolveKernels === null ) {

			this._resolveKernels = [ 0, 1 ].map( parity => this._createResolveKernel( parity ) );
			this._seedKernels = [ 0, 1 ].map( parity => this._createSeedKernel( parity ) );

		}

		// the bounces read the triangles of the clipmap

		if ( isNew ) this._disposeBounceKernels();

		if ( this._bounceKernels === null ) {

			this._bounceKernels = [ 0, 1 ].map( index => [ 0, 1 ].map( parity => this._createBounceKernel( index, parity ) ) );

		}

		const bounces = Math.max( 0, Math.round( this.bounces ) );
		const settings = _vector4.set( bounces, this.bounceConeAngle.value, this.stepScale.value, this.maxDistance.value );
		const isRelit = isNew || this.lightingNeedsUpdate === true || clipmap.lightVersion !== this._lightVersion || settings.equals( this._settings ) === false;

		// the voxels that entered the levels

		regions.length = 0;

		for ( let level = 0; level < levelCount; level ++ ) {

			const origin = this._origins[ level ];

			if ( isNew === false ) clipmap.getEnteredRegions( level, origin, regions );

			clipmap.getLevelOrigin( level, origin );

			if ( isNew ) regions.push( level, origin.x, origin.y, origin.z, resolution, resolution, resolution );

		}

		this._compute( renderer, this._resolveKernels );

		// all voxels are lit again if the light has changed, otherwise only those that entered

		if ( isRelit && isNew === false ) {

			regions.length = 0;

			for ( let level = 0; level < levelCount; level ++ ) {

				const { x, y, z } = this._origins[ level ];

				regions.push( level, x, y, z, resolution, resolution, resolution );

			}

		}

		this._compute( renderer, this._seedKernels );

		// the order is chosen so the final result always ends up in `radianceNodes`

		for ( let i = 0, index = bounces % 2; i < bounces; i ++, index = 1 - index ) {

			this._compute( renderer, this._bounceKernels[ 1 - index ] );

		}

		this._settings.copy( settings );
		this._version = clipmap.version;
		this._lightVersion = clipmap.lightVersion;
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

		this._disposeBounceKernels();

		if ( this._resolveKernels !== null ) {

			for ( const kernel of [ ...this._resolveKernels, ...this._seedKernels ] ) kernel.dispose();

			this._resolveKernels = null;
			this._seedKernels = null;

		}

		for ( const node of [ ...this.opacityNodes, ...this.radianceNodes, ...this._pingPongNodes ] ) node.value.dispose();

	}

	// Runs the kernels on the boxes of voxels to update, from the finest to the coarsest level.

	_compute( renderer, kernels ) {

		const regions = this._regions;

		for ( let i = 0; i < regions.length; i += 7 ) {

			const level = regions[ i ];
			const sx = regions[ i + 4 ], sy = regions[ i + 5 ], sz = regions[ i + 6 ];

			this._level.value = level;
			this._regionMin.value.set( regions[ i + 1 ], regions[ i + 2 ], regions[ i + 3 ] );
			this._regionSize.value.set( sx, sy, sz );

			if ( level > 0 ) this._innerOrigin.value.copy( this._origins[ level - 1 ] ).multiplyScalar( 0.5 );

			renderer.compute( kernels[ level % 2 ], sx * sy * sz );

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

	_disposeBounceKernels() {

		if ( this._bounceKernels === null ) return;

		for ( const kernel of this._bounceKernels.flat() ) kernel.dispose();

		this._bounceKernels = null;

	}

	// A kernel that runs on a box of voxels of a level, with the voxel and whether the next finer level holds it.

	_createKernel( name, callback ) {

		const { resolution } = this.clipmap;

		return computeKernel( Fn( () => {

			const size = ivec3( this._regionSize ).toConst();
			const i = int( instanceIndex ).toConst();

			If( i.lessThan( size.x.mul( size.y ).mul( size.z ) ), () => {

				const voxel = ivec3( this._regionMin ).add( ivec3( i.mod( size.x ), i.div( size.x ).mod( size.y ), i.div( size.x.mul( size.y ) ) ) ).toConst();
				const inner = voxel.sub( ivec3( this._innerOrigin ) ).toConst();
				const isCovered = this._level.greaterThan( 0 ).and( inner.greaterThanEqual( ivec3( 0 ) ).all() ).and( inner.lessThan( ivec3( resolution / 2 ) ).all() ).toConst();

				callback( voxel, isCovered );

			} );

		} )() ).setName( name );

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

		return this._createKernel( 'VXGI / Resolve', ( voxel, isCovered ) => {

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

				const { solidBits, getOpacity } = this.clipmap.getVoxel( voxel, this._level );

				opacity.assign( vec4( getOpacity(), float( countOneBits( solidBits ) ).div( 8 ) ) );

			} );

			this._store( this.opacityNodes[ parity ], voxel, opacity );

		} );

	}

	// Fills both radiance textures with the direct light.

	_createSeedKernel( parity ) {

		return this._createKernel( 'VXGI / Seed', ( voxel, isCovered ) => {

			const radiance = vec4( 0 ).toVar();

			If( isCovered, () => {

				for ( const child of this._loadChildren( this.radianceNodes[ 1 - parity ], voxel ) ) radiance.addAssign( child.div( 8 ) );

			} ).Else( () => {

				const { bits, getDirect } = this.clipmap.getVoxel( voxel, this._level );
				const occupancy = float( countOneBits( bits ) ).div( 8 ).toConst();

				radiance.assign( vec4( getDirect().mul( occupancy ), occupancy ) );

			} );

			this._store( this.radianceNodes[ parity ], voxel, radiance );
			this._store( this._pingPongNodes[ parity ], voxel, radiance );

		} );

	}

	// Adds a bounce of the light in the other radiance textures to the direct light.

	_createBounceKernel( index, parity ) {

		const { clipmap } = this;
		const nodes = [ this.radianceNodes, this._pingPongNodes ];

		const trace = createConeTracer( this, { radianceNodes: nodes[ 1 - index ] } );
		const tanHalfAngle = this.bounceConeAngle.mul( 0.5 ).radians().tan();

		return this._createKernel( 'VXGI / Bounce', ( voxel, isCovered ) => {

			const { bits, getDirect, getSurface } = clipmap.getVoxel( voxel, this._level );
			const radiance = vec4( 0 ).toVar();

			If( isCovered, () => {

				for ( const child of this._loadChildren( nodes[ index ][ 1 - parity ], voxel ) ) radiance.addAssign( child.div( 8 ) );

			} ).ElseIf( bits.notEqual( uint( 0 ) ), () => {

				const { normal, albedo } = getSurface();
				const occupancy = float( countOneBits( bits ) ).div( 8 ).toConst();

				const level = float( this._level ).toConst();
				const voxelSize = clipmap.getVoxelSize( level ).toConst();
				const origin = vec3( voxel ).add( 0.5 ).add( normal.mul( 1.5 ) ).mul( voxelSize ).toConst();
				const rotation = hash( instanceIndex.add( uint( this._level ).mul( clipmap.resolution ** 3 ) ) ).toConst();

				// a voxel gathers from its own level and coarser ones, finer voxels around it would occlude it

				const { color } = gather( trace, origin, normal, BOUNCE_CONE_COUNT, tanHalfAngle, this._traceDistance, rotation, 0.5, null, level );

				radiance.assign( vec4( getDirect().add( albedo.mul( color ) ).mul( occupancy ), occupancy ) );

			} );

			this._store( nodes[ index ][ parity ], voxel, radiance );

		} );

	}

}

export { VXGIVolume };
