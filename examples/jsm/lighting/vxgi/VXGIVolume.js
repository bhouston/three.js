import { Box3, Vector3, Vector4, Matrix4, Layers, Storage3DTexture, StorageBufferAttribute, HalfFloatType, UnsignedByteType, RGBAFormat, LinearFilter, RepeatWrapping, ClampToEdgeWrapping } from 'three/webgpu';
import { Fn, If, Loop, computeKernel, uniform, uniformArray, storage, instanceIndex, textureStore, texture3D, texture, cubeTexture, float, int, uint, vec2, vec3, vec4, ivec3, bitOr, max, min, abs, dot, cross, normalize, floor, sign, select, mix, exp2, countOneBits, atomicOr, atomicMax, smoothstep, hash, length, PI, getDistanceAttenuation, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from 'three/tsl';

import { collectSceneTriangles, TRIANGLE_STRIDE } from './VXGISceneCollector.js';
import { createConeTracer, gather } from './VXGIConeTracer.js';

const _position = /*@__PURE__*/ new Vector3();
const _target = /*@__PURE__*/ new Vector3();
const _origin = /*@__PURE__*/ new Vector3();
const _matrix = /*@__PURE__*/ new Matrix4();
const _box = /*@__PURE__*/ new Box3();

const MAX_LEVELS = 8;
const TRIANGLE_INDEX_BITS = 26;
const TRIANGLE_INDEX_MASK = 2 ** TRIANGLE_INDEX_BITS - 1;
const CLOSENESS_LEVELS = 63;
const BOUNCE_CONE_COUNT = 8;

/**
 * Holds the voxel representation of a scene for {@link VXGINode}: a clipmap of nested levels
 * centered on the camera, each storing an anisotropic opacity, the direct radiance and the
 * radiance with cached bounces.
 *
 * The clipmap follows NVIDIA VXGI (Panteleev 2014): every level has the same resolution and
 * twice the voxel size of the previous one, is addressed toroidally and is snapped to two of
 * its voxels. When the camera moves, only the slabs that enter a level are voxelized and lit.
 * Where a finer level exists, a level holds the filtered voxels of that level instead of its own.
 * Objects marked as dynamic are voxelized into a layer of their own, so moving them only
 * re-voxelizes the box they moved through and never the static scene below it.
 * Opacity stores visibility per major axis, radiance is stored opacity-premultiplied and indirect
 * bounces are cached in the volume via cone tracing. Only direct lights are injected.
 * Voxelization uses conservative rasterization along the dominant triangle axis in a compute shader.
 *
 * Direct light is injected per voxel: every occupied voxel pulls its visibility from the shadow
 * maps rendered by the renderer (2D maps for directional and spot lights, cube maps for point
 * lights) and evaluates its irradiance analytically, so the injected shadows match the direct
 * lighting. Lights without a shadow map fall back to a visibility cone traced through the volume.
 *
 * References:
 * - {@link https://research.nvidia.com/publication/2011-09_interactive-indirect-illumination-using-voxel-cone-tracing}:
 *   Crassin et al., Interactive Indirect Illumination Using Voxel Cone Tracing, Pacific Graphics 2011.
 * - {@link https://on-demand.gputechconf.com/gtc/2014/presentations/S4552-rt-voxel-based-global-illumination-gpus.pdf}:
 *   Panteleev, Practical Real-Time Voxel-Based Global Illumination for Current GPUs, GTC 2014.
 * - {@link https://doi.org/10.1145/1882261.1866201}: Schwarz and Seidel, Fast Parallel Surface and Solid
 *   Voxelization on GPUs, ACM Transactions on Graphics 2010.
 *
 * Note: This class can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * @three_import import { VXGIVolume } from 'three/addons/lighting/vxgi/VXGIVolume.js';
 */
class VXGIVolume {

	/**
	 * Constructs a new volume.
	 *
	 * @param {number} [resolution=64] - Number of voxels along each axis of a clipmap level. Must be even.
	 */
	constructor( resolution = 64 ) {

		/**
		 * Number of voxels along each axis of a clipmap level. Must be even.
		 *
		 * @type {number}
		 * @default 64
		 */
		this.resolution = resolution;

		/**
		 * Number of clipmap levels. Should be in the range `[1, 8]`.
		 *
		 * @type {number}
		 * @default 6
		 */
		this.levelCount = 6;

		/**
		 * The voxel size of the finest level in world units. Each further level doubles it.
		 *
		 * @type {number}
		 * @default 0.125
		 */
		this.voxelSize = 0.125;

		/**
		 * Stores directional radiance where a coarse level overlaps its finer level. A
		 * change rebuilds the volume at the next update.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.directionalRadiance = false;

		/**
		 * The world position the clipmap is centered on. If `null`, it follows the camera.
		 *
		 * @type {?Vector3}
		 * @default null
		 */
		this.center = null;

		/**
		 * Only meshes that pass this layer test are voxelized.
		 *
		 * @type {Layers}
		 */
		this.layers = new Layers();

		/**
		 * Number of cached indirect bounces stored in the volume. Should be in the range `[0, 2]`.
		 * Not used in continuous mode.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.bounces = 1;

		/**
		 * Whether to trace one bounce per update and accumulate it into the existing radiance,
		 * instead of solving a fixed number of bounces when the lighting changes.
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
		 * Weight of a new bounce when it is blended with the existing radiance in continuous
		 * mode. Values are clamped to `[0, 1]`.
		 *
		 * @type {UniformNode<float>}
		 * @default 0.05
		 */
		this.continuousAccumulationFactor = uniform( 0.05 );

		/**
		 * Number of updates between two bounces of a level above the finest one in continuous
		 * mode. The levels take turns, so the cost is spread evenly across the updates.
		 *
		 * @type {number}
		 * @default 4
		 */
		this.coarseUpdateInterval = 4;

		/**
		 * Number of voxels an update may re-voxelize for moving objects. Beyond it the coarser
		 * levels wait for a later update, the finest level is always current.
		 *
		 * @type {number}
		 * @default 262144
		 */
		this.maxDirtyVoxels = 262144;

		/**
		 * Counters of the work done by the last update.
		 *
		 * @type {{voxelizedVoxels: number, voxelizedTriangles: number, movedMeshes: number, injectedVoxels: number, tracedVoxels: number}}
		 */
		this.stats = { voxelizedVoxels: 0, voxelizedTriangles: 0, movedMeshes: 0, injectedVoxels: 0, tracedVoxels: 0 };

		/**
		 * Triangles with a lower opacity are not voxelized.
		 *
		 * @type {number}
		 * @default 0.1
		 */
		this.minOpacity = 0.1;

		/**
		 * Maximum number of lights injected into the volume.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.maxLights = 8;

		/**
		 * Set to `true` to collect the scene's triangles again and re-voxelize all levels in the next update.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.needsUpdate = true;

		/**
		 * Set to `true` to refresh direct lighting in the next update. In continuous mode, set
		 * this when a light or injection setting changes. Otherwise changes are detected automatically.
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
		 * Aperture in degrees of the visibility cones traced towards lights that do not provide a
		 * shadow map. Wider cones are cheaper but soften the injected shadows.
		 *
		 * @type {UniformNode<float>}
		 * @default 10
		 */
		this.shadowConeAngle = uniform( 10 );

		/**
		 * Aperture of the cones used for the cached bounces in degrees.
		 *
		 * @type {UniformNode<float>}
		 * @default 60
		 */
		this.bounceConeAngle = uniform( 60 );

		/**
		 * The center of the clipmap, which follows the camera.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.centerNode = uniform( new Vector3() );

		/**
		 * The voxel size of the finest level.
		 *
		 * @type {UniformNode<float>}
		 */
		this.voxelSizeNode = uniform( 1 );

		/**
		 * The number of voxels along each axis of a level.
		 *
		 * @type {UniformNode<float>}
		 */
		this.resolutionNode = uniform( 1 );

		/**
		 * The number of levels.
		 *
		 * @type {UniformNode<float>}
		 */
		this.levelCountNode = uniform( 1 );

		/**
		 * The per-axis opacity (`xyz`) and the occupancy (`w`) of all levels, stacked along z.
		 *
		 * @type {Storage3DTexture}
		 */
		this.opacityTexture = this._createTexture( 'VXGI.Opacity', UnsignedByteType, 1, 1 );

		this._radianceTextures = [ this._createTexture( 'VXGI.Radiance', HalfFloatType, 1, 1 ), null ];

		/**
		 * Texture node of {@link VXGIVolume#opacityTexture}. Stays valid across re-allocations of the volume.
		 *
		 * @type {Texture3DNode}
		 */
		this.opacityNode = texture3D( this.opacityTexture );

		/**
		 * Texture node of {@link VXGIVolume#radianceTexture}. Tracks the latest lighting pass.
		 *
		 * @type {Texture3DNode}
		 */
		this.radianceNode = texture3D( this._radianceTextures[ 0 ] );

		this._directionalTextures = [ null, null ];
		this._directionalOrigins = Array.from( { length: MAX_LEVELS }, () => new Vector3() );
		this._useDirectionalRadiance = false;

		/**
		 * Texture nodes for the compact radiance atlases of the odd and even clipmap levels.
		 *
		 * @type {Array<Texture3DNode>}
		 */
		this.directionalNodes = [ texture3D( this.opacityTexture ), texture3D( this.opacityTexture ) ];

		/**
		 * The minimum voxel coordinates of each level's directional region.
		 *
		 * @type {UniformArrayNode<vec3>}
		 */
		this.directionalOriginsNode = uniformArray( this._directionalOrigins, 'vec3' );

		/**
		 * Multiplier for the environment radiance sampled by cones that reach the exterior.
		 *
		 * @type {UniformNode<float>}
		 */
		this.environmentIntensity = uniform( 1 );

		// private

		this._traceDistance = this.maxDistance.greaterThan( 0 ).select( this.maxDistance, float( 1e10 ) );
		this._resolution = 0;
		this._levelCount = 0;
		this._radianceIndex = - 1;
		this._bounceFrame = uniform( 0, 'uint' );
		this._continuousNode = uniform( false, 'bool' );
		this._traceNode = uniform( true, 'bool' );
		this._accumulationNode = uniform( 0.05 );

		// per level: the voxel coordinates of its minimum corner, in its own voxel size

		this._origins = [];
		this._levelValid = [];
		this._dirty = [];

		for ( let i = 0; i < MAX_LEVELS; i ++ ) {

			this._origins.push( new Vector3() );
			this._levelValid.push( false );
			this._dirty.push( new Box3() );

		}

		// the box of voxels a kernel runs on, and the boxes that entered the clipmap in this update

		this._levelNode = uniform( 0, 'int' );
		this._regionMinNode = uniform( new Vector3() );
		this._regionSizeNode = uniform( new Vector3() );
		this._regionCountNode = uniform( 0, 'uint' );
		this._innerMinNode = uniform( new Vector3() );
		this._regions = [];

		this._directTexture = null;

		// static and dynamic voxels live in two layers of the same buffers

		this._voxelCount = 0;
		this._occupancyAttribute = null;
		this._triangleIdAttribute = null;
		this._layerNode = uniform( 0, 'uint' );

		// static triangles come first, the kernels run on a range of them

		this._triangleAttribute = null;
		this._trianglesNode = null;
		this._staticCount = 0;
		this._dynamicCount = 0;
		this._triangleStartNode = uniform( 0, 'uint' );
		this._triangleCountNode = uniform( 0, 'uint' );

		// dynamic meshes with the matrix and bounds they were voxelized with; matrix 0 is the identity

		this._dynamic = new Set();
		this._dynamicMeshes = [];
		this._matrixAttribute = null;
		this._matricesNode = null;

		this._kernels = null;
		this._environment = null;

		this._lightsArray = [];
		for ( let i = 0; i < this.maxLights * 4; i ++ ) this._lightsArray.push( new Vector4() );
		this._lightsNode = uniformArray( this._lightsArray, 'vec4' );
		this._lightCountNode = uniform( 0, 'uint' );
		this._lightKey = '';

		// per light slot: type, shadow map (2D depth or cube depth) and its matrix / bias / near / far

		this._lightTypes = [];
		this._lightShadows = [];
		this._shadowMatrices = [];
		this._shadowParams = [];

		for ( let i = 0; i < this.maxLights; i ++ ) {

			this._shadowMatrices.push( uniform( new Matrix4() ) );
			this._shadowParams.push( uniform( new Vector4() ) );

		}

		this._lightsKey = '';

		this._exclude = new Set();

	}

	/**
	 * The radiance of all levels including cached bounces, premultiplied by occupancy and stacked along z.
	 *
	 * Use `radianceNode` for persistent shader bindings.
	 *
	 * @type {Storage3DTexture}
	 */
	get radianceTexture() {

		return this._radianceTextures[ Math.max( 0, this._radianceIndex ) ];

	}

	/**
	 * External radiance sampled by cones leaving the volume. Accepts a cubemap or an
	 * equirectangular texture. Set `lightingNeedsUpdate` after rendering into the
	 * same texture to refresh the cached indirect bounces.
	 *
	 * @type {?Texture}
	 */
	get environment() {

		return this._environment;

	}

	set environment( value ) {

		if ( value === this._environment ) return;

		this._environment = value;
		this.lightingNeedsUpdate = true;

		if ( this._kernels !== null ) {

			for ( let i = 0; i < 2; i ++ ) {

				this._kernels.bounce[ i ].dispose();
				this._kernels.bounce[ i ] = this._createBounceKernel( i );

			}

		}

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
	 * Updates geometry and lighting as needed. In continuous mode, refreshes direct lighting
	 * on request and traces one bounce every update.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {Camera} camera - The camera the clipmap follows unless a center is set.
	 * @param {number} [frameId] - The renderer's frame ID for the continuous bounce.
	 */
	update( renderer, scene, camera, frameId ) {

		const stats = this.stats;
		stats.voxelizedVoxels = stats.voxelizedTriangles = stats.movedMeshes = stats.injectedVoxels = stats.tracedVoxels = 0;

		if ( this.needsUpdate === true || this.resolution !== this._resolution || this.levelCount !== this._levelCount || this.directionalRadiance !== this._useDirectionalRadiance ) {

			this.voxelizeScene( renderer, scene );

		}

		this.updateLevels( renderer, this.center !== null ? this.center : camera.getWorldPosition( _position ) );

		// moved objects also move their shadows, so direct light is injected again

		if ( this.updateDynamic( renderer ) ) this.lightingNeedsUpdate = true;

		const regions = this._regions;

		if ( this.continuous === true ) {

			const seedVolume = this._radianceIndex === - 1;

			if ( this.lightingNeedsUpdate === true ) this.updateDirectLight( renderer, scene, true, true );

			if ( ! seedVolume && regions.length > 0 ) {

				for ( let i = 0; i < regions.length; i += 7 ) {

					this._inject( renderer, true, regions[ i ], regions[ i + 1 ], regions[ i + 2 ], regions[ i + 3 ], regions[ i + 4 ], regions[ i + 5 ], regions[ i + 6 ] );

				}

				this._filterRadiance( renderer );

			}

			this.bounceIndirectLight( renderer, frameId );

		} else if ( this.updateDirectLight( renderer, scene, regions.length > 0 ) ) {

			const bounces = Math.max( 0, Math.round( this.bounces ) );

			for ( let i = 0; i < bounces; i ++ ) this.bounceIndirectLight( renderer );

		}

		regions.length = 0;

	}

	/**
	 * Returns the world space bounds of a clipmap level.
	 *
	 * @param {number} level - The clipmap level.
	 * @param {Box3} target - The target box.
	 * @return {Box3} The bounds of the level.
	 */
	getLevelBounds( level, target ) {

		const size = this.voxelSize * 2 ** level;

		target.min.copy( this._origins[ level ] ).multiplyScalar( size );
		target.max.copy( this._origins[ level ] ).addScalar( this.resolution ).multiplyScalar( size );

		return target;

	}

	/**
	 * Frees internal resources.
	 */
	dispose() {

		this._disposeGrid();

	}

	/**
	 * Marks an object and its descendants as moving. Their voxels follow them every update.
	 *
	 * @param {Object3D} object - The object.
	 */
	setDynamic( object ) {

		this._dynamic.add( object );
		this.needsUpdate = true;

	}

	/**
	 * Marks an object as static again, which is the default.
	 *
	 * @param {Object3D} object - The object.
	 */
	setStatic( object ) {

		if ( this._dynamic.delete( object ) ) this.needsUpdate = true;

	}

	/**
	 * Collects the triangles of the scene and invalidates all levels. Call before `updateLevels()`.
	 *
	 * @param {WebGPURenderer} renderer - The initialized renderer.
	 * @param {Scene} scene - The scene to voxelize.
	 */
	voxelizeScene( renderer, scene ) {

		this.lightingNeedsUpdate = true;
		this._radianceIndex = - 1;
		this._levelValid.fill( false );

		if ( this.resolution !== this._resolution || this.levelCount !== this._levelCount || this.directionalRadiance !== this._useDirectionalRadiance ) this._allocateGrid();

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();

		this._exclude.clear();

		const { data, count, staticCount, meshes } = collectSceneTriangles( scene, { layers: this.layers, exclude: this._exclude, dynamic: this._dynamic, minOpacity: this.minOpacity } );

		this._staticCount = staticCount;
		this._dynamicCount = count - staticCount;

		if ( this._triangleAttribute !== null ) {

			this._triangleAttribute.dispose();
			this._matrixAttribute.dispose();

		}

		this._triangleAttribute = new StorageBufferAttribute( count > 0 ? data : new Float32Array( TRIANGLE_STRIDE ), 4 );
		this._trianglesNode = storage( this._triangleAttribute, 'vec4' ).toReadOnly();

		this._matrixAttribute = new StorageBufferAttribute( ( meshes.length + 1 ) * 16, 16 );
		this._matricesNode = storage( this._matrixAttribute, 'mat4' ).toReadOnly();

		_matrix.identity().toArray( this._matrixAttribute.array, 0 );

		this._dynamicMeshes.length = 0;

		for ( let i = 0; i < meshes.length; i ++ ) {

			const record = { mesh: meshes[ i ], matrix: new Matrix4(), bounds: new Box3() };

			this._place( record, i );
			this._dynamicMeshes.push( record );

		}

		// kernels depend on the triangle buffer and grid

		this._disposeKernels();

		this.needsUpdate = false;

	}

	/**
	 * Stores the current matrix and world bounds of a dynamic mesh.
	 *
	 * @private
	 */
	_place( record, index ) {

		const mesh = record.mesh;

		if ( mesh.geometry.boundingBox === null ) mesh.geometry.computeBoundingBox();

		const offset = ( index + 1 ) * 16;
		record.matrix.copy( mesh.matrixWorld ).toArray( this._matrixAttribute.array, offset );
		// Only the XYZ transform is used. Store handedness in the unused homogeneous component.
		this._matrixAttribute.array[ offset + 15 ] = record.matrix.determinantAffine() < 0 ? - 1 : 1;
		record.bounds.copy( mesh.geometry.boundingBox ).applyMatrix4( mesh.matrixWorld );

		this._matrixAttribute.needsUpdate = true;

	}

	/**
	 * Re-voxelizes the boxes that dynamic objects moved through. Call after `updateLevels()`.
	 *
	 * @param {WebGPURenderer} renderer - The initialized renderer.
	 * @return {boolean} Whether voxels changed.
	 */
	updateDynamic( renderer ) {

		const records = this._dynamicMeshes;
		const resolution = this._resolution;

		_box.makeEmpty();

		for ( let i = 0; i < records.length; i ++ ) {

			const record = records[ i ];
			record.mesh.updateWorldMatrix( true, false );

			if ( record.matrix.equals( record.mesh.matrixWorld ) ) continue;

			// the old and the new place of the object

			_box.union( record.bounds );
			this._place( record, i );
			_box.union( record.bounds );

			this.stats.movedMeshes ++;

		}

		// ponytail: one merged box per level, cluster the boxes if far apart objects make it large

		let voxelized = false;

		for ( let level = 0; level < this._levelCount; level ++ ) {

			const box = this._dirty[ level ].union( _box );

			if ( box.isEmpty() ) continue;

			const size = this.voxelSize * 2 ** level;
			const origin = this._origins[ level ];

			// the box in voxels of the level, grown by one voxel and clipped to the level

			const x0 = Math.max( Math.floor( box.min.x / size ) - 1, origin.x ), x1 = Math.min( Math.ceil( box.max.x / size ) + 1, origin.x + resolution );
			const y0 = Math.max( Math.floor( box.min.y / size ) - 1, origin.y ), y1 = Math.min( Math.ceil( box.max.y / size ) + 1, origin.y + resolution );
			const z0 = Math.max( Math.floor( box.min.z / size ) - 1, origin.z ), z1 = Math.min( Math.ceil( box.max.z / size ) + 1, origin.z + resolution );

			if ( x1 > x0 && y1 > y0 && z1 > z0 ) {

				// over the budget the level keeps its box for a later update

				if ( level > 0 && this.stats.voxelizedVoxels + ( x1 - x0 ) * ( y1 - y0 ) * ( z1 - z0 ) > this.maxDirtyVoxels ) continue;

				this._voxelize( renderer, level, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, false );
				voxelized = true;

			}

			box.makeEmpty();

		}

		return voxelized;

	}

	/**
	 * Centers the levels on the given position and voxelizes the slabs that entered them.
	 * Call after `voxelizeScene()` and before injecting lighting.
	 *
	 * @param {WebGPURenderer} renderer - The initialized renderer.
	 * @param {Vector3} position - The world position the clipmap follows.
	 */
	updateLevels( renderer, position ) {

		const resolution = this._resolution;

		if ( this.voxelSizeNode.value !== this.voxelSize ) {

			this.voxelSizeNode.value = this.voxelSize;
			this._levelValid.fill( false );

		}

		this.centerNode.value.copy( position );

		for ( let level = 0; level < this._levelCount; level ++ ) {

			const origin = this._origins[ level ];

			// snapping to two voxels keeps the level aligned with the voxels of the next one

			_origin.copy( position ).divideScalar( this.voxelSize * 2 ** ( level + 1 ) ).floor().multiplyScalar( 2 ).subScalar( resolution / 2 );

			const dx = _origin.x - origin.x, dy = _origin.y - origin.y, dz = _origin.z - origin.z;
			const { x, y, z } = origin.copy( _origin );

			if ( this._levelValid[ level ] === false || Math.max( Math.abs( dx ), Math.abs( dy ), Math.abs( dz ) ) >= resolution ) {

				this._voxelize( renderer, level, x, y, z, resolution, resolution, resolution );

			} else {

				// one slab per axis the level moved along

				if ( dx !== 0 ) this._voxelize( renderer, level, dx > 0 ? x + resolution - dx : x, y, z, Math.abs( dx ), resolution, resolution );
				if ( dy !== 0 ) this._voxelize( renderer, level, x, dy > 0 ? y + resolution - dy : y, z, resolution, Math.abs( dy ), resolution );
				if ( dz !== 0 ) this._voxelize( renderer, level, x, y, dz > 0 ? z + resolution - dz : z, resolution, resolution, Math.abs( dz ) );

			}

			if ( this._levelValid[ level ] && this._levelValid[ level + 1 ] && ( dx !== 0 || dy !== 0 || dz !== 0 ) ) {

				// Restore the native coarse opacity for cells whose fine children just left.
				const size = 2 * Math.floor( resolution / 4 );
				const ox = Math.ceil( ( x - dx ) / 2 ), oy = Math.ceil( ( y - dy ) / 2 ), oz = Math.ceil( ( z - dz ) / 2 );
				const sx = Math.min( Math.abs( dx ) / 2, size ), sy = Math.min( Math.abs( dy ) / 2, size ), sz = Math.min( Math.abs( dz ) / 2, size );
				const { resolve } = this._getKernels();

				if ( sx > 0 ) renderer.compute( resolve, this._setRegion( level + 1, dx > 0 ? ox : ox + size - sx, oy, oz, sx, size, size ) );
				if ( sy > 0 ) renderer.compute( resolve, this._setRegion( level + 1, ox, dy > 0 ? oy : oy + size - sy, oz, size, sy, size ) );
				if ( sz > 0 ) renderer.compute( resolve, this._setRegion( level + 1, ox, oy, dz > 0 ? oz : oz + size - sz, size, size, sz ) );

			}

			this._levelValid[ level ] = true;

		}

	}

	_setRegion( level, x, y, z, sx, sy, sz ) {

		const count = sx * sy * sz;

		this._levelNode.value = level;

		if ( level > 0 ) this._innerMinNode.value.copy( this._origins[ level - 1 ] ).multiplyScalar( 0.5 ).ceil();

		this._regionMinNode.value.set( x, y, z );
		this._regionSizeNode.value.set( sx, sy, sz );
		this._regionCountNode.value = count;

		return count;

	}

	_voxelize( renderer, level, x, y, z, sx, sy, sz, staticLayer = true ) {

		const kernels = this._getKernels();
		const count = this._setRegion( level, x, y, z, sx, sy, sz );

		this.stats.voxelizedVoxels += count;

		if ( staticLayer ) this._voxelizeLayer( renderer, count, 0, 0, this._staticCount );

		if ( this._dynamicCount > 0 ) this._voxelizeLayer( renderer, count, this._voxelCount, this._staticCount, this._dynamicCount );

		renderer.compute( kernels.resolve, count );

		// the next level takes its opacity in this box from the voxels just written

		if ( level + 1 < this._levelCount && this._levelValid[ level + 1 ] === true ) {

			const origin = this._origins[ level + 1 ];
			const resolution = this._resolution;
			const x0 = Math.max( Math.floor( x / 2 ), origin.x ), x1 = Math.min( Math.ceil( ( x + sx ) / 2 ), origin.x + resolution );
			const y0 = Math.max( Math.floor( y / 2 ), origin.y ), y1 = Math.min( Math.ceil( ( y + sy ) / 2 ), origin.y + resolution );
			const z0 = Math.max( Math.floor( z / 2 ), origin.z ), z1 = Math.min( Math.ceil( ( z + sz ) / 2 ), origin.z + resolution );

			if ( x1 > x0 && y1 > y0 && z1 > z0 ) renderer.compute( kernels.resolve, this._setRegion( level + 1, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0 ) );

		}

		// static voxels that entered the clipmap start from their direct light

		if ( staticLayer ) this._regions.push( level, x, y, z, sx, sy, sz );

	}

	_voxelizeLayer( renderer, count, layer, triangleStart, triangleCount ) {

		const kernels = this._getKernels();

		this._layerNode.value = layer;
		this._triangleStartNode.value = triangleStart;
		this._triangleCountNode.value = triangleCount;

		renderer.compute( kernels.clear, count );

		if ( triangleCount > 0 ) renderer.compute( kernels.voxelize, triangleCount );

		this.stats.voxelizedTriangles += triangleCount;

	}

	_allocateGrid() {

		this._disposeGrid();

		const resolution = this._resolution = this.resolution;
		const levelCount = this._levelCount = this.levelCount = Math.min( this.levelCount, MAX_LEVELS );
		const voxelCount = this._voxelCount = levelCount * resolution ** 3;

		this.resolutionNode.value = resolution;
		this.levelCountNode.value = levelCount;
		this._useDirectionalRadiance = this.directionalRadiance;

		// levels are stacked along z, each with a guard slice on both sides for the toroidal filtering

		const depth = levelCount * ( resolution + 2 );

		this.opacityTexture = this._createTexture( 'VXGI.Opacity', UnsignedByteType, resolution, depth );
		this._radianceTextures[ 0 ] = this._createTexture( 'VXGI.Radiance', HalfFloatType, resolution, depth );
		this._radianceTextures[ 1 ] = this._createTexture( 'VXGI.RadiancePingPong', HalfFloatType, resolution, depth );
		this._directTexture = this._createTexture( 'VXGI.Direct', HalfFloatType, resolution, depth );

		this.opacityNode.value = this.opacityTexture;
		this.radianceNode.value = this.radianceTexture;

		for ( let bank = 0; bank < 2; bank ++ ) {

			const levels = this._useDirectionalRadiance ? Math.floor( ( levelCount - bank ) / 2 ) : 0;
			const size = resolution / 2;
			const atlas = levels > 0 ? this._createTexture( `VXGI.Directional.${ bank }`, HalfFloatType, size * 3, levels * size, size * 2 ) : null;
			this._directionalTextures[ bank ] = atlas;
			this.directionalNodes[ bank ].value = atlas ?? this.opacityTexture;

		}

		this._occupancyAttribute = new StorageBufferAttribute( voxelCount * 2, 1, Uint32Array );
		this._triangleIdAttribute = new StorageBufferAttribute( voxelCount * 2, 1, Uint32Array );

	}

	_createTexture( name, type, width, depth, height = width ) {

		const texture = new Storage3DTexture( width, height, depth );
		texture.name = name;
		texture.type = type;
		texture.format = RGBAFormat;
		texture.generateMipmaps = false;
		texture.minFilter = texture.magFilter = LinearFilter;
		texture.wrapS = texture.wrapT = RepeatWrapping;
		texture.wrapR = ClampToEdgeWrapping;

		return texture;

	}

	_disposeGrid() {

		this._disposeKernels();

		this.opacityTexture.dispose();

		for ( let bank = 0; bank < 2; bank ++ ) {

			this._directionalTextures[ bank ]?.dispose();
			this._directionalTextures[ bank ] = null;

		}

		this._radianceTextures[ 0 ].dispose();

		if ( this._directTexture !== null ) {

			this._radianceTextures[ 1 ].dispose();
			this._directTexture.dispose();
			this._occupancyAttribute.dispose();
			this._triangleIdAttribute.dispose();

			this._radianceTextures[ 1 ] = null;
			this._directTexture = null;
			this._occupancyAttribute = null;
			this._triangleIdAttribute = null;

		}

		if ( this._triangleAttribute !== null ) {

			this._triangleAttribute.dispose();
			this._matrixAttribute.dispose();

			this._triangleAttribute = null;
			this._trianglesNode = null;
			this._matrixAttribute = null;
			this._matricesNode = null;

		}

		this._resolution = 0;
		this._levelCount = 0;
		this._radianceIndex = - 1;

	}

	// lighting

	_collectLights( renderer, scene ) {

		const lights = this._lightsArray;
		const capacity = lights.length;
		let count = 0;
		let key = renderer.shadowMap.enabled ? 'S' : 'N';

		this._lightTypes.length = 0;
		this._lightShadows.length = 0;

		scene.traverseVisible( ( object ) => {

			if ( object.isLight !== true || count >= this.maxLights ) return;

			let type;

			if ( object.isDirectionalLight === true ) type = 0;
			else if ( object.isSpotLight === true ) type = 2;
			else if ( object.isPointLight === true ) type = 1;
			else return;

			if ( count * 4 === lights.length ) {

				lights.push( new Vector4(), new Vector4(), new Vector4(), new Vector4() );
				this._shadowMatrices.push( uniform( new Matrix4() ) );
				this._shadowParams.push( uniform( new Vector4() ) );

			}

			const l0 = lights[ count * 4 ], l1 = lights[ count * 4 + 1 ], l2 = lights[ count * 4 + 2 ], l3 = lights[ count * 4 + 3 ];

			_position.setFromMatrixPosition( object.matrixWorld );
			l0.set( _position.x, _position.y, _position.z, type );

			if ( type === 0 || type === 2 ) {

				_target.setFromMatrixPosition( object.target.matrixWorld );

				if ( type === 0 ) {

					_target.subVectors( _position, _target ).normalize(); // direction towards the light

				} else {

					_target.subVectors( _target, _position ).normalize(); // spot axis

				}

			} else {

				_target.set( 0, 0, 0 );

			}

			l1.set( _target.x, _target.y, _target.z, object.distance || 0 );

			const color = object.color, intensity = object.intensity;
			l2.set( color.r * intensity, color.g * intensity, color.b * intensity, object.decay !== undefined ? object.decay : 2 );

			// the light's shadow map is used for the injected visibility when available

			let shadowTexture = null;

			if ( object.castShadow === true && renderer.shadowMap.enabled === true && object.shadow.map !== null && object.shadow.map.depthTexture !== undefined ) {

				const shadow = object.shadow;

				shadowTexture = shadow.map.depthTexture;
				this._shadowMatrices[ count ].value.copy( shadow.matrix );
				this._shadowParams[ count ].value.set( shadow.bias, shadow.camera.near, shadow.camera.far, 0 );

			}

			this._lightTypes.push( type );
			this._lightShadows.push( shadowTexture );

			if ( type === 2 ) {

				l3.set( Math.cos( object.angle ), Math.cos( object.angle * ( 1 - object.penumbra ) ), 0, 0 );

			} else {

				l3.set( 0, 0, 0, 0 );

			}

			key += `|${ type },${ l0.x.toFixed( 3 ) },${ l0.y.toFixed( 3 ) },${ l0.z.toFixed( 3 ) },${ l1.x.toFixed( 4 ) },${ l1.y.toFixed( 4 ) },${ l1.z.toFixed( 4 ) },${ l1.w },${ l2.x.toFixed( 3 ) },${ l2.y.toFixed( 3 ) },${ l2.z.toFixed( 3 ) },${ l2.w },${ l3.x.toFixed( 4 ) },${ l3.y.toFixed( 4 ) },${ shadowTexture !== null ? shadowTexture.uuid : '-' }`;

			count ++;

		} );

		if ( lights.length !== capacity ) this._lightsNode = uniformArray( lights, 'vec4' );

		this._lightCountNode.value = count;

		// injection parameters that are baked into the cached radiance

		key += `|${ this.shadowConeAngle.value },${ this.stepScale.value },${ this.maxDistance.value }`;

		if ( this._environment !== null ) key += `|${ this._environment.version },${ this.environmentIntensity.value }`;

		// the inject kernels are specialized for the set of lights and their shadow maps

		this._lightsKey = this._lightTypes.map( ( type, i ) => type + ':' + ( this._lightShadows[ i ] !== null ? this._lightShadows[ i ].uuid : '-' ) ).join( '|' );

		return key;

	}

	/**
	 * Updates direct and emissive light in all levels when the cached inputs change. Preserve
	 * indirect radiance to use it as the input to the next bounce. Call after `updateLevels()`.
	 *
	 * @param {WebGPURenderer} renderer - The initialized renderer.
	 * @param {Scene} scene - The scene containing the lights.
	 * @param {boolean} [force=false] - Whether to update even when the lighting cache is current.
	 * @param {boolean} [preserveIndirect=false] - Whether to keep the previous radiance once it has been initialized.
	 * @return {boolean} Whether lighting was injected.
	 */
	updateDirectLight( renderer, scene, force = false, preserveIndirect = false ) {

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();

		let lightKey = this._collectLights( renderer, scene );

		// A fixed solve also needs to restart when its bounce settings change.
		if ( ! preserveIndirect ) lightKey += `|${ this.bounces },${ this.bounceConeAngle.value }`;

		if ( force === false && this.lightingNeedsUpdate === false && lightKey === this._lightKey ) return false;

		const seedRadiance = ! preserveIndirect || this._radianceIndex === - 1;
		const resolution = this._resolution;

		for ( let level = 0; level < this._levelCount; level ++ ) {

			const { x, y, z } = this._origins[ level ];

			this._inject( renderer, seedRadiance, level, x, y, z, resolution, resolution, resolution );

		}

		if ( this._radianceIndex === - 1 ) this._radianceIndex = 0;

		this.radianceNode.value = this.radianceTexture;

		if ( seedRadiance ) this._filterRadiance( renderer );

		this._lightKey = lightKey;
		this.lightingNeedsUpdate = false;

		return true;

	}

	/**
	 * Computes one indirect bounce from the current radiance. In continuous mode the bounce
	 * is accumulated into the current radiance. Call after `updateDirectLight()`.
	 *
	 * @param {WebGPURenderer} renderer - The initialized renderer.
	 * @param {number} [frameId] - The sample seed of the continuous mode. Defaults to advancing the bounce counter.
	 */
	bounceIndirectLight( renderer, frameId = this._bounceFrame.value + 1 ) {

		const target = 1 - this._radianceIndex;
		const kernel = this._getKernels().bounce[ target ];
		const resolution = this._resolution;

		this._continuousNode.value = this.continuous;
		this._bounceFrame.value = this.continuous ? frameId >>> 0 : 0;

		// the levels above the finest one take turns, their bounce weighs as much as the bounces it stands for

		const interval = this.continuous ? Math.max( 1, Math.round( this.coarseUpdateInterval ) ) : 1;
		const factor = Math.min( Math.max( this.continuousAccumulationFactor.value, 0 ), 1 );

		for ( let level = 0; level < this._levelCount; level ++ ) {

			const { x, y, z } = this._origins[ level ];
			const trace = level === 0 || ( this._bounceFrame.value + level ) % interval === 0;
			const count = this._setRegion( level, x, y, z, resolution, resolution, resolution );

			this._traceNode.value = trace;
			this._accumulationNode.value = level === 0 ? factor : 1 - ( 1 - factor ) ** interval;

			renderer.compute( kernel, count );

			if ( trace ) this.stats.tracedVoxels += count;

		}

		this._radianceIndex = target;
		this.radianceNode.value = this.radianceTexture;
		this._filterRadiance( renderer );

	}

	_filterRadiance( renderer ) {

		if ( ! this._useDirectionalRadiance || this._levelCount < 2 ) return;

		const kernels = this._getKernels().filter;
		// Use only complete pairs if the finer level begins on an odd voxel.
		const size = 2 * Math.floor( this._resolution / 4 );

		for ( let level = 1; level < this._levelCount; level ++ ) {

			const { x, y, z } = this._directionalOrigins[ level ].copy( this._origins[ level - 1 ] ).multiplyScalar( 0.5 ).ceil();
			const count = this._setRegion( level, x, y, z, size, size, size );

			// Level one only reads finest-level voxels. Later levels read the opposite bank.
			renderer.compute( kernels[ level === 1 ? 0 : 1 + level % 2 ], count );

		}

	}

	_inject( renderer, seedRadiance, level, x, y, z, sx, sy, sz ) {

		const kernels = this._getKernels();
		const mode = seedRadiance ? 0 : 1;

		// the inject kernels are specialized for the set of lights and their shadow maps

		if ( kernels.inject[ mode ] === null || kernels.injectKey[ mode ] !== this._lightsKey ) {

			if ( kernels.inject[ mode ] !== null ) kernels.inject[ mode ].dispose();
			kernels.inject[ mode ] = this._createInjectKernel( renderer, seedRadiance );
			kernels.injectKey[ mode ] = this._lightsKey;

		}

		const count = this._setRegion( level, x, y, z, sx, sy, sz );

		renderer.compute( kernels.inject[ mode ], count );

		this.stats.injectedVoxels += count;

	}

	// kernels

	_getKernels() {

		if ( this._kernels !== null ) return this._kernels;

		this._kernels = {
			clear: this._createClearKernel(),
			voxelize: this._createVoxelizeKernel(),
			resolve: this._createResolveKernel(),
			inject: [ null, null ],
			injectKey: [ null, null ],
			bounce: [ this._createBounceKernel( 0 ), this._createBounceKernel( 1 ) ],
			filter: this._levelCount > 1 && this._useDirectionalRadiance ? [
				this._createDirectionalFilter( 0, false ),
				this._levelCount > 2 ? this._createDirectionalFilter( 1, true ) : null,
				this._levelCount > 3 ? this._createDirectionalFilter( 0, true ) : null
			] : []
		};

		return this._kernels;

	}

	_disposeKernels() {

		if ( this._kernels === null ) return;

		const { clear, voxelize, resolve, inject, bounce, filter } = this._kernels;

		for ( const kernel of [ clear, voxelize, resolve, ...inject, ...bounce, ...filter ] ) {

			if ( kernel !== null ) kernel.dispose();

		}

		this._kernels = null;

	}

	/**
	 * Emits the addresses of a voxel of a level from its world voxel coordinates.
	 *
	 * @private
	 */
	_address( world, level = this._levelNode ) {

		const resolution = this._resolution;

		// toroidal addressing: a voxel keeps its texel while the level moves

		const texel = world.mod( resolution ).add( resolution ).mod( resolution ).toConst();
		const index = uint( level.mul( resolution ** 3 ).add( texel.x ).add( texel.y.mul( resolution ) ).add( texel.z.mul( resolution ** 2 ) ) ).toConst();
		const coords = ivec3( texel.xy, level.mul( resolution + 2 ).add( 1 ).add( texel.z ) ).toConst();

		return { texel, index, coords };

	}

	/**
	 * Emits the voxel of the current region that the kernel invocation works on.
	 *
	 * @private
	 */
	_voxel() {

		const size = ivec3( this._regionSizeNode ).toConst();
		const i = int( instanceIndex ).toConst();
		const world = ivec3( this._regionMinNode ).add( ivec3( i.mod( size.x ), i.div( size.x ).mod( size.y ), i.div( size.x.mul( size.y ) ) ) ).toConst();

		// whether the next finer level holds the voxel, which then is filtered from that level

		const inner = world.sub( ivec3( this._innerMinNode ) ).toConst();
		const overlap = 2 * Math.floor( this._resolution / 4 );
		const covered = this._levelNode.greaterThan( 0 ).and( min( inner.x, min( inner.y, inner.z ) ).greaterThanEqual( 0 ) ).and( max( inner.x, max( inner.y, inner.z ) ).lessThan( overlap ) ).toConst();

		return { world, covered, ...this._address( world ) };

	}

	/**
	 * Emits the addresses of the eight voxels of the next finer level inside a voxel.
	 *
	 * @private
	 */
	_children( world ) {

		const children = [];

		for ( let i = 0; i < 8; i ++ ) {

			children.push( this._address( world.mul( 2 ).add( ivec3( i & 1, ( i >> 1 ) & 1, ( i >> 2 ) & 1 ) ), this._levelNode.sub( 1 ) ) );

		}

		return children;

	}

	/**
	 * Emits a store into a filtered texture, which also fills the guard slices of the level.
	 *
	 * @private
	 */
	_store( texture, texel, coords, value ) {

		const resolution = this._resolution;

		textureStore( texture, coords, value );

		If( texel.z.equal( 0 ), () => {

			textureStore( texture, coords.add( ivec3( 0, 0, resolution ) ), value );

		} );

		If( texel.z.equal( resolution - 1 ), () => {

			textureStore( texture, coords.sub( ivec3( 0, 0, resolution ) ), value );

		} );

	}

	_createClearKernel() {

		const occupancy = storage( this._occupancyAttribute, 'uint' );
		const triangleIds = storage( this._triangleIdAttribute, 'uint' );

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._regionCountNode ), () => {

				const index = this._voxel().index.add( this._layerNode ).toConst();

				occupancy.element( index ).assign( uint( 0 ) );
				triangleIds.element( index ).assign( uint( 0 ) );

			} );

		} )() ).setName( 'VXGI / Clear' );

	}

	_createVoxelizeKernel() {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toAtomic();
		const triangleIds = storage( this._triangleIdAttribute, 'uint' ).toAtomic();
		const triangles = this._trianglesNode;
		const matrices = this._matricesNode;

		// sub-voxel space of the region

		const invSubVoxel = float( 2 ).div( this.voxelSizeNode.mul( exp2( float( this._levelNode ) ) ) );
		const regionMin = this._regionMinNode.mul( 2 );
		const subSize = this._regionSizeNode.mul( 2 );

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._triangleCountNode ), () => {

				const triangleIndex = instanceIndex.add( this._triangleStartNode ).toConst();
				const base = triangleIndex.mul( 5 ).toConst();

				const v0 = triangles.element( base ).toConst();
				const matrix = matrices.element( uint( v0.w ) ).toConst();
				const place = ( v ) => matrix.mul( vec4( v, 1 ) ).xyz.mul( invSubVoxel ).sub( regionMin ).toConst();

				const p0 = place( v0.xyz );
				const p1 = place( triangles.element( base.add( 1 ) ).xyz );
				const p2 = place( triangles.element( base.add( 2 ) ).xyz );

				const n = cross( p1.sub( p0 ), p2.sub( p0 ) ).toConst();
				const an = abs( n ).toConst();
				const planeNormal = normalize( n ).toConst();

				// project along the dominant axis: swizzle so the dominant axis becomes z

				const isZ = an.z.greaterThanEqual( an.x ).and( an.z.greaterThanEqual( an.y ) ).toConst();
				const isY = isZ.not().and( an.y.greaterThanEqual( an.x ) ).toConst();

				const swizzle = ( v ) => select( isZ, v.xyz, select( isY, v.zxy, v.yzx ) );

				const q0 = swizzle( p0 ).toConst();
				const q1 = swizzle( p1 ).toConst();
				const q2 = swizzle( p2 ).toConst();
				const nq = swizzle( n ).toConst();
				const sd = swizzle( subSize ).toConst();

				const qmin = min( q0, min( q1, q2 ) ).toConst();
				const qmax = max( q0, max( q1, q2 ) ).toConst();

				// the loops are clipped to the region, so a triangle outside of it costs nothing

				const i0 = int( floor( qmin.x ) ).max( 0 ).toConst();
				const i1 = int( floor( qmax.x ) ).min( int( sd.x ).sub( 1 ) ).toConst();
				const j0 = int( floor( qmin.y ) ).max( 0 ).toConst();
				const j1 = int( floor( qmax.y ) ).min( int( sd.y ).sub( 1 ) ).toConst();

				// conservative edge functions

				const areaSign = sign( nq.z ).toConst();

				const edge = ( a, b ) => {

					const normal = vec2( a.y.sub( b.y ), b.x.sub( a.x ) ).mul( areaSign ).toConst();
					const bias = float( 0.5 ).mul( abs( normal.x ).add( abs( normal.y ) ) ).toConst();

					return { a, normal, bias };

				};

				const e0 = edge( q0.xy, q1.xy );
				const e1 = edge( q1.xy, q2.xy );
				const e2 = edge( q2.xy, q0.xy );

				const halfExtent = float( 0.5 ).mul( abs( nq.x ).add( abs( nq.y ) ) ).div( abs( nq.z ) ).toConst();

				If( qmax.z.greaterThanEqual( 0 ).and( qmin.z.lessThan( sd.z ) ), () => {

					Loop( { start: i0, end: i1, type: 'int', condition: '<=', name: 'i' }, { start: j0, end: j1, type: 'int', condition: '<=', name: 'j' }, ( { i, j } ) => {

						const c = vec2( float( i ).add( 0.5 ), float( j ).add( 0.5 ) ).toConst();

						const inside = dot( e0.normal, c.sub( e0.a ) ).add( e0.bias ).greaterThanEqual( 0 )
							.and( dot( e1.normal, c.sub( e1.a ) ).add( e1.bias ).greaterThanEqual( 0 ) )
							.and( dot( e2.normal, c.sub( e2.a ) ).add( e2.bias ).greaterThanEqual( 0 ) );

						If( inside, () => {

							// depth range of the triangle plane within this column

							const wc = q0.z.sub( nq.x.mul( c.x.sub( q0.x ) ).add( nq.y.mul( c.y.sub( q0.y ) ) ).div( nq.z ) ).toConst();

							const k0 = int( floor( max( wc.sub( halfExtent ), qmin.z ) ) ).max( 0 ).toConst();
							const k1 = int( floor( min( wc.add( halfExtent ), qmax.z ) ) ).min( int( sd.z ).sub( 1 ) ).toConst();

							Loop( { start: k0, end: k1, type: 'int', condition: '<=', name: 'k' }, ( { k } ) => {

								const s = select( isZ, ivec3( i, j, k ), select( isY, ivec3( j, k, i ), ivec3( k, i, j ) ) ).toConst();

								const voxel = s.div( 2 ).toConst();
								const bit = uint( s.x.bitAnd( 1 ) ).bitOr( uint( s.y.bitAnd( 1 ) ).shiftLeft( uint( 1 ) ) ).bitOr( uint( s.z.bitAnd( 1 ) ).shiftLeft( uint( 2 ) ) ).toConst();
								const index = this._address( ivec3( this._regionMinNode ).add( voxel ) ).index.add( this._layerNode ).toConst();

								const distance = abs( dot( planeNormal, vec3( voxel ).mul( 2 ).add( 1 ).sub( p0 ) ) ).toConst();
								const closeness = uint( distance.div( Math.sqrt( 3 ) ).oneMinus().saturate().mul( CLOSENESS_LEVELS ) ).toConst();

								atomicOr( occupancy.element( index ), uint( 1 ).shiftLeft( bit ) );

								// the triangle closest to the voxel center wins, regardless of the processing order

								atomicMax( triangleIds.element( index ), closeness.shiftLeft( uint( TRIANGLE_INDEX_BITS ) ).bitOr( triangleIndex.add( 1 ) ) );

							} );

						} );

					} );

				} );

			} );

		} )() ).setName( 'VXGI / Voxelize' );

	}

	_createResolveKernel() {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toReadOnly();
		const opacityTexture = this.opacityTexture;

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._regionCountNode ), () => {

				const { world, covered, texel, index, coords } = this._voxel();

				// Collapse each projected pair into one bit and count the covered rays.
				const coverage = ( bits, shift, mask ) => float( countOneBits( bits.bitOr( bits.shiftRight( uint( shift ) ) ).bitAnd( uint( mask ) ) ) );
				const coverageX = bits => coverage( bits, 1, 0x55 );
				const coverageY = bits => coverage( bits, 2, 0x33 );
				const coverageZ = bits => coverage( bits, 4, 0x0F );
				const result = vec4( 0 ).toVar();

				If( covered, () => {

					const children = this._children( world ).map( ( child ) => this._merge( occupancy, child.index, bitOr ).toConst() );
					const child = ( x, y, z ) => children[ x + y * 2 + z * 4 ];
					let opacityX = float( 0 ), opacityY = float( 0 ), opacityZ = float( 0 ), occupied = float( 0 );

					for ( let a = 0; a < 2; a ++ ) {

						for ( let b = 0; b < 2; b ++ ) {

							opacityX = opacityX.add( coverageX( child( 0, a, b ).bitOr( child( 1, a, b ) ) ) );
							opacityY = opacityY.add( coverageY( child( a, 0, b ).bitOr( child( a, 1, b ) ) ) );
							opacityZ = opacityZ.add( coverageZ( child( a, b, 0 ).bitOr( child( a, b, 1 ) ) ) );

						}

					}

					for ( const bits of children ) occupied = occupied.add( float( countOneBits( bits ) ) );

					result.assign( vec4( opacityX.div( 16 ), opacityY.div( 16 ), opacityZ.div( 16 ), occupied.div( 64 ) ) );

				} ).Else( () => {

					const bits = this._merge( occupancy, index, bitOr ).toConst();
					result.assign( vec4( coverageX( bits ).div( 4 ), coverageY( bits ).div( 4 ), coverageZ( bits ).div( 4 ), float( countOneBits( bits ) ).div( 8 ) ) );

				} );

				this._store( opacityTexture, texel, coords, result );

			} );

		} )() ).setName( 'VXGI / Resolve' );

	}

	/**
	 * Emits the value of a voxel in the static layer merged with its value in the dynamic layer.
	 *
	 * @private
	 */
	_merge( buffer, index, operator ) {

		return operator( buffer.element( index ), buffer.element( index.add( uint( this._voxelCount ) ) ) );

	}

	/**
	 * Emits the code for reading the surface data of a voxel.
	 *
	 * @private
	 */
	_surface( triangleId ) {

		const triangles = this._trianglesNode;

		const base = triangleId.bitAnd( uint( TRIANGLE_INDEX_MASK ) ).sub( 1 ).mul( 5 ).toConst();
		const v0 = triangles.element( base ).toConst();
		const matrix = this._matricesNode.element( uint( v0.w ) ).toConst();
		const place = ( v ) => matrix.mul( vec4( v, 1 ) ).xyz.toConst();

		const a = place( v0.xyz );
		const b = place( triangles.element( base.add( 1 ) ).xyz );
		const c = place( triangles.element( base.add( 2 ) ).xyz );
		const albedo = triangles.element( base.add( 3 ) ).toConst();
		const emissive = triangles.element( base.add( 4 ) ).xyz.toConst();

		const normal = normalize( cross( b.sub( a ), c.sub( a ) ) ).toVar();
		normal.mulAssign( matrix.element( int( 3 ) ).w ); // transform handedness
		normal.assign( select( albedo.w.equal( 1 ), normal.negate(), normal ) ); // back side

		return { normal, albedo: albedo.xyz, side: albedo.w, emissive };

	}

	_createInjectKernel( renderer, seedRadiance ) {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toReadOnly();
		const triangleIds = storage( this._triangleIdAttribute, 'uint' ).toReadOnly();
		const level = float( this._levelNode );
		const voxelSize = this.voxelSizeNode.mul( exp2( level ) );
		const lights = this._lightsNode;

		const directTexture = this._directTexture;
		const radianceTextures = seedRadiance ? this._radianceTextures : [];

		const lightTypes = this._lightTypes.slice();
		const lightShadows = this._lightShadows.slice();
		const shadowMatrices = this._shadowMatrices;
		const shadowParams = this._shadowParams;
		const reversedDepth = renderer.reversedDepthBuffer === true;
		const shadowTanHalfAngle = this.shadowConeAngle.mul( 0.5 ).radians().tan();

		const trace = createConeTracer( this, { maxSteps: 256 } );

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._regionCountNode ), () => {

				const { world, texel, index, coords } = this._voxel();
				const bits = this._merge( occupancy, index, bitOr ).toConst();
				const result = vec4( 0 ).toVar();

				If( bits.notEqual( uint( 0 ) ), () => {

					const { normal, albedo, side, emissive } = this._surface( this._merge( triangleIds, index, max ) );
					const position = vec3( world ).add( 0.5 ).mul( voxelSize ).toConst();

					const irradiance = vec3( 0 ).toVar();

					// one specialized block per light; the kernel is rebuilt when the light set changes

					for ( let i = 0; i < lightTypes.length; i ++ ) {

						const type = lightTypes[ i ];
						const shadowTexture = lightShadows[ i ];

						const l0 = lights.element( i * 4 ).toConst();
						const l1 = lights.element( i * 4 + 1 ).toConst();
						const l2 = lights.element( i * 4 + 2 ).toConst();
						const l3 = lights.element( i * 4 + 3 ).toConst();

						const lightDirection = vec3( 0 ).toVar();
						const lightDistance = float( 1e10 ).toVar();
						const attenuation = float( 1 ).toVar();

						if ( type === 0 ) {

							lightDirection.assign( l1.xyz );

						} else {

							const lightVector = l0.xyz.sub( position ).toConst();
							lightDistance.assign( length( lightVector ) );
							lightDirection.assign( lightVector.div( lightDistance ) );
							attenuation.assign( getDistanceAttenuation( { lightDistance, cutoffDistance: l1.w, decayExponent: l2.w } ) );

							if ( type === 2 ) {

								attenuation.mulAssign( smoothstep( l3.x, l3.y, dot( l1.xyz, lightDirection.negate() ) ) );

							}

						}

						const ndl = dot( normal, lightDirection ).toVar();
						ndl.assign( select( side.equal( 2 ), abs( ndl ), max( ndl, 0 ) ) );

						If( ndl.greaterThan( 0 ).and( attenuation.greaterThan( 0 ) ), () => {

							const visibility = float( 1 ).toVar();
							const shadowPosition = position.add( normal.mul( voxelSize ) ).toConst();

							if ( shadowTexture === null ) {

								// no shadow map: trace a visibility cone through the volume

								const origin = position.add( normal.mul( voxelSize.mul( 1.5 ) ) );
								const occlusion = trace( origin, lightDirection, shadowTanHalfAngle, lightDistance.sub( voxelSize ), null, level );
								visibility.assign( occlusion.alpha.oneMinus() );

							} else if ( type === 1 ) {

								// point light: cube shadow map addressed by the light-to-voxel vector

								const params = shadowParams[ i ];
								const bias = params.x, near = params.y, far = params.z;

								const lightToVoxel = shadowPosition.sub( l0.xyz ).toConst();
								const absVector = abs( lightToVoxel ).toConst();
								const viewZ = max( max( absVector.x, absVector.y ), absVector.z ).toConst();

								If( viewZ.greaterThanEqual( near ).and( viewZ.lessThanEqual( far ) ), () => {

									const depth = cubeTexture( shadowTexture, normalize( lightToVoxel ) ).r; // depth cubes need an integer level, which the compute path emits by default

									if ( reversedDepth ) {

										const reference = viewZToReversedPerspectiveDepth( viewZ.negate(), near, far ).sub( bias );
										visibility.assign( select( reference.greaterThanEqual( depth ), 1, 0 ) );

									} else {

										const reference = viewZToPerspectiveDepth( viewZ.negate(), near, far ).add( bias );
										visibility.assign( select( reference.lessThanEqual( depth ), 1, 0 ) );

									}

								} );

							} else {

								// directional and spot lights: 2D shadow map addressed by the shadow matrix

								const bias = shadowParams[ i ].x;

								const clip = shadowMatrices[ i ].mul( vec4( shadowPosition, 1 ) ).toConst();
								const coord = clip.xyz.div( clip.w ).toConst();
								const uv = vec2( coord.x, coord.y.oneMinus() ).toConst();

								const inside = uv.x.greaterThanEqual( 0 ).and( uv.x.lessThanEqual( 1 ) ).and( uv.y.greaterThanEqual( 0 ) ).and( uv.y.lessThanEqual( 1 ) ).and( coord.z.greaterThanEqual( 0 ) ).and( coord.z.lessThanEqual( 1 ) ).toConst();

								If( inside, () => {

									const depth = texture( shadowTexture, uv ).r;

									if ( reversedDepth ) {

										visibility.assign( select( coord.z.sub( bias ).greaterThanEqual( depth ), 1, 0 ) );

									} else {

										visibility.assign( select( coord.z.add( bias ).lessThanEqual( depth ), 1, 0 ) );

									}

								} );

							}

							irradiance.addAssign( l2.xyz.mul( attenuation.mul( ndl ).mul( visibility ) ) );

						} );

					}

					const radiance = albedo.mul( irradiance ).div( PI ).add( emissive );
					const occupied = float( countOneBits( bits ) ).div( 8 );

					result.assign( vec4( radiance.mul( occupied ), occupied ) );

				} );

				textureStore( directTexture, coords, result );

				// a voxel that entered the clipmap starts from its direct light

				for ( const radianceTexture of radianceTextures ) this._store( radianceTexture, texel, coords, result );

			} );

		} )() ).setName( 'VXGI / Inject' );

	}

	_createDirectionalFilter( bank, readFiner ) {

		const size = this._resolution / 2;
		const usableSize = 2 * Math.floor( size / 2 );
		const target = this._directionalTextures[ bank ];
		const fineAtlas = this.directionalNodes[ 1 - bank ];

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._regionCountNode ), () => {

				const { world } = this._voxel();
				const local = world.sub( ivec3( this._regionMinNode ) ).toConst();
				const level = this._levelNode;
				const slot = level.sub( 1 ).div( 2 );
				const fineSlot = level.sub( 2 ).div( 2 );
				const fineOrigin = ivec3( this.directionalOriginsNode.element( level.sub( 1 ) ) );
				const children = this._children( world ).map( ( { coords }, i ) => {

					const fineLocal = world.mul( 2 ).add( ivec3( i & 1, ( i >> 1 ) & 1, ( i >> 2 ) & 1 ) ).sub( fineOrigin ).toConst();
					const radiance = this.radianceNode.load( coords ).level( 0 ).toConst();
					const opacity = this.opacityNode.load( coords ).level( 0 ).xyz.toConst();

					return { fineLocal, radiance, opacity };

				} );

				// Use the finer atlas only for blocks fully inside its overlap.
				const fineLocal = children[ 0 ].fineLocal;
				const useFine = min( fineLocal.x, min( fineLocal.y, fineLocal.z ) ).greaterThanEqual( 0 )
					.and( max( fineLocal.x, max( fineLocal.y, fineLocal.z ) ).lessThan( usableSize - 1 ) ).toConst();

				for ( let axis = 0; axis < 3; axis ++ ) {

					const axisBit = 1 << axis;
					const isotropic = children.map( ( { radiance, opacity } ) => {

						const alpha = opacity[ 'xyz'[ axis ] ];
						return vec4( radiance.rgb.mul( alpha.div( max( radiance.a, 1e-4 ) ) ), alpha );

					} );

					for ( let sign = 0; sign < 2; sign ++ ) {

						const offset = ( layer ) => ivec3( axis * size, sign * size, layer.mul( size ) );
						const samples = isotropic.map( ( value ) => value.toVar() );

						if ( readFiner ) {

							If( useFine, () => {

								for ( let i = 0; i < 8; i ++ ) {

									const coords = children[ i ].fineLocal.add( offset( fineSlot ) );
									samples[ i ].assign( fineAtlas.load( coords ).level( 0 ) );

								}

							} );

						}

						let sum = vec4( 0 );

						for ( let i = 0; i < 8; i ++ ) {

							if ( ( i & axisBit ) !== 0 ) continue;

							const near = samples[ i | ( sign * axisBit ) ];
							const far = samples[ i | ( ( 1 - sign ) * axisBit ) ];
							sum = sum.add( near.add( far.mul( near.a.oneMinus() ) ) );

						}

						textureStore( target, local.add( offset( slot ) ), sum.mul( 0.25 ) );

					}

				}

			} );

		} )() ).setName( 'VXGI / Filter Directional Radiance' );

	}

	_createBounceKernel( index ) {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toReadOnly();
		const triangleIds = storage( this._triangleIdAttribute, 'uint' ).toReadOnly();
		const level = float( this._levelNode );
		const voxelSize = this.voxelSizeNode.mul( exp2( level ) );

		const direct = texture3D( this._directTexture );
		const source = texture3D( this._radianceTextures[ 1 - index ] );
		const targetTexture = this._radianceTextures[ index ];

		const trace = createConeTracer( this, { radianceNode: source } );
		const traceDistance = this._traceDistance;
		const tanHalfAngle = this.bounceConeAngle.mul( 0.5 ).radians().tan();
		const coneCount = select( this._continuousNode, max( this.continuousTracesPerBounce, uint( 1 ) ), uint( BOUNCE_CONE_COUNT ) );
		const stochastic = coneCount.equal( 1 );

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( this._regionCountNode ), () => {

				const { world, covered, texel, index, coords } = this._voxel();
				const bits = this._merge( occupancy, index, bitOr ).toConst();
				const result = vec4( 0 ).toVar();

				If( covered, () => {

					for ( const child of this._children( world ) ) result.addAssign( source.load( child.coords ).level( 0 ).mul( 0.125 ) );

				} ).ElseIf( bits.notEqual( uint( 0 ) ), () => {

					const { normal, albedo } = this._surface( this._merge( triangleIds, index, max ) );
					const position = vec3( world ).add( 0.5 ).mul( voxelSize ).toConst();

					const directRadiance = direct.load( coords ).level( 0 ).toConst();
					const previous = source.load( coords ).level( 0 ).toConst();

					// a level that waits for its turn keeps its radiance, voxels that were empty have none

					If( this._traceNode.not().and( previous.a.greaterThan( 0 ) ), () => {

						result.assign( previous );

					} ).Else( () => {

						const seed = index.add( this._bounceFrame.mul( uint( 0x9e3779b9 ) ) ).toConst();
						const rotation = hash( seed ).toConst();
						const elevation = select( stochastic, hash( seed.add( uint( 0x85ebca6b ) ) ), 0.5 ).toConst();
						const origin = position.add( normal.mul( voxelSize.mul( 1.5 ) ) ).toConst();

						// a voxel gathers from its own level and coarser ones, finer voxels around it would occlude it

						const { color } = gather( trace, origin, normal, coneCount, tanHalfAngle, traceDistance, rotation, elevation, null, level );

						const bounce = albedo.mul( color );

						result.assign( vec4( directRadiance.rgb.add( bounce.mul( directRadiance.a ) ), directRadiance.a ) );

						If( this._continuousNode, () => {

							// a voxel that was empty has no history to blend with

							result.rgb.assign( mix( previous.rgb, result.rgb, select( previous.a.greaterThan( 0 ), this._accumulationNode, 1 ) ) );

						} );

					} );

				} );

				this._store( targetTexture, texel, coords, result );

			} );

		} )() ).setName( 'VXGI / Bounce' );

	}

}

export { VXGIVolume };
