import { Box3, ClampToEdgeWrapping, HalfFloatType, Layers, Matrix4, NearestFilter, RGBAFormat, Storage3DTexture, StorageBufferAttribute, Vector3, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, PI, abs, atomicAdd, atomicMax, atomicOr, ceil, computeKernel, countOneBits, cross, cubeTexture, dot, exp2, float, floor, getDistanceAttenuation, instanceIndex, int, ivec3, length, log2, max, min, normalize, select, sign, smoothstep, step, storage, texture, texture3D, textureStore, uint, uniform, vec2, vec3, vec4, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from 'three/tsl';

import { collectSceneTriangles, computeSceneBounds, TRIANGLE_STRIDE } from './VoxelSceneCollector.js';

const TRIANGLE_INDEX_BITS = 26;
const TRIANGLE_INDEX_MASK = 2 ** TRIANGLE_INDEX_BITS - 1;
const CLOSENESS_LEVELS = 63;
const DIRECTIONAL = 0, POINT = 1, SPOT = 2;

const _previous = /*@__PURE__*/ new Vector3();
const _position = /*@__PURE__*/ new Vector3();
const _vector3 = /*@__PURE__*/ new Vector3();
const _vector4 = /*@__PURE__*/ new Vector4();

function assign( target, value ) {

	if ( target.equals( value ) ) return false;

	target.copy( value );

	return true;

}

// The light a surface receives from a light without its color and shadow.

function getLightStrength( light, position, normal, side ) {

	const { type, falloff } = light;

	const lightVector = ( type === DIRECTIONAL ? light.direction : light.position.sub( position ) ).toConst();
	const direction = normalize( lightVector ).toConst();
	const distance = type === DIRECTIONAL ? float( 1e10 ) : length( lightVector ).toConst();
	const cosine = dot( normal, direction ).toConst();
	const strength = select( side.equal( 2 ), abs( cosine ), max( cosine, 0 ) ).toVar(); // 2 is double sided

	if ( type !== DIRECTIONAL ) strength.mulAssign( getDistanceAttenuation( { lightDistance: distance, cutoffDistance: falloff.x, decayExponent: falloff.y } ) );
	if ( type === SPOT ) strength.mulAssign( smoothstep( falloff.z, falloff.w, dot( light.direction, direction ) ) );

	return { direction, distance, strength };

}

// Compares a position with the shadow map of a light. Positions outside of it are lit.

function getShadowVisibility( renderer, { type, position: lightPosition, shadowMap, shadowMatrix, shadowParams }, position ) {

	const { x: bias, y: near, z: far } = shadowParams;
	const isReversed = renderer.reversedDepthBuffer === true;
	const compare = ( depth, stored ) => isReversed ? depth.sub( bias ).greaterThanEqual( stored ) : depth.add( bias ).lessThanEqual( stored );

	let isInside, isLit;

	if ( type === POINT ) {

		const vector = position.sub( lightPosition ).toConst();
		const extent = abs( vector ).toConst();
		const distance = max( extent.x, extent.y, extent.z ).toConst();
		const depth = ( isReversed ? viewZToReversedPerspectiveDepth : viewZToPerspectiveDepth )( distance.negate(), near, far );

		isInside = distance.greaterThanEqual( near ).and( distance.lessThanEqual( far ) );
		isLit = compare( depth, cubeTexture( shadowMap, normalize( vector ) ).r );

	} else {

		const clip = shadowMatrix.mul( vec4( position, 1 ) ).toConst();
		const coord = clip.xyz.div( clip.w ).toConst();

		isInside = coord.greaterThanEqual( vec3( 0 ) ).all().and( coord.lessThanEqual( vec3( 1 ) ).all() );
		isLit = compare( coord.z, texture( shadowMap, vec2( coord.x, coord.y.oneMinus() ) ).r );

	}

	return select( isInside.and( isLit.not() ), 0, 1 );

}

/**
 * A voxel clipmap: the surfaces of a scene and their direct light in nested voxel grids around a point.
 *
 * It gives compute and fragment shaders a scene of any size to trace rays through, with small voxels close
 * to the camera and a fixed amount of memory. This suits global illumination, ambient occlusion, reflections,
 * soft shadows, fog and particle collisions.
 *
 * Every level has the same resolution and twice the voxel size of the previous one. The levels are
 * addressed toroidally, so only the slabs that enter a level are voxelized and lit when the clipmap moves.
 * A voxel holds the occupancy of its 2x2x2 sub-voxels and the triangle closest to its center.
 * The interior of closed meshes with opaque, single-sided materials is filled.
 *
 * The visibility of a light comes from its shadow map, or from a ray through the voxels if it has none.
 * A triangle has a single albedo, read from the texture at its center.
 *
 * ```js
 * const clipmap = new VoxelClipmap( { resolution: 64, levelCount: 6, voxelSize: 0.125 } );
 *
 * // in a shader
 * clipmap.march( origin, direction, ( { getDirect } ) => {
 *
 * 	color.assign( getDirect() );
 * 	Break();
 *
 * } );
 *
 * // in the animation loop
 * clipmap.update( renderer, scene, camera );
 * ```
 *
 * Note: This class can only be used with `WebGPURenderer` and a WebGPU backend.
 *
 * References:
 * - {@link https://on-demand.gputechconf.com/gtc/2014/presentations/S4552-rt-voxel-based-global-illumination-gpus.pdf}:
 *   Panteleev, Practical Real-Time Voxel-Based Global Illumination for Current GPUs, GTC 2014.
 * - {@link https://doi.org/10.1145/1882261.1866201}: Schwarz and Seidel, Fast Parallel Surface and Solid
 *   Voxelization on GPUs, ACM Transactions on Graphics 2010.
 *
 * @three_import import { VoxelClipmap } from 'three/addons/lighting/VoxelClipmap.js';
 */
class VoxelClipmap {

	/**
	 * Constructs a new voxel clipmap.
	 *
	 * @param {Object} [options={}] - The options.
	 * @param {number} [options.resolution=64] - The number of voxels along each axis of a level. Must be a multiple of 4.
	 * @param {number} [options.levelCount=6] - The number of levels.
	 * @param {number} [options.voxelSize=0.125] - The voxel size of the finest level in world units.
	 */
	constructor( { resolution = 64, levelCount = 6, voxelSize = 0.125 } = {} ) {

		/**
		 * The number of voxels along each axis of a level.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.resolution = resolution;

		/**
		 * The number of levels.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.levelCount = levelCount;

		/**
		 * The voxel size of the finest level in world units.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.voxelSize = voxelSize;

		/**
		 * Only meshes that pass this layer test are voxelized.
		 *
		 * @type {Layers}
		 */
		this.layers = new Layers();

		/**
		 * Set to `true` to voxelize the scene again in the next update, e.g. after a mesh moved.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.needsUpdate = true;

		/**
		 * Set to true before update() to refresh direct light, e.g. after a shadow map changed.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.lightingNeedsUpdate = false;

		/**
		 * Increases when the light of all voxels was updated.
		 *
		 * @type {number}
		 * @readonly
		 * @default 0
		 */
		this.lightVersion = 0;

		/**
		 * Increases when the scene was voxelized again. Nodes that read the voxels must then be built again.
		 *
		 * @type {number}
		 * @readonly
		 * @default 0
		 */
		this.version = 0;

		/**
		 * The position the levels are centered on in world space.
		 *
		 * @type {UniformNode<vec3>}
		 * @readonly
		 */
		this.center = uniform( new Vector3() );

		/**
		 * The bounds of the voxelized scene in world space with a voxel around them. Rays end where they leave them.
		 *
		 * @type {Box3}
		 * @readonly
		 */
		this.bounds = new Box3();

		const voxelCount = levelCount * resolution ** 3;

		this._occupancyAttribute = new StorageBufferAttribute( voxelCount, 1, Uint32Array );
		this._triangleIdAttribute = new StorageBufferAttribute( voxelCount, 1, Uint32Array );

		// shared by all reads of a shader, which then needs one binding for each

		this._occupancyNode = storage( this._occupancyAttribute, 'uint' ).toReadOnly();
		this._triangleIdNode = storage( this._triangleIdAttribute, 'uint' ).toReadOnly();
		this._triangleAttribute = null;
		this._trianglesNode = null;
		this._triangleCount = 0;

		// the levels are stacked along z

		const directTexture = new Storage3DTexture( resolution, resolution, resolution * levelCount );
		directTexture.name = 'VoxelClipmap.Direct';
		directTexture.type = HalfFloatType;
		directTexture.format = RGBAFormat;
		directTexture.generateMipmaps = false;
		directTexture.minFilter = directTexture.magFilter = NearestFilter;
		directTexture.wrapS = directTexture.wrapT = directTexture.wrapR = ClampToEdgeWrapping;
		this._directTexture = directTexture;

		// the minimum corner of each level in its own voxels

		this._origins = Array.from( { length: levelCount }, () => new Vector3() );
		this._isValid = false;

		// the box of voxels a kernel runs on

		this._level = uniform( 0, 'int' );
		this._regionMin = uniform( new Vector3() );
		this._regionSize = uniform( new Vector3() );

		this._boundsMin = uniform( this.bounds.min );
		this._boundsMax = uniform( this.bounds.max );

		// Signed crossings per sub-voxel. Reuse the same scratch buffer for every region.

		this._windingAttribute = new StorageBufferAttribute( resolution ** 3 * 8, 1, Int32Array );
		this._fillKernel = this._createFillKernel();
		this._clearKernel = this._createClearKernel();
		this._voxelizeKernel = null;
		this._lightKernel = null;

		this._lights = [];
		this._isRelightPending = false;
		this._regions = [];

	}

	/**
	 * Centers the levels on an object, and voxelizes and lights what changed.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {Object3D} center - The object the levels follow, usually the camera.
	 */
	update( renderer, scene, center ) {

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();

		const geometryChanged = this.needsUpdate;

		if ( geometryChanged ) this._collectTriangles( scene );

		const hasChanged = this._collectLights( renderer, scene );
		const isRelit = this.lightingNeedsUpdate || this._isRelightPending || geometryChanged || hasChanged;

		if ( this._lightKernel === null ) this._lightKernel = this._createLightKernel( renderer );

		// Shadow maps follow moved lights and casters when the scene is rendered.

		this.lightingNeedsUpdate = false;
		this._isRelightPending = hasChanged || ( geometryChanged && this._lights.some( light => light.shadowMap !== null ) );

		this._updateLevels( renderer, center.getWorldPosition( _position ), isRelit === false );

		if ( isRelit ) {

			const { resolution } = this;
			const regions = this._regions;

			this.lightVersion ++;

			regions.length = 0;

			for ( let level = 0; level < this.levelCount; level ++ ) {

				const { x, y, z } = this._origins[ level ];

				regions.push( level, x, y, z, resolution, resolution, resolution );

				renderer.compute( this._lightKernel, this._setRegion( regions, level * 7 ) );

			}

		}

	}

	/**
	 * Computes the bounds of a level in world space.
	 *
	 * @param {number} level - The level.
	 * @param {Box3} target - The target box.
	 * @return {Box3} The bounds.
	 */
	getLevelBounds( level, target ) {

		const size = this.voxelSize * 2 ** level;

		target.min.copy( this._origins[ level ] );
		target.max.copy( target.min ).addScalar( this.resolution );
		target.min.multiplyScalar( size );
		target.max.multiplyScalar( size );

		return target;

	}

	/**
	 * Returns the minimum corner of a level in its own voxels.
	 *
	 * @param {number} level - The level.
	 * @param {Vector3} target - The target vector.
	 * @return {Vector3} The minimum corner.
	 */
	getLevelOrigin( level, target ) {

		return target.copy( this._origins[ level ] );

	}

	/**
	 * Appends the boxes of voxels that entered a level since its minimum corner was at another position.
	 *
	 * @param {number} level - The level.
	 * @param {Vector3} previous - The former minimum corner of the level in its own voxels.
	 * @param {Array<number>} target - Receives the level, the minimum corner and the size of each box in voxels.
	 * @param {Vector3} [current] - Override the current corner to compute the reverse motion.
	 */
	getEnteredRegions( level, previous, target, current = this._origins[ level ] ) {

		const { resolution } = this;
		const { x, y, z } = current;
		const dx = x - previous.x, dy = y - previous.y, dz = z - previous.z;

		if ( Math.max( Math.abs( dx ), Math.abs( dy ), Math.abs( dz ) ) >= resolution ) {

			target.push( level, x, y, z, resolution, resolution, resolution );

		} else {

			// one slab per axis the level moved along

			if ( dx !== 0 ) target.push( level, dx > 0 ? x + resolution - dx : x, y, z, Math.abs( dx ), resolution, resolution );
			if ( dy !== 0 ) target.push( level, x, dy > 0 ? y + resolution - dy : y, z, resolution, Math.abs( dy ), resolution );
			if ( dz !== 0 ) target.push( level, x, y, dz > 0 ? z + resolution - dz : z, resolution, resolution, Math.abs( dz ) );

		}

	}

	/**
	 * Returns the finest level that holds a position.
	 *
	 * @param {Node<vec3>} position - The position in world space.
	 * @param {number} [margin=2] - The voxels at the border of a level that are left out, at least the two the levels are snapped to.
	 * @return {Node<float>} The level, which exceeds the coarsest one outside of the clipmap.
	 */
	getLevel( position, margin = 2 ) {

		return ceil( this.getLevelExponent( position, margin ) ).max( 0 );

	}

	/**
	 * Returns the level of a position before it is rounded up, which is negative inside of the finest level.
	 *
	 * @param {Node<vec3>} position - The position in world space.
	 * @param {number} [margin=2] - The voxels at the border of a level that are left out.
	 * @return {Node<float>} The continuous level.
	 */
	getLevelExponent( position, margin = 2 ) {

		const offset = abs( position.sub( this.center ) ).toConst();

		return log2( max( offset.x, offset.y, offset.z, 1e-6 ).div( ( this.resolution / 2 - margin ) * this.voxelSize ) );

	}

	/**
	 * Returns the size of the voxels of a level.
	 *
	 * @param {Node<float>} level - The level.
	 * @return {Node<float>} The size in world units.
	 */
	getVoxelSize( level ) {

		return exp2( level ).mul( this.voxelSize );

	}

	/**
	 * Returns the distance at which a ray leaves the bounds of the scene.
	 *
	 * @param {Node<vec3>} origin - The origin in world space.
	 * @param {Node<vec3>} direction - The normalized direction in world space.
	 * @return {Node<float>} The distance.
	 */
	getExitDistance( origin, direction ) {

		const inverse = float( 1 ).div( select( abs( direction ).lessThan( vec3( 1e-6 ) ), vec3( 1e-6 ), direction ) ).toConst();
		const exit = max( this._boundsMin.sub( origin ).mul( inverse ), this._boundsMax.sub( origin ).mul( inverse ) ).toConst();

		return min( exit.x, exit.y, exit.z );

	}

	/**
	 * Returns the content of a voxel.
	 *
	 * @param {Node<ivec3>} voxel - The position in voxels of the level.
	 * @param {Node<int>} level - The level.
	 * @return {{bits: Node<uint>, solidBits: Node<uint>, getOpacity: function(): Node<vec3>, getDirect: function(): Node<vec3>, getSurface: function(): Object}} The
	 * sub-voxels that hold a surface, those with the interior of closed meshes, the covered part of the voxel along each axis, its direct light,
	 * and the normal, albedo, side and emissive of its surface.
	 */
	getVoxel( voxel, level ) {

		const { index, coords } = this._getAddress( voxel, level );
		const data = this._occupancyNode.element( index ).toConst();
		const bits = data.bitAnd( uint( 0xFF ) ).toConst();
		const solidBits = bits.bitOr( data.shiftRight( uint( 8 ) ) ).toConst();

		// collapse the pairs along an axis into one bit

		const cover = ( shift, mask ) => float( countOneBits( solidBits.bitOr( solidBits.shiftRight( uint( shift ) ) ).bitAnd( uint( mask ) ) ) ).div( 4 );

		return {
			bits,
			solidBits,
			getOpacity: () => vec3( cover( 1, 0x55 ), cover( 2, 0x33 ), cover( 4, 0x0F ) ),
			getDirect: () => texture3D( this._directTexture ).load( coords ).level( 0 ).rgb,
			getSurface: () => this._getTriangle( index )
		};

	}

	/**
	 * Marches a ray through the clipmap. Empty space is crossed in the voxels of coarser levels.
	 *
	 * The callback adds the code that runs for each voxel with a surface on the ray, use `Break()` to stop there.
	 * It gets the `voxel` in voxels of its `level`, the `size` of the voxel, the `distance` at which the ray enters it,
	 * its `opacity` along the ray, and the `bits`, `getDirect()` and `getSurface()` of {@link VoxelClipmap#getVoxel}.
	 *
	 * @param {Node<vec3>} origin - The origin in world space.
	 * @param {Node<vec3>} direction - The normalized direction in world space.
	 * @param {function(Object)} callback - Called with the occupied voxel.
	 * @param {number} [maxSteps=128] - The maximum number of steps.
	 * @param {number|Node<float>} [minLevel=0] - The finest level to march.
	 * @param {number|Node<float>} [maxLevel=levelCount-1] - The coarsest level to march, the ray ends where it leaves it.
	 */
	march( origin, direction, callback, maxSteps = 128, minLevel = 0, maxLevel = this.levelCount - 1 ) {

		const lastLevel = float( maxLevel ).toConst();

		const inverse = direction.sign().div( direction.abs().max( 1e-6 ) ).toConst();
		const weights = direction.mul( direction ).toConst();

		const exit = this.getExitDistance( origin, direction ).toConst();
		const distance = float( 0 ).toVar();
		const level = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: int( maxSteps ), type: 'int', name: 'marchStep' }, () => {

			const point = origin.add( direction.mul( distance ) ).toConst();
			const pointLevel = this.getLevel( point ).toConst();
			const finest = max( pointLevel, minLevel ).toConst();

			If( pointLevel.greaterThan( lastLevel ).or( distance.greaterThan( exit ) ), () => {

				Break();

			} );

			level.assign( max( level, finest ) );

			const size = this.getVoxelSize( level ).toConst();
			const voxel = floor( point.div( size ) ).toConst();
			const { bits, getOpacity, getDirect, getSurface } = this.getVoxel( ivec3( voxel ), int( level ) );
			const isOccupied = bits.notEqual( uint( 0 ) ).toConst();

			If( isOccupied.and( level.greaterThan( finest ) ), () => {

				level.subAssign( 1 );

			} ).Else( () => {

				If( isOccupied, () => {

					callback( { voxel, level, size, distance, bits, opacity: dot( getOpacity(), weights ), getDirect, getSurface } );

				} );

				// to the border of the voxel

				const distances = voxel.add( step( 0, direction ) ).mul( size ).sub( point ).mul( inverse );
				const exit = select( direction.equal( vec3( 0 ) ), vec3( 1e10 ), distances ).toConst();

				distance.addAssign( min( exit.x, exit.y, exit.z ).max( 0 ).add( size.mul( 1e-3 ) ) );
				level.assign( min( level.add( 1 ), lastLevel ) );

			} );

		} );

	}

	/**
	 * Frees the GPU resources.
	 */
	dispose() {

		for ( const resource of [ this._occupancyAttribute, this._triangleIdAttribute, this._triangleAttribute, this._directTexture, this._windingAttribute, this._fillKernel, this._clearKernel, this._voxelizeKernel, this._lightKernel ] ) {

			if ( resource !== null ) resource.dispose();

		}

	}

	_collectTriangles( scene ) {

		const { data, count } = collectSceneTriangles( scene, { layers: this.layers, minOpacity: 0.1 } );

		computeSceneBounds( scene, this.layers, this.bounds ).expandByScalar( this.voxelSize );

		if ( this._triangleAttribute !== null ) this._triangleAttribute.dispose();
		if ( this._voxelizeKernel !== null ) this._voxelizeKernel.dispose();

		this._triangleCount = count;
		this._triangleAttribute = new StorageBufferAttribute( count > 0 ? data : new Float32Array( TRIANGLE_STRIDE ), 4 );
		this._trianglesNode = storage( this._triangleAttribute, 'vec4' ).toReadOnly();

		this._voxelizeKernel = this._createVoxelizeKernel();

		// the kernel reads the triangles

		if ( this._lightKernel !== null ) this._lightKernel.dispose();

		this._lightKernel = null;

		this._isValid = false;
		this.needsUpdate = false;
		this.version ++;

	}

	// Stores the directional, point and spot lights of the scene in uniforms.

	_collectLights( renderer, scene ) {

		const lights = this._lights;

		let count = 0, hasChanged = false, isRebuilt = false;

		scene.traverseVisible( ( object ) => {

			let type;

			if ( object.isDirectionalLight === true ) type = DIRECTIONAL;
			else if ( object.isPointLight === true ) type = POINT;
			else if ( object.isSpotLight === true ) type = SPOT;
			else return;

			if ( count === lights.length ) {

				lights.push( {
					type: - 1, shadowMap: null,
					position: uniform( new Vector3() ), direction: uniform( new Vector3() ), color: uniform( new Vector3() ),
					falloff: uniform( new Vector4() ), // distance, decay and the cosines of the cone
					shadowMatrix: uniform( new Matrix4() ), shadowParams: uniform( new Vector3() ) // bias, near and far
				} );

			}

			const light = lights[ count ++ ];
			const { distance = 0, decay = 2, angle = 0, penumbra = 0, color, intensity, shadow } = object;
			const shadowMap = object.castShadow === true && renderer.shadowMap.enabled === true && shadow.map !== null ? shadow.map.depthTexture : null;

			if ( light.type !== type || light.shadowMap !== shadowMap ) isRebuilt = true;

			light.type = type;
			light.shadowMap = shadowMap;

			hasChanged = assign( light.position.value, _vector3.setFromMatrixPosition( object.matrixWorld ) ) || hasChanged;
			hasChanged = assign( light.color.value, _vector3.setFromColor( color ).multiplyScalar( intensity ) ) || hasChanged;
			hasChanged = assign( light.falloff.value, _vector4.set( distance, decay, Math.cos( angle ), Math.cos( angle * ( 1 - penumbra ) ) ) ) || hasChanged;

			// towards the light

			if ( type !== POINT ) hasChanged = assign( light.direction.value, _vector3.setFromMatrixPosition( object.target.matrixWorld ).sub( light.position.value ).normalize().negate() ) || hasChanged;

			if ( shadowMap !== null ) {

				hasChanged = assign( light.shadowMatrix.value, shadow.matrix ) || hasChanged;
				hasChanged = assign( light.shadowParams.value, _vector3.set( shadow.bias, shadow.camera.near, shadow.camera.far ) ) || hasChanged;

			}

		} );

		if ( lights.length !== count ) {

			lights.length = count;
			isRebuilt = true;

		}

		// the kernel is specialized for the types of the lights and their shadow maps

		if ( isRebuilt && this._lightKernel !== null ) {

			this._lightKernel.dispose();
			this._lightKernel = null;

		}

		return hasChanged || isRebuilt;

	}

	// Voxelizes the voxels that entered the levels, and lights them unless all voxels are lit in this update.

	_updateLevels( renderer, position, isLit ) {

		const { resolution } = this;
		const regions = this._regions;

		this.center.value.copy( position );

		regions.length = 0;

		for ( let level = 0; level < this.levelCount; level ++ ) {

			const origin = this._origins[ level ];

			_previous.copy( origin );
			origin.copy( position ).divideScalar( this.voxelSize * 2 ** ( level + 1 ) ).floor().multiplyScalar( 2 ).subScalar( resolution / 2 );

			if ( this._isValid === false ) regions.push( level, origin.x, origin.y, origin.z, resolution, resolution, resolution );
			else this.getEnteredRegions( level, _previous, regions );

		}

		this._isValid = true;

		for ( let i = 0; i < regions.length; i += 7 ) {

			const count = this._setRegion( regions, i );

			renderer.compute( this._clearKernel, count );

			if ( this._triangleCount > 0 ) {

				renderer.compute( this._voxelizeKernel, this._triangleCount );
				renderer.compute( this._fillKernel, count );

			}

		}

		// a light without a shadow map is traced through the voxels, so all regions are voxelized first

		for ( let i = 0; isLit && i < regions.length; i += 7 ) {

			renderer.compute( this._lightKernel, this._setRegion( regions, i ) );

		}

	}

	// Sets the box of voxels the kernels run on from seven numbers of an array, and returns its number of voxels.

	_setRegion( regions, i ) {

		const sx = regions[ i + 4 ], sy = regions[ i + 5 ], sz = regions[ i + 6 ];

		this._level.value = regions[ i ];
		this._regionMin.value.set( regions[ i + 1 ], regions[ i + 2 ], regions[ i + 3 ] );
		this._regionSize.value.set( sx, sy, sz );

		return sx * sy * sz;

	}

	// The index and the texel of a voxel, which keeps both while its level moves.

	_getAddress( voxel, level ) {

		const { resolution } = this;
		const texel = voxel.mod( resolution ).add( resolution ).mod( resolution ).toConst();
		const coords = ivec3( texel.xy, level.mul( resolution ).add( texel.z ) ).toConst();
		const index = uint( coords.x.add( coords.y.mul( resolution ) ).add( coords.z.mul( resolution ** 2 ) ) ).toConst();

		return { coords, index };

	}

	_getRegionVoxel() {

		const size = ivec3( this._regionSize ).toConst();
		const i = int( instanceIndex ).toConst();

		return ivec3( this._regionMin ).add( ivec3( i.mod( size.x ), i.div( size.x ).mod( size.y ), i.div( size.x.mul( size.y ) ) ) ).toConst();

	}

	_getTriangle( index ) {

		const id = this._triangleIdNode.element( index );
		const base = id.bitAnd( uint( TRIANGLE_INDEX_MASK ) ).sub( 1 ).mul( TRIANGLE_STRIDE / 4 ).toConst();
		const load = i => this._trianglesNode.element( base.add( i ) ).toConst();

		const a = load( 0 ).xyz, b = load( 1 ).xyz, c = load( 2 ).xyz;
		const { xyz: albedo, w: side } = load( 3 );

		const normal = normalize( cross( b.sub( a ), c.sub( a ) ) ).mul( select( side.equal( 1 ), - 1, 1 ) ).toConst(); // 1 is the back side

		return { normal, albedo, side, emissive: load( 4 ).xyz };

	}

	_createClearKernel() {

		const occupancy = storage( this._occupancyAttribute, 'uint' );
		const triangleIds = storage( this._triangleIdAttribute, 'uint' );

		return computeKernel( Fn( () => {

			const size = this._regionSize;

			If( float( instanceIndex ).lessThan( size.x.mul( size.y ).mul( size.z ) ), () => {

				const { index } = this._getAddress( this._getRegionVoxel(), this._level );

				occupancy.element( index ).assign( uint( 0 ) );
				triangleIds.element( index ).assign( uint( 0 ) );

			} );

		} )() ).setName( 'Voxel Clipmap / Clear' );

	}

	_createFillKernel() {

		const winding = storage( this._windingAttribute, 'int' );
		const occupancy = storage( this._occupancyAttribute, 'uint' );

		return computeKernel( Fn( () => {

			const size = this._regionSize;

			If( float( instanceIndex ).lessThan( size.x.mul( size.y ).mul( size.z ) ), () => {

				const { index } = this._getAddress( this._getRegionVoxel(), this._level );
				const mask = uint( 0 ).toVar();

				for ( let bit = 0; bit < 8; bit ++ ) {

					const count = winding.element( instanceIndex.mul( 8 ).add( bit ) );
					mask.bitOrAssign( select( count.notEqual( 0 ), uint( 1 << ( bit + 8 ) ), uint( 0 ) ) );
					count.assign( 0 );

				}

				occupancy.element( index ).bitOrAssign( mask );

			} );

		} )() ).setName( 'Voxel Clipmap / Fill' );

	}

	// conservative rasterization of each triangle along its dominant axis

	_createVoxelizeKernel() {

		const winding = storage( this._windingAttribute, 'int' ).toAtomic();
		const occupancy = storage( this._occupancyAttribute, 'uint' ).toAtomic();
		const triangleIds = storage( this._triangleIdAttribute, 'uint' ).toAtomic();

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( uint( this._triangleCount ) ), () => {

				// the triangle in sub-voxels of the region

				const base = instanceIndex.mul( TRIANGLE_STRIDE / 4 ).toConst();
				const load = i => this._trianglesNode.element( base.add( i ) ).xyz.mul( float( 2 ).div( this.getVoxelSize( float( this._level ) ) ) ).sub( this._regionMin.mul( 2 ) ).toConst();

				const p0 = load( 0 ), p1 = load( 1 ), p2 = load( 2 );

				const n = cross( p1.sub( p0 ), p2.sub( p0 ) ).toConst();
				const an = abs( n ).toConst();
				const planeNormal = normalize( n ).toConst();

				// swizzle so that the dominant axis becomes z

				const isZ = an.z.greaterThanEqual( an.x ).and( an.z.greaterThanEqual( an.y ) ).toConst();
				const isY = isZ.not().and( an.y.greaterThanEqual( an.x ) ).toConst();
				const swizzle = v => select( isZ, v.xyz, select( isY, v.zxy, v.yzx ) ).toConst();

				const q0 = swizzle( p0 ), q1 = swizzle( p1 ), q2 = swizzle( p2 ), nq = swizzle( n );
				const size = swizzle( this._regionSize.mul( 2 ) );

				const qmin = min( q0, q1, q2 ).toConst();
				const qmax = max( q0, q1, q2 ).toConst();

				const start = ivec3( floor( qmin ).max( 0 ) ).toConst();
				const end = ivec3( floor( qmax ).min( size.sub( 1 ) ) ).toConst();

				const areaSign = sign( nq.z ).toConst();

				const getEdge = ( a, b ) => {

					const normal = vec2( a.y.sub( b.y ), b.x.sub( a.x ) ).mul( areaSign ).toConst();
					const bias = abs( normal.x ).add( abs( normal.y ) ).mul( 0.5 ).toConst();

					return p => dot( normal, p.sub( a.xy ) ).add( bias ).greaterThanEqual( 0 );

				};

				const edges = [ getEdge( q0, q1 ), getEdge( q1, q2 ), getEdge( q2, q0 ) ];
				const halfExtent = abs( nq.x ).add( abs( nq.y ) ).div( abs( nq.z ) ).mul( 0.5 ).toConst();

				// triangles without an area have no plane

				If( nq.z.notEqual( 0 ).and( start.z.lessThanEqual( end.z ) ), () => {

					Loop( { start: start.x, end: end.x, type: 'int', condition: '<=', name: 'i' }, { start: start.y, end: end.y, type: 'int', condition: '<=', name: 'j' }, ( { i, j } ) => {

						const p = vec2( float( i ), float( j ) ).add( 0.5 ).toConst();

						If( edges[ 0 ]( p ).and( edges[ 1 ]( p ) ).and( edges[ 2 ]( p ) ), () => {

							// the depth range of the triangle in this column

							const depth = q0.z.sub( dot( nq.xy, p.sub( q0.xy ) ).div( nq.z ) ).toConst();
							const first = int( floor( max( depth.sub( halfExtent ), qmin.z ) ) ).max( 0 ).toConst();
							const last = int( floor( min( depth.add( halfExtent ), qmax.z ) ) ).min( end.z ).toConst();

							Loop( { start: first, end: last, type: 'int', condition: '<=', name: 'k' }, ( { k } ) => {

								const s = select( isZ, ivec3( i, j, k ), select( isY, ivec3( j, k, i ), ivec3( k, i, j ) ) ).toConst();
								const voxel = s.div( 2 ).toConst();
								const bit = uint( s.x.bitAnd( 1 ).bitOr( s.y.bitAnd( 1 ).mul( 2 ) ).bitOr( s.z.bitAnd( 1 ).mul( 4 ) ) );
								const { index } = this._getAddress( ivec3( this._regionMin ).add( voxel ), this._level );

								atomicOr( occupancy.element( index ), uint( 1 ).shiftLeft( bit ) );

								// the triangle closest to the center of the voxel wins

								const distance = abs( dot( planeNormal, vec3( voxel ).mul( 2 ).add( 1 ).sub( p0 ) ) );
								const closeness = uint( distance.div( Math.sqrt( 3 ) ).oneMinus().saturate().mul( CLOSENESS_LEVELS ) );

								atomicMax( triangleIds.element( index ), closeness.shiftLeft( uint( TRIANGLE_INDEX_BITS ) ).bitOr( instanceIndex.add( 1 ) ) );

							} );

						} );

					} );

				} );

				// the interior of closed meshes: accumulate signed crossings along x so overlapping solids do not cancel

				If( this._trianglesNode.element( base.add( 4 ) ).w.equal( 1 ), () => {

					const size = ivec3( this._regionSize ).mul( 2 ).toConst();

					// an edge is evaluated from its smaller to its larger vertex, so both of its triangles get the same value

					const getEdge = ( a, b ) => {

						const isSwapped = a.y.greaterThan( b.y ).or( a.y.equal( b.y ).and( a.z.greaterThan( b.z ) ) ).toConst();
						const c = select( isSwapped, b, a ).toConst(), d = select( isSwapped, a, b ).toConst();

						return p => c.y.sub( p.x ).mul( d.z.sub( p.y ) ).sub( c.z.sub( p.y ).mul( d.y.sub( p.x ) ) ).mul( select( isSwapped, - 1, 1 ) );

					};

					const edges = [ getEdge( p1, p2 ), getEdge( p2, p0 ), getEdge( p0, p1 ) ];
					const facing = sign( edges[ 2 ]( p2.yz ) ).toConst();

					// a sub-voxel center on an edge belongs to one of its triangles

					const isInside = ( w, a, b ) => {

						const d = b.yz.sub( a.yz ).mul( facing ).toConst();

						return w.greaterThan( 0 ).or( w.equal( 0 ).and( d.y.lessThan( 0 ).or( d.y.equal( 0 ).and( d.x.greaterThan( 0 ) ) ) ) );

					};

					const pmin = min( p0, p1, p2 ).toConst();
					const pmax = max( p0, p1, p2 ).toConst();

					const start = ivec3( ceil( pmin.sub( 0.5 ) ).max( 0 ) ).toConst();
					const end = ivec3( floor( pmax.sub( 0.5 ) ).min( vec3( size ).sub( 1 ) ) ).toConst();

					Loop( { start: start.y, end: end.y, type: 'int', condition: '<=', name: 'j' }, { start: start.z, end: end.z, type: 'int', condition: '<=', name: 'k' }, ( { j, k } ) => {

						const p = vec2( float( j ), float( k ) ).add( 0.5 ).toConst();
						const w0 = edges[ 0 ]( p ).mul( facing ).toConst();
						const w1 = edges[ 1 ]( p ).mul( facing ).toConst();
						const w2 = edges[ 2 ]( p ).mul( facing ).toConst();

						If( facing.notEqual( 0 ).and( isInside( w0, p1, p2 ) ).and( isInside( w1, p2, p0 ) ).and( isInside( w2, p0, p1 ) ), () => {

							const x = w0.mul( p0.x ).add( w1.mul( p1.x ) ).add( w2.mul( p2.x ) ).div( w0.add( w1 ).add( w2 ) );
							const first = int( ceil( x.sub( 0.5 ) ).clamp( 0, float( size.x ) ) ).toConst();
							const stride = ivec3( this._regionSize ).toConst();
							const row = j.div( 2 ).add( k.div( 2 ).mul( stride.y ) ).mul( stride.x ).toConst();
							const bit = j.bitAnd( 1 ).mul( 2 ).add( k.bitAnd( 1 ).mul( 4 ) ).toConst();
							const crossing = int( facing ).toConst();

							Loop( { start: first, end: size.x, type: 'int', condition: '<', name: 'i' }, ( { i } ) => {

								const index = row.add( i.div( 2 ) ).mul( 8 ).add( bit ).add( i.bitAnd( 1 ) );

								atomicAdd( winding.element( index ), crossing );

							} );

						} );

					} );

				} );

			} );

		} )() ).setName( 'Voxel Clipmap / Voxelize' );

	}

	_createLightKernel( renderer ) {

		return computeKernel( Fn( () => {

			const size = this._regionSize;

			If( float( instanceIndex ).lessThan( size.x.mul( size.y ).mul( size.z ) ), () => {

				const voxel = this._getRegionVoxel();
				const { index, coords } = this._getAddress( voxel, this._level );
				const radiance = vec3( 0 ).toVar();

				If( this._occupancyNode.element( index ).bitAnd( uint( 0xFF ) ).notEqual( uint( 0 ) ), () => {

					const { normal, albedo, side, emissive } = this._getTriangle( index );
					const voxelSize = this.getVoxelSize( float( this._level ) ).toConst();
					const position = vec3( voxel ).add( 0.5 ).mul( voxelSize ).toConst();
					const irradiance = vec3( 0 ).toVar();

					for ( const light of this._lights ) {

						const { direction, distance, strength } = getLightStrength( light, position, normal, side );

						If( strength.greaterThan( 0 ), () => {

							if ( light.shadowMap !== null ) {

								strength.mulAssign( getShadowVisibility( renderer, light, position.add( normal.mul( voxelSize ) ).toConst() ) );

							} else {

								this.march( position.add( normal.mul( voxelSize.mul( 1.5 ) ) ).toConst(), direction, ( hit ) => {

									If( hit.distance.lessThan( distance.sub( voxelSize ) ), () => {

										strength.mulAssign( hit.opacity.oneMinus() );

									} );

									If( strength.lessThan( 0.01 ).or( hit.distance.greaterThan( distance ) ), () => {

										Break();

									} );

								} );

							}

							irradiance.addAssign( light.color.mul( strength ) );

						} );

					}

					radiance.assign( albedo.mul( irradiance ).div( PI ).add( emissive ) );

				} );

				textureStore( this._directTexture, coords, vec4( radiance, 1 ) );

			} );

		} )() ).setName( 'Voxel Clipmap / Light' );

	}

}

export { VoxelClipmap };
