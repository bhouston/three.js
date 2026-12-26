import { Box3, ClampToEdgeWrapping, HalfFloatType, Layers, Matrix4, NearestFilter, RGBAFormat, Storage3DTexture, StorageBufferAttribute, Vector3, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, PI, abs, atomicMax, atomicOr, ceil, computeKernel, countOneBits, cross, cubeTexture, dot, exp2, float, floor, getDistanceAttenuation, instanceIndex, int, ivec3, length, log2, max, min, normalize, select, sign, smoothstep, step, storage, texture, texture3D, textureStore, uint, uniform, vec2, vec3, vec4, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from 'three/tsl';

import { collectSceneTriangles, TRIANGLE_STRIDE } from './vxgi/VXGISceneCollector.js';

const TRIANGLE_INDEX_BITS = 26;
const TRIANGLE_INDEX_MASK = 2 ** TRIANGLE_INDEX_BITS - 1;
const CLOSENESS_LEVELS = 63;

const DIRECTIONAL = 0, POINT = 1, SPOT = 2;

const _origin = /*@__PURE__*/ new Vector3();
const _position = /*@__PURE__*/ new Vector3();
const _everywhere = /*@__PURE__*/ new Box3( new Vector3( - Infinity, - Infinity, - Infinity ), new Vector3( Infinity, Infinity, Infinity ) );
const _noExclusions = /*@__PURE__*/ new Set();

/**
 * A voxel clipmap: the surfaces of a scene and their direct light in nested voxel grids around a point.
 *
 * It gives compute and fragment shaders a scene of any size to trace rays through, with small voxels close
 * to the camera and a fixed amount of memory. This suits global illumination, ambient occlusion, reflections,
 * soft shadows, fog and particle collisions, see {@link SplitRadianceCascades} for an example.
 *
 * Every level has the same resolution and twice the voxel size of the previous one. The levels are
 * addressed toroidally, so only the slabs that enter a level are voxelized and lit when the clipmap moves.
 * A voxel holds the occupancy of its 2x2x2 sub-voxels and the triangle closest to its center.
 *
 * The visibility of the lights comes from their shadow maps, lights without one are not shadowed.
 *
 * ```js
 * const clipmap = new VoxelClipmap( { resolution: 64, levelCount: 6, voxelSize: 0.125 } );
 *
 * // in a shader
 * clipmap.march( origin, direction, ( { getSurface } ) => {
 *
 * 	color.assign( getSurface().direct );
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
	 * @param {number} [options.resolution=64] - The number of voxels along each axis of a level. Must be even.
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
		 * Increases when the light of all voxels was updated.
		 *
		 * @type {number}
		 * @readonly
		 * @default 0
		 */
		this.lightVersion = 0;

		/**
		 * The triangles of the scene, replaced when the scene is voxelized.
		 *
		 * @type {?StorageBufferNode}
		 */
		this.trianglesNode = null;

		const voxelCount = levelCount * resolution ** 3;

		this._occupancyAttribute = new StorageBufferAttribute( voxelCount, 1, Uint32Array );
		this._triangleIdAttribute = new StorageBufferAttribute( voxelCount, 1, Uint32Array );
		this._triangleAttribute = null;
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

		// the box of voxels a kernel runs on, and the boxes that entered the clipmap in this update

		this._center = uniform( new Vector3() );
		this._level = uniform( 0, 'int' );
		this._regionMin = uniform( new Vector3() );
		this._regionSize = uniform( new Vector3() );
		this._regions = [];

		this._clearKernel = this._createClearKernel();
		this._voxelizeKernel = null;
		this._lightKernel = null;

		this._lights = [];
		this._lightKey = '';
		this._lightSetKey = '';
		this._isRelightPending = false;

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

		this._updateLevels( renderer, center.getWorldPosition( _position ) );

		const lightKey = this._collectLights( renderer, scene );
		const hasChanged = lightKey !== this._lightKey;

		const isRelit = this._isRelightPending || geometryChanged || hasChanged;

		this._lightKey = lightKey;

		// Shadow maps follow moved lights and casters when the scene is rendered.

		this._isRelightPending = hasChanged || ( geometryChanged && this._lights.some( light => light.shadowMap !== null ) );

		if ( isRelit ) {

			const { resolution } = this;

			this.lightVersion ++;

			for ( let level = 0; level < this.levelCount; level ++ ) {

				const { x, y, z } = this._origins[ level ];

				this._light( renderer, [ level, x, y, z, resolution, resolution, resolution ] );

			}

		} else {

			for ( const region of this._regions ) this._light( renderer, region );

		}

		this._regions.length = 0;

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
	 * Returns the finest level that holds a position.
	 *
	 * @param {Node<vec3>} position - The position in world space.
	 * @return {Node<float>} The level, which exceeds the coarsest one outside of the clipmap.
	 */
	getLevel( position ) {

		// the levels are snapped to two voxels

		const offset = abs( position.sub( this._center ) ).toConst();
		const extent = max( offset.x, offset.y, offset.z ).div( ( this.resolution / 2 - 2 ) * this.voxelSize );

		return ceil( log2( max( extent, 1 ) ) );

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
	 * Returns the content of a voxel.
	 *
	 * @param {Node<ivec3>} voxel - The position in voxels of the level.
	 * @param {Node<int>} level - The level.
	 * @return {{bits: Node<uint>, getOpacity: function(): Node<vec3>, getSurface: function(): Object}} The occupancy
	 * bits of the sub-voxels, the covered part of the voxel along each axis, and the normal, albedo, side and direct light of its surface.
	 */
	getVoxel( voxel, level ) {

		const { index, coords } = this._getAddress( voxel, level );
		const bits = storage( this._occupancyAttribute, 'uint' ).toReadOnly().element( index ).toConst();

		// collapse the pairs along an axis into one bit

		const cover = ( shift, mask ) => float( countOneBits( bits.bitOr( bits.shiftRight( uint( shift ) ) ).bitAnd( uint( mask ) ) ) ).div( 4 );

		return {
			bits,
			getOpacity: () => vec3( cover( 1, 0x55 ), cover( 2, 0x33 ), cover( 4, 0x0F ) ),
			getSurface: () => ( { ...this._getTriangle( index ), direct: texture3D( this._directTexture ).load( coords ).level( 0 ).rgb } )
		};

	}

	/**
	 * Marches a ray through the clipmap. Empty space is crossed in the voxels of coarser levels.
	 *
	 * The callback adds the code that runs for each occupied voxel on the ray, use `Break()` to stop there.
	 * It gets the `voxel` in voxels of its `level`, the `size` of the voxel, the `distance` at which the ray enters it,
	 * its `opacity` along the ray, and the `bits` and `getSurface()` of {@link VoxelClipmap#getVoxel}.
	 *
	 * @param {Node<vec3>} origin - The origin in world space.
	 * @param {Node<vec3>} direction - The normalized direction in world space.
	 * @param {function(Object)} callback - Called with the occupied voxel.
	 * @param {number} [maxSteps=128] - The maximum number of steps.
	 */
	march( origin, direction, callback, maxSteps = 128 ) {

		const lastLevel = this.levelCount - 1;

		const inverse = direction.sign().div( direction.abs().max( 1e-6 ) ).toConst();
		const weights = direction.mul( direction ).toConst();

		const distance = float( 0 ).toVar();
		const level = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: int( maxSteps ), type: 'int', name: 'marchStep' }, () => {

			const point = origin.add( direction.mul( distance ) ).toConst();
			const finest = this.getLevel( point ).toConst();

			If( finest.greaterThan( lastLevel ), () => {

				Break();

			} );

			level.assign( max( level, finest ) );

			const size = this.getVoxelSize( level ).toConst();
			const voxel = floor( point.div( size ) ).toConst();
			const { bits, getOpacity, getSurface } = this.getVoxel( ivec3( voxel ), int( level ) );
			const isOccupied = bits.notEqual( uint( 0 ) ).toConst();

			If( isOccupied.and( level.greaterThan( finest ) ), () => {

				level.subAssign( 1 );

			} ).Else( () => {

				If( isOccupied, () => {

					callback( { voxel, level, size, distance, bits, opacity: dot( getOpacity(), weights ), getSurface } );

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

		for ( const resource of [ this._occupancyAttribute, this._triangleIdAttribute, this._triangleAttribute, this._directTexture, this._clearKernel, this._voxelizeKernel, this._lightKernel ] ) {

			if ( resource !== null ) resource.dispose();

		}

	}

	_collectTriangles( scene ) {

		const { data, count } = collectSceneTriangles( scene, { bounds: _everywhere, layers: this.layers, exclude: _noExclusions, subVoxelSize: Infinity, maxEdge: 1, minOpacity: 0.1 } );

		if ( this._triangleAttribute !== null ) this._triangleAttribute.dispose();
		if ( this._voxelizeKernel !== null ) this._voxelizeKernel.dispose();

		this._triangleCount = count;
		this._triangleAttribute = new StorageBufferAttribute( count > 0 ? data : new Float32Array( TRIANGLE_STRIDE ), 4 );
		this.trianglesNode = storage( this._triangleAttribute, 'vec4' ).toReadOnly();

		this._voxelizeKernel = this._createVoxelizeKernel();
		this._lightSetKey = null; // the kernel reads the triangles

		this._isValid = false;
		this.needsUpdate = false;

	}

	_updateLevels( renderer, position ) {

		const { resolution } = this;

		this._center.value.copy( position );

		for ( let level = 0; level < this.levelCount; level ++ ) {

			const origin = this._origins[ level ];

			_origin.copy( position ).divideScalar( this.voxelSize * 2 ** ( level + 1 ) ).floor().multiplyScalar( 2 ).subScalar( resolution / 2 );

			const dx = _origin.x - origin.x, dy = _origin.y - origin.y, dz = _origin.z - origin.z;
			const { x, y, z } = origin.copy( _origin );

			if ( this._isValid === false || Math.max( Math.abs( dx ), Math.abs( dy ), Math.abs( dz ) ) >= resolution ) {

				this._voxelize( renderer, [ level, x, y, z, resolution, resolution, resolution ] );

			} else {

				// one slab per axis the level moved along

				if ( dx !== 0 ) this._voxelize( renderer, [ level, dx > 0 ? x + resolution - dx : x, y, z, Math.abs( dx ), resolution, resolution ] );
				if ( dy !== 0 ) this._voxelize( renderer, [ level, x, dy > 0 ? y + resolution - dy : y, z, resolution, Math.abs( dy ), resolution ] );
				if ( dz !== 0 ) this._voxelize( renderer, [ level, x, y, dz > 0 ? z + resolution - dz : z, resolution, resolution, Math.abs( dz ) ] );

			}

		}

		this._isValid = true;

	}

	_setRegion( [ level, x, y, z, sx, sy, sz ] ) {

		this._level.value = level;
		this._regionMin.value.set( x, y, z );
		this._regionSize.value.set( sx, sy, sz );

		return sx * sy * sz;

	}

	_voxelize( renderer, region ) {

		renderer.compute( this._clearKernel, this._setRegion( region ) );

		if ( this._triangleCount > 0 ) renderer.compute( this._voxelizeKernel, this._triangleCount );

		this._regions.push( region );

	}

	_light( renderer, region ) {

		// the kernel is specialized for the lights and their shadow maps

		const key = this._lights.map( ( { type, shadowMap } ) => type + ':' + ( shadowMap !== null ? shadowMap.uuid : '' ) ).join();

		if ( key !== this._lightSetKey ) {

			if ( this._lightKernel !== null ) this._lightKernel.dispose();

			this._lightKernel = this._createLightKernel( renderer );
			this._lightSetKey = key;

		}

		renderer.compute( this._lightKernel, this._setRegion( region ) );

	}

	// Stores the lights in uniforms and returns a key of their state.

	_collectLights( renderer, scene ) {

		const lights = this._lights;
		const state = [];
		let count = 0;

		scene.traverseVisible( ( object ) => {

			let type;

			if ( object.isDirectionalLight === true ) type = DIRECTIONAL;
			else if ( object.isPointLight === true ) type = POINT;
			else if ( object.isSpotLight === true ) type = SPOT;
			else return;

			if ( count === lights.length ) {

				lights.push( {
					type, shadowMap: null,
					position: uniform( new Vector3() ), direction: uniform( new Vector3() ), color: uniform( new Vector3() ),
					falloff: uniform( new Vector4() ), // distance, decay and the cosines of the cone
					shadowMatrix: uniform( new Matrix4() ), shadowParams: uniform( new Vector3() ) // bias, near and far
				} );

			}

			const light = lights[ count ++ ];
			const { distance = 0, decay = 2, angle = 0, penumbra = 0, color, intensity, shadow } = object;

			light.type = type;
			light.position.value.setFromMatrixPosition( object.matrixWorld );
			light.color.value.setFromColor( color ).multiplyScalar( intensity );
			light.falloff.value.set( distance, decay, Math.cos( angle ), Math.cos( angle * ( 1 - penumbra ) ) );

			// towards the light

			if ( type !== POINT ) light.direction.value.setFromMatrixPosition( object.target.matrixWorld ).sub( light.position.value ).normalize().negate();

			light.shadowMap = object.castShadow === true && renderer.shadowMap.enabled === true && shadow.map !== null ? shadow.map.depthTexture : null;

			if ( light.shadowMap !== null ) {

				light.shadowMatrix.value.copy( shadow.matrix );
				light.shadowParams.value.set( shadow.bias, shadow.camera.near, shadow.camera.far );
				state.push( ...light.shadowParams.value, ...shadow.matrix.elements );

			}

			state.push( type, light.shadowMap !== null ? light.shadowMap.uuid : '', ...light.position.value, ...light.direction.value, ...light.color.value, ...light.falloff.value );

		} );

		lights.length = count;

		return state.join();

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

		const id = storage( this._triangleIdAttribute, 'uint' ).toReadOnly().element( index );
		const base = id.bitAnd( uint( TRIANGLE_INDEX_MASK ) ).sub( 1 ).mul( 5 ).toConst();
		const load = i => this.trianglesNode.element( base.add( i ) ).toConst();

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

	// conservative rasterization of each triangle along its dominant axis

	_createVoxelizeKernel() {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toAtomic();
		const triangleIds = storage( this._triangleIdAttribute, 'uint' ).toAtomic();

		return computeKernel( Fn( () => {

			If( instanceIndex.lessThan( uint( this._triangleCount ) ), () => {

				// the triangle in sub-voxels of the region

				const base = instanceIndex.mul( 5 ).toConst();
				const load = i => this.trianglesNode.element( base.add( i ) ).xyz.mul( float( 2 ).div( this.getVoxelSize( float( this._level ) ) ) ).sub( this._regionMin.mul( 2 ) ).toConst();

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

			} );

		} )() ).setName( 'Voxel Clipmap / Voxelize' );

	}

	_createLightKernel( renderer ) {

		const occupancy = storage( this._occupancyAttribute, 'uint' ).toReadOnly();

		return computeKernel( Fn( () => {

			const size = this._regionSize;

			If( float( instanceIndex ).lessThan( size.x.mul( size.y ).mul( size.z ) ), () => {

				const voxel = this._getRegionVoxel();
				const { index, coords } = this._getAddress( voxel, this._level );
				const radiance = vec3( 0 ).toVar();

				If( occupancy.element( index ).notEqual( uint( 0 ) ), () => {

					const { normal, albedo, side, emissive } = this._getTriangle( index );
					const voxelSize = this.getVoxelSize( float( this._level ) ).toConst();
					const position = vec3( voxel ).add( 0.5 ).mul( voxelSize ).toConst();
					const irradiance = vec3( 0 ).toVar();

					for ( const light of this._lights ) {

						const { type, falloff } = light;

						const lightVector = ( type === DIRECTIONAL ? light.direction : light.position.sub( position ) ).toConst();
						const direction = normalize( lightVector ).toConst();
						const cosine = dot( normal, direction ).toConst();
						const strength = select( side.equal( 2 ), abs( cosine ), max( cosine, 0 ) ).toVar();

						if ( type !== DIRECTIONAL ) strength.mulAssign( getDistanceAttenuation( { lightDistance: length( lightVector ), cutoffDistance: falloff.x, decayExponent: falloff.y } ) );
						if ( type === SPOT ) strength.mulAssign( smoothstep( falloff.z, falloff.w, dot( light.direction, direction ) ) );

						If( strength.greaterThan( 0 ), () => {

							if ( light.shadowMap !== null ) strength.mulAssign( this._getVisibility( renderer, light, position.add( normal.mul( voxelSize ) ).toConst() ) );

							irradiance.addAssign( light.color.mul( strength ) );

						} );

					}

					radiance.assign( albedo.mul( irradiance ).div( PI ).add( emissive ) );

				} );

				textureStore( this._directTexture, coords, vec4( radiance, 1 ) );

			} );

		} )() ).setName( 'Voxel Clipmap / Light' );

	}

	// Compares a position with the shadow map of a light. Positions outside of it are lit.

	_getVisibility( renderer, { type, position: lightPosition, shadowMap, shadowMatrix, shadowParams }, position ) {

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

}

export { VoxelClipmap };
