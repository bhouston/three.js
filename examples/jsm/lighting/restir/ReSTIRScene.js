import { BackSide, ClampToEdgeWrapping, Color, DataArrayTexture, DoubleSide, EquirectangularReflectionMapping, FrontSide, LinearFilter, Matrix4, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, If, Loop, atomicAdd, atomicLoad, atomicStore, bool, cos, cross, dot, equirectUV, float, floatBitsToUint, instanceIndex, int, length, luminance, max, mix, normalize, orthonormalBasis, packUnorm2x16, select, sin, smoothstep, sqrt, storage, texture, uint, uintBitsToFloat, uniform, unpackHalf2x16, unpackOctahedralToNormal, unpackSnorm2x16, unpackUnorm2x16, uvec4, vec2, vec3, vec4 } from 'three/tsl';
import { BVHComputeData, bvhNodeStruct, rayIntersectionResultStruct, rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';

// vec4 items per material and light

const MATERIAL_STRIDE = 6;
const LIGHT_STRIDE = 4;

const LIGHT_TRIANGLE = 0;
const LIGHT_TRIANGLE_DOUBLE = 1;
const LIGHT_POINT = 2;
const LIGHT_SPOT = 3;
const LIGHT_DIRECTIONAL = 4;

// the radiance cache: a key, the sums of a frame ( total rgb, indirect rgb, count ) and the averages ( total rgb, history, indirect rgb, age )

const CACHE_SIZE = 2 ** 18;
const CACHE_STRIDE = 16;
const CACHE_PROBES = 8;
const CACHE_TOTAL = 8;
const CACHE_INDIRECT = 12;
const CACHE_WARM = 4; // samples before an entry is used
const CACHE_HISTORY = 128; // samples, more keep the dark first bounces for longer
const CACHE_FRAMES = 64;
const CACHE_LIFETIME = 120; // frames without samples
const CACHE_PRECISION = 2 ** 21; // fixed point steps up to the clamp
const CACHE_MAX_SAMPLES = Math.floor( ( 2 ** 32 - 1 ) / CACHE_PRECISION );

const LIGHT_CANDIDATES = 4;

const MAP_SIZE = 256;

const _a = /*@__PURE__*/ new Vector3();
const _b = /*@__PURE__*/ new Vector3();
const _c = /*@__PURE__*/ new Vector3();
const _normal = /*@__PURE__*/ new Vector3();
const _matrix = /*@__PURE__*/ new Matrix4();
const _color = /*@__PURE__*/ new Color();

/**
 * Four uniform random numbers per pixel, frame and dimension (PCG4D, Jarzynski and Olano 2020).
 *
 * @tsl
 */
const random4 = /*@__PURE__*/ Fn( ( [ pixel, frame, dimension ] ) => {

	const v = uvec4( pixel, frame, dimension ).mul( 1664525 ).add( 1013904223 ).toVar();

	const mixBits = () => {

		v.x.addAssign( v.y.mul( v.w ) );
		v.y.addAssign( v.z.mul( v.x ) );
		v.z.addAssign( v.x.mul( v.y ) );
		v.w.addAssign( v.y.mul( v.z ) );

	};

	mixBits();
	v.assign( v.bitXor( v.shiftRight( uvec4( 16 ) ) ) );
	mixBits();

	return vec4( v.shiftRight( uvec4( 8 ) ) ).mul( 1 / 2 ** 24 );

}, { pixel: 'uvec2', frame: 'uint', dimension: 'uint', return: 'vec4' } );

/**
 * A cosine-distributed direction around a normal.
 *
 * @tsl
 */
const cosineDirection = /*@__PURE__*/ Fn( ( [ normal, u ] ) => {

	const radius = sqrt( u.x );
	const phi = u.y.mul( 2 * Math.PI );

	return normalize( orthonormalBasis( normal ).mul( vec3( radius.mul( cos( phi ) ), radius.mul( sin( phi ) ), sqrt( u.x.oneMinus() ) ) ) );

}, { normal: 'vec3', u: 'vec2', return: 'vec3' } );

/**
 * A scene prepared for real-time ray tracing, used by {@link ReSTIRNode}. It holds a two level
 * {@link https://github.com/gkjohnson/three-mesh-bvh three-mesh-bvh} BVH, the materials, the lights and
 * a hashed world space cache of the irradiance at the hits, which provides the later bounces.
 *
 * Objects, lights and material values can change every frame. Create a new one after adding or removing
 * objects or lights. Hits only see the color, metalness and emission of materials, with `map` and `emissiveMap`
 * at a reduced resolution. Transparent materials are skipped, skinned meshes keep their initial pose.
 *
 * This class can only be used with a WebGPU backend. Requires `three-mesh-bvh` 0.10.1 or later.
 *
 * @three_import import { ReSTIRScene } from 'three/addons/lighting/restir/ReSTIRScene.js';
 */
class ReSTIRScene {

	/**
	 * Constructs a new scene. Call `init()` before using it.
	 *
	 * @param {Scene} scene - The scene.
	 */
	constructor( scene ) {

		/**
		 * The scene.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * World space distance that rays start above a surface.
		 *
		 * @type {UniformNode<float>}
		 */
		this.bias = uniform( 0.001 );

		/**
		 * The smallest size of the cells of the radiance cache in world units. They grow with the distance to the camera.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cellSize = uniform( 0.1 );

		/**
		 * The highest irradiance of a sample at a tone mapping exposure of 1, to suppress fireflies.
		 *
		 * @type {UniformNode<float>}
		 */
		this.maxIrradiance = uniform( 100 );

		/**
		 * The current frame, which seeds the random numbers.
		 *
		 * @type {UniformNode<uint>}
		 */
		this.frame = uniform( 0, 'uint' );

		/**
		 * The world position of the camera.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.cameraPosition = uniform( new Vector3() );

		/**
		 * Whether the same lights had nonzero sampling probability last frame.
		 *
		 * @type {UniformNode<bool>}
		 */
		this.lightHistoryValid = uniform( false, 'bool' );

		this._bvh = null;
		this._meshes = new Map();
		this._pendingEmitters = [];
		this._activeLights = null;
		this._materials = [];
		this._materialIndices = new Map();
		this._emitters = [];
		this._analyticLights = [];
		this._averages = new WeakMap();
		this._layers = new Map();
		this._maps = null;

		this._data = null;
		this._cache = null;
		this._resolveCache = null;

		this._maxIrradiance = uniform( 100 );
		this._skyColor = uniform( new Color( 0, 0, 0 ) );
		this._skyIntensity = uniform( 1 );
		this._skyRotation = uniform( new Matrix4() );

	}

	/**
	 * The number of lights, with one per emissive triangle.
	 *
	 * @type {number}
	 */
	get lightCount() {

		return this._emitters.length + this._analyticLights.length;

	}

	/**
	 * A single point, spot or directional light needs no resampling.
	 *
	 * @type {boolean}
	 */
	get singleDeltaLight() {

		return this.lightCount === 1 && this._analyticLights.length === 1;

	}

	/**
	 * Builds the BVH and collects the materials and lights.
	 *
	 * @async
	 * @return {Promise} Resolves when the scene can be traced.
	 */
	async init() {

		const { scene } = this;

		scene.updateMatrixWorld();

		scene.traverse( ( object ) => {

			if ( object.isMesh === true ) this._addMesh( object );
			else if ( object.isPointLight === true || object.isSpotLight === true || object.isDirectionalLight === true ) this._analyticLights.push( { light: object, corner: 0 } );
			else if ( object.isRectAreaLight === true ) this._analyticLights.push( { light: object, corner: 0 }, { light: object, corner: 1 } );

		} );

		this._createMaps();

		this._bvh = new SceneBVH( scene, this );
		await this._bvh.update();

		this._lightOffset = this._materials.length * MATERIAL_STRIDE;

		this._cache = storage( new StorageBufferAttribute( new Uint32Array( CACHE_SIZE * CACHE_STRIDE ), 1 ), 'uint' ).toAtomic().setName( 'restirCache' );

		this._updateEmitters();
		this._createResolve();

	}

	/**
	 * Registers the materials and emissive triangles of a mesh.
	 *
	 * @private
	 * @param {Mesh} mesh - The mesh.
	 */
	_addMesh( mesh ) {

		const { geometry } = mesh;
		const position = geometry.getAttribute( 'position' );
		const index = geometry.getIndex();
		const isArray = Array.isArray( mesh.material );
		const groups = isArray ? geometry.groups : [ { start: 0, count: Infinity, materialIndex: 0 } ];

		const ranges = [];
		const { drawRange } = geometry;

		for ( const { start, count, materialIndex } of groups ) {

			const material = isArray ? mesh.material[ materialIndex ] : mesh.material;

			if ( this._materialIndices.has( material ) === false ) {

				this._materialIndices.set( material, this._materials.length );
				this._materials.push( material );

			}

			const first = Math.max( start, drawRange.start );
			const end = Math.min( start + count, drawRange.start + drawRange.count, index !== null ? index.count : position.count );
			if ( first >= end ) continue;

			const range = { mesh, material, start: first, end, visible: null };
			ranges.push( range );
			if ( mesh.isBatchedMesh !== true && ( material.isMeshBasicMaterial || material.emissive ) ) this._pendingEmitters.push( range );

		}

		// BVH roots are ordered by triangle offset and omit groups outside the draw range.

		ranges.sort( ( a, b ) => a.start - b.start );
		this._meshes.set( mesh, { mesh, matrix: new Matrix4(), version: - 1, ranges } );

	}

	/**
	 * Registers each range the first time it emits. Keep its indices stable when switched off.
	 *
	 * @private
	 */
	_updateEmitters() {

		const previousCount = this.lightCount;

		for ( let i = this._pendingEmitters.length - 1; i >= 0; i -- ) {

			const range = this._pendingEmitters[ i ];
			const { mesh, material, start, end } = range;
			if ( material.transparent || ( ! material.isMeshBasicMaterial && getLuminance( material.emissive ) === 0 ) ) continue;

			const position = mesh.geometry.getAttribute( 'position' );
			const index = mesh.geometry.getIndex();
			const instances = mesh.isInstancedMesh === true ? mesh.count : 1;

			for ( let j = start; j + 2 < end; j += 3 ) {

				const corners = [ 0, 1, 2 ].map( ( v ) => new Vector3().fromBufferAttribute( position, index !== null ? index.getX( j + v ) : j + v ) );

				for ( let instance = 0; instance < instances; instance ++ ) this._emitters.push( { range, instance, corners } );

			}

			this._pendingEmitters.splice( i, 1 );

		}

		if ( this._data !== null && this.lightCount === previousCount ) return;

		const items = this._lightOffset + Math.max( this.lightCount, 1 ) * LIGHT_STRIDE;
		this._data?.value.dispose();
		this._data = storage( new StorageBufferAttribute( new Float32Array( items * 4 ), 4 ), 'vec4' ).toReadOnly().setName( 'restirData' );
		this._activeLights = new Uint8Array( this.lightCount );
		this._createFunctions();

	}

	/**
	 * Updates the transforms, materials and lights. Called by {@link ReSTIRNode} every frame.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {Camera} camera - The camera.
	 */
	update( renderer, camera ) {

		this.frame.value ++;
		this.cameraPosition.value.setFromMatrixPosition( camera.matrixWorld );

		this._updateTransforms();
		this._updateSky();
		this._updateData();

		renderer.compute( this._resolveCache );

		// after the resolve, whose samples are in the units of the last frame

		this._maxIrradiance.value = this.maxIrradiance.value / Math.max( renderer.toneMappingExposure, 1e-3 );

	}

	/**
	 * Refits the top level of the BVH if a mesh moved.
	 *
	 * @private
	 */
	_updateTransforms() {

		let moved = false;

		for ( const state of this._meshes.values() ) {

			const mesh = state.mesh;
			const version = mesh.isInstancedMesh === true ? mesh.instanceMatrix.version : 0;
			const visible = isVisible( mesh );

			for ( const range of state.ranges ) {

				const active = visible && range.material.visible && ! range.material.transparent;
				if ( range.visible !== active ) moved = true;
				range.visible = active;

			}

			if ( state.matrix.equals( mesh.matrixWorld ) === false || state.version !== version ) {

				state.matrix.copy( mesh.matrixWorld );
				state.version = version;
				moved = true;

			}

		}

		if ( moved === true ) this._bvh.updateTransforms();

	}

	/**
	 * Updates the light that rays see when they leave the scene.
	 *
	 * @private
	 */
	_updateSky() {

		const { scene } = this;

		if ( scene.environment !== null ) {

			this._skyIntensity.value = scene.environmentIntensity;
			this._skyRotation.value.makeRotationFromEuler( scene.environmentRotation ).transpose();

		} else if ( scene.background !== null && scene.background.isColor === true ) {

			this._skyColor.value.copy( scene.background );

		}

	}

	/**
	 * Packs the materials and the lights in world space.
	 *
	 * @private
	 */
	_updateData() {

		// ponytail: packed on the CPU every frame, transform the emissive triangles on the GPU for scenes with tens of thousands

		const previousData = this._data;
		this._updateEmitters();

		const attribute = this._data.value;
		const { array } = attribute;

		for ( let i = 0; i < this._materials.length; i ++ ) {

			const material = this._materials[ i ];
			const offset = i * MATERIAL_STRIDE * 4;

			// unlit surfaces emit their color

			const isBasic = material.isMeshBasicMaterial === true;

			if ( isBasic === true || material.color === undefined ) _color.setRGB( 0, 0, 0 );
			else _color.copy( material.color );

			this._writeMap( array, offset + 8, isBasic ? null : material.map );
			_color.toArray( array, offset );
			array[ offset + 3 ] = material.metalness ?? 0;

			if ( isBasic === true ) _color.copy( material.color );
			else if ( material.emissive === undefined ) _color.setRGB( 0, 0, 0 );
			else _color.copy( material.emissive ).multiplyScalar( material.emissiveIntensity );

			this._writeMap( array, offset + 16, isBasic ? material.map : material.emissiveMap );
			_color.toArray( array, offset + 4 );
			array[ offset + 7 ] = material.side;

		}

		let offset = this._lightOffset * 4;

		let previousRange = null;
		let previousInstance = - 1;
		let flip = false;

		for ( const { range, instance, corners } of this._emitters ) {

			const { mesh, material } = range;

			if ( range !== previousRange || instance !== previousInstance ) {

				if ( mesh.isInstancedMesh === true ) {

					mesh.getMatrixAt( instance, _matrix );
					_matrix.premultiply( mesh.matrixWorld );

				} else {

					_matrix.copy( mesh.matrixWorld );

				}

				// the front side is on the side of the normal

				flip = ( _matrix.determinant() < 0 ) !== ( material.side === BackSide );
				if ( range.visible ) this._getEmission( material );
				else _color.setRGB( 0, 0, 0 );

				previousRange = range;
				previousInstance = instance;

			}

			_a.copy( corners[ 0 ] ).applyMatrix4( _matrix );
			_b.copy( corners[ flip ? 2 : 1 ] ).applyMatrix4( _matrix ).sub( _a );
			_c.copy( corners[ flip ? 1 : 2 ] ).applyMatrix4( _matrix ).sub( _a );

			this._writeTriangle( array, offset, _color, material.side === DoubleSide );
			offset += LIGHT_STRIDE * 4;

		}

		for ( const { light, corner } of this._analyticLights ) {

			_color.copy( light.color ).multiplyScalar( isVisible( light ) ? light.intensity : 0 );
			_a.setFromMatrixPosition( light.matrixWorld );

			if ( light.isRectAreaLight === true ) {

				// half of the rectangle, which emits along its negative z-axis

				const sign = corner === 0 ? 1 : - 1;

				_a.set( - 0.5 * light.width * sign, - 0.5 * light.height * sign, 0 ).applyMatrix4( light.matrixWorld );
				_b.set( 0, light.height * sign, 0 ).transformDirection( light.matrixWorld ).multiplyScalar( light.height );
				_c.set( light.width * sign, 0, 0 ).transformDirection( light.matrixWorld ).multiplyScalar( light.width );

				this._writeTriangle( array, offset, _color, false );

			} else {

				let type = LIGHT_POINT;
				let power = 4 * Math.PI;

				_normal.set( 0, 0, 0 );
				array.fill( 0, offset + 8, offset + 12 );

				if ( light.isDirectionalLight === true || light.isSpotLight === true ) {

					light.target.updateWorldMatrix( true, false );
					_normal.setFromMatrixPosition( light.target.matrixWorld ).sub( _a ).normalize();

				}

				if ( light.isDirectionalLight === true ) {

					type = LIGHT_DIRECTIONAL;

				} else {

					array[ offset + 8 ] = light.distance;
					array[ offset + 9 ] = light.decay;

					if ( light.isSpotLight === true ) {

						type = LIGHT_SPOT;
						power = 2 * Math.PI * ( 1 - Math.cos( light.angle ) );
						array[ offset + 10 ] = Math.cos( light.angle );
						array[ offset + 11 ] = Math.cos( light.angle * ( 1 - light.penumbra ) );

					}

				}

				_a.toArray( array, offset );
				_normal.toArray( array, offset + 4 );
				array[ offset + 7 ] = type;
				_color.toArray( array, offset + 12 );
				array[ offset + 3 ] = power * getLuminance( _color );
				array[ offset + 15 ] = 1;

			}

			offset += LIGHT_STRIDE * 4;

		}

		// the lights are picked by their power: the cumulative share and the density of a sample

		let total = 0;
		for ( let i = this._lightOffset * 4; i < offset; i += LIGHT_STRIDE * 4 ) total += array[ i + 3 ];

		let cumulative = 0;
		this.lightHistoryValid.value = previousData === this._data;

		for ( let i = this._lightOffset * 4, j = 0; i < offset; i += LIGHT_STRIDE * 4, j ++ ) {

			const active = array[ i + 3 ] > 0 ? 1 : 0;
			if ( this._activeLights[ j ] !== active ) this.lightHistoryValid.value = false;
			this._activeLights[ j ] = active;

			const share = total > 0 ? array[ i + 3 ] / total : 0;

			cumulative += share;
			array[ i + 3 ] = cumulative;
			array[ i + 15 ] *= share;

		}

		attribute.needsUpdate = true;

	}

	/**
	 * Writes the emissive triangle in the scratch vectors, with its power and one over its area.
	 *
	 * @private
	 * @param {Float32Array} array - The target.
	 * @param {number} offset - The offset of the light.
	 * @param {Color} emission - The emitted radiance.
	 * @param {boolean} doubleSided - Whether both sides emit.
	 */
	_writeTriangle( array, offset, emission, doubleSided ) {

		const area = _normal.crossVectors( _b, _c ).length() / 2;

		_a.toArray( array, offset );
		_b.toArray( array, offset + 4 );
		_c.toArray( array, offset + 8 );
		emission.toArray( array, offset + 12 );

		array[ offset + 3 ] = Math.PI * area * getLuminance( emission ) * ( doubleSided ? 2 : 1 );
		array[ offset + 7 ] = doubleSided ? LIGHT_TRIANGLE_DOUBLE : LIGHT_TRIANGLE;
		array[ offset + 15 ] = area > 0 ? 1 / area : 0;

	}

	/**
	 * Returns the radiance that a material emits.
	 *
	 * @private
	 * @param {Material} material - The material.
	 * @return {Color} The emission, in a scratch object.
	 */
	_getEmission( material ) {

		if ( material.isMeshBasicMaterial === true ) return _color.copy( material.color ).multiply( this._getAverageColor( material.map ) );
		if ( material.emissive === undefined ) return _color.setRGB( 0, 0, 0 );

		return _color.copy( material.emissive ).multiplyScalar( material.emissiveIntensity ).multiply( this._getAverageColor( material.emissiveMap ) );

	}

	/**
	 * Copies the maps of the materials to the layers of one texture, which the hits sample.
	 *
	 * @private
	 */
	_createMaps() {

		const layers = [];

		for ( const { map, emissiveMap } of this._materials ) {

			for ( const source of [ map, emissiveMap ] ) {

				if ( ! source || source.channel !== 0 || this._layers.has( source ) ) continue;

				const pixels = readPixels( source, MAP_SIZE );
				if ( pixels === null ) continue;

				this._layers.set( source, layers.length );
				layers.push( pixels );

			}

		}

		if ( layers.length === 0 ) return;

		const data = new Uint8Array( MAP_SIZE * MAP_SIZE * 4 * layers.length );
		layers.forEach( ( pixels, i ) => data.set( pixels, i * pixels.length ) );

		this._maps = new DataArrayTexture( data, MAP_SIZE, MAP_SIZE, layers.length );
		this._maps.colorSpace = SRGBColorSpace;
		this._maps.wrapS = this._maps.wrapT = RepeatWrapping;
		this._maps.minFilter = this._maps.magFilter = LinearFilter;
		this._maps.needsUpdate = true;

	}

	/**
	 * Writes the transform, the layer and the wrapping of a map. The scratch color takes the average of a map without a layer.
	 *
	 * @private
	 * @param {Float32Array} array - The target.
	 * @param {number} offset - The offset of the map.
	 * @param {?Texture} map - The texture.
	 */
	_writeMap( array, offset, map ) {

		const layer = map ? this._layers.get( map ) ?? - 1 : - 1;

		array[ offset + 3 ] = layer;

		if ( layer === - 1 ) {

			_color.multiply( this._getAverageColor( map ) );
			return;

		}

		if ( map.matrixAutoUpdate === true ) map.updateMatrix();

		const { elements } = map.matrix;

		for ( let i = 0; i < 3; i ++ ) {

			array[ offset + i ] = elements[ i * 3 ];
			array[ offset + 4 + i ] = elements[ i * 3 + 1 ];

		}

		array[ offset + 7 ] = WRAPPINGS.indexOf( map.wrapS ) + 3 * WRAPPINGS.indexOf( map.wrapT );

	}

	/**
	 * Returns the average color of a texture.
	 *
	 * @private
	 * @param {?Texture} map - The texture.
	 * @return {Color} The average color, white without a readable image.
	 */
	_getAverageColor( map ) {

		if ( ! map || ! map.image ) return _white;

		let average = this._averages.get( map );

		if ( average === undefined ) {

			average = new Color( 1, 1, 1 );

			const size = 16;
			const data = readPixels( map, size );

			if ( data !== null ) {

				const sum = [ 0, 0, 0 ];
				for ( let i = 0; i < data.length; i ++ ) if ( i % 4 < 3 ) sum[ i % 4 ] += data[ i ] / ( 255 * size * size );

				average.setRGB( ...sum, SRGBColorSpace );

			}

			this._averages.set( map, average );

		}

		return average;

	}

	/**
	 * Creates the TSL functions that trace the scene, sample its lights and access the cache.
	 *
	 * @private
	 */
	_createFunctions() {

		const { raycastFirstHit, raycastAnyHit, sampleTrianglePoint } = this._bvh.fns;
		const { objects } = this._bvh.storage;
		const data = this._data;
		const cache = this._cache;
		const maps = this._maps;
		const lightCount = this.lightCount;
		const lightItem = ( index, item ) => data.element( index.mul( LIGHT_STRIDE ).add( this._lightOffset + item ) );

		/**
		 * Traces a ray. Returns the bits of the distance, the normal facing the ray, the uv and the material plus one,
		 * with the highest bit set for back faces, or zeros for a miss.
		 */
		const trace = wgslTagFn/* wgsl */`
			fn restirTrace( origin: vec3f, direction: vec3f ) -> vec4u {

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = 0.0;

				var hit: ${ rayIntersectionResultStruct };

				if ( ! ${ raycastFirstHit }( ray, &hit ) ) {

					return vec4u( 0u );

				}

				let object = ${ objects }[ hit.objectIndex ];
				let point = ${ sampleTrianglePoint }( hit.barycoord, hit.indices.xyz, object.attributesOffset );

				var normal = ( transpose( object.inverseMatrixWorld ) * vec4f( point.normal.xyz, 0.0 ) ).xyz;

				if ( dot( normal, normal ) < 1e-12 ) {

					normal = hit.normal;

				}

				normal = normalize( normal );
				normal = select( normal, - normal, dot( normal, direction ) > 0.0 );

				let n = normal / ( abs( normal.x ) + abs( normal.y ) + abs( normal.z ) );
				let folded = ( 1.0 - abs( n.yx ) ) * select( vec2f( - 1.0 ), vec2f( 1.0 ), n.xy >= vec2f( 0.0 ) );

				return vec4u(
					bitcast<u32>( hit.dist ),
					pack2x16snorm( select( folded, n.xy, n.z >= 0.0 ) ),
					${ maps !== null ? 'pack2x16float( point.uv )' : '0u' },
					( object._alignment0 + 1u ) | select( 0u, 0x80000000u, hit.side < 0.0 )
				);

			}
		`;

		this.trace = ( origin, direction ) => {

			const hit = trace( origin, direction ).toVar();

			return {
				isMiss: hit.w.equal( 0 ),
				distance: uintBitsToFloat( hit.x ),
				normal: unpackOctahedralToNormal( unpackSnorm2x16( hit.y ) ),
				uv: unpackHalf2x16( hit.z ),
				material: hit.w.bitAnd( 0x7fffffff ).sub( 1 ),
				isFront: hit.w.lessThan( uint( 0x80000000 ) )
			};

		};

		/**
		 * Whether nothing blocks a ray. A distance of zero is unbounded.
		 */
		this.visible = wgslTagFn/* wgsl */`
			fn restirVisible( origin: vec3f, direction: vec3f, maxDist: f32 ) -> bool {

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = maxDist;

				return ! ${ raycastAnyHit }( ray );

			}
		`;

		// the entry of a cell, or -1. A cell is a cube and the main axis of the normal

		const findCell = wgslTagFn/* wgsl */`
			fn restirFindCell( position: vec3f, normal: vec3f, jitter: vec3f, size: f32, insert: bool ) -> i32 {

				let a = abs( normal );
				let axis = select( select( 2u, 1u, a.y >= a.z ), 0u, a.x >= a.y && a.x >= a.z );
				let side = u32( normal[ axis ] < 0.0 );

				let cell = bitcast<vec3u>( vec3i( floor( position / size + jitter + normal * 0.0625 ) ) );
				let tag = bitcast<u32>( size ) ^ ( axis * 2u + side );

				var hash = ( cell.x * 73856093u ) ^ ( cell.y * 19349663u ) ^ ( cell.z * 83492791u ) ^ ( tag * 2654435761u );
				let key = hash | 1u;

				hash = ( cell.x + 0x9e3779b9u * ( cell.y + 0x9e3779b9u * ( cell.z + 0x9e3779b9u * tag ) ) ) * 747796405u + 2891336453u;
				hash = ( ( hash >> ( ( hash >> 28u ) + 4u ) ) ^ hash ) * 277803737u;
				hash = ( hash >> 22u ) ^ hash;

				for ( var i = 0u; i < ${ CACHE_PROBES }u; i ++ ) {

					let entry = ( ( hash + i ) & ${ CACHE_SIZE - 1 }u ) * ${ CACHE_STRIDE }u;
					let stored = atomicLoad( &${ cache }[ entry ] );

					if ( stored == key ) {

						return i32( entry );

					}

					if ( stored == 0u && insert ) {

						let result = atomicCompareExchangeWeak( &${ cache }[ entry ], 0u, key );

						if ( result.exchanged || result.old_value == key ) {

							return i32( entry );

						}

					}

				}

				return - 1;

			}
		`;

		// the size of the cells, a power of two of the smallest one that covers a constant angle

		const getCellSize = Fn( ( [ position ] ) => {

			const level = length( position.sub( this.cameraPosition ) ).mul( 0.02 ).div( this.cellSize ).max( 1 ).log2().ceil();

			return this.cellSize.mul( level.exp2() );

		}, { position: 'vec3', return: 'float' } );

		// the cached irradiance and its number of samples, the total or without the direct light

		const readCache = Fn( ( [ position, normal, u, item ] ) => {

			const size = getCellSize( position ).toVar();
			const jitter = orthonormalBasis( normal ).mul( vec3( u.sub( 0.5 ), 0 ) );
			const entry = findCell( position, normal, jitter, size, bool( false ) ).toVar();

			const read = () => {

				const result = vec4( 0 ).toVar();

				If( entry.greaterThanEqual( 0 ), () => {

					const load = ( offset ) => uintBitsToFloat( atomicLoad( cache.element( uint( entry ).add( offset ) ) ) );

					result.assign( vec4( load( item ), load( item.add( 1 ) ), load( item.add( 2 ) ), load( uint( CACHE_TOTAL + 3 ) ) ) );

				} );

				return result;

			};

			const result = read();

			// the jittered lookup dithers the borders of the cells, but can leave the surface

			If( result.w.lessThan( CACHE_WARM ), () => {

				entry.assign( findCell( position, normal, vec3( 0 ), size, bool( false ) ) );
				result.assign( read() );

			} );

			return result;

		}, { position: 'vec3', normal: 'vec3', u: 'vec2', item: 'uint', return: 'vec4' } );

		const writeCache = Fn( ( [ position, normal, total, indirect ] ) => {

			const entry = findCell( position, normal, vec3( 0 ), getCellSize( position ), bool( true ) ).toVar();

			If( entry.greaterThanEqual( 0 ), () => {

				const add = ( offset, value ) => atomicAdd( cache.element( uint( entry ).add( offset ) ), uint( value ) );
				const scale = float( CACHE_PRECISION ).div( this._maxIrradiance );

				// Reserve a slot before adding RGB so even a full cell of clamped samples fits in u32.

				If( add( 7, 1 ).lessThan( uint( CACHE_MAX_SAMPLES ) ), () => {

					[ total, indirect ].forEach( ( value, i ) => {

						const fixed = value.min( this._maxIrradiance ).mul( scale ).toVar();

						add( i * 3 + 1, fixed.x );
						add( i * 3 + 2, fixed.y );
						add( i * 3 + 3, fixed.z );

					} );

				} );

			} );

		} );

		/**
		 * The radiance of the sky.
		 */
		this.skyRadiance = Fn( ( [ direction ] ) => {

			const { environment } = this.scene;

			if ( environment !== null && environment.mapping === EquirectangularReflectionMapping ) {

				return texture( environment, equirectUV( this._skyRotation.mul( vec4( direction, 0 ) ).xyz ) ).level( 0 ).rgb.mul( this._skyIntensity );

			}

			return vec3( this._skyColor );

		} );

		// the color of a map at a hit, white without one

		const sampleMap = Fn( ( [ item, uv ] ) => {

			const u = data.element( item ).toVar();
			const v = data.element( item.add( 1 ) ).toVar();
			const color = vec3( 1 ).toVar();

			If( u.w.greaterThanEqual( 0 ), () => {

				const coord = vec2( dot( u.xyz, vec3( uv, 1 ) ), dot( v.xyz, vec3( uv, 1 ) ) ).toVar();
				const wrapping = vec2( v.w.mod( 3 ), v.w.div( 3 ).floor() );
				const mirrored = coord.sub( coord.mul( 0.5 ).floor().mul( 2 ) ).sub( 1 ).abs().oneMinus();
				const border = 0.5 / MAP_SIZE;

				// the layers repeat

				coord.assign( mix( coord, coord.clamp( border, 1 - border ), vec2( wrapping.equal( vec2( 1 ) ) ) ) );
				coord.assign( mix( coord, mirrored.clamp( border, 1 - border ), vec2( wrapping.equal( vec2( 2 ) ) ) ) );

				color.assign( texture( maps, coord ).depth( int( u.w ) ).level( 0 ).rgb );

			} );

			return color;

		}, { item: 'uint', uv: 'vec2', return: 'vec3' } );

		/**
		 * The reflectance and the emission of the material of a hit. The specular reflection counts as diffuse.
		 */
		this.hitMaterial = ( hit ) => {

			const base = hit.material.mul( MATERIAL_STRIDE ).toVar();
			const surface = data.element( base ).toVar();
			const emission = data.element( base.add( 1 ) ).toVar();
			const { isFront } = hit;

			if ( maps !== null ) {

				surface.rgb.mulAssign( sampleMap( base.add( 2 ), hit.uv ) );
				emission.rgb.mulAssign( sampleMap( base.add( 4 ), hit.uv ) );

			}

			const emits = emission.w.equal( DoubleSide ).or( emission.w.equal( FrontSide ).and( isFront ) ).or( emission.w.equal( BackSide ).and( isFront.not() ) );

			// the diffuse color plus the reflectance at normal incidence

			const f0 = mix( vec3( 0.04 ), surface.rgb, surface.w ).toVar();
			const color = surface.rgb.mul( surface.w.oneMinus() ).mul( f0.oneMinus() ).add( f0 );

			return { color, emission: select( emits, emission.rgb, vec3( 0 ) ) };

		};

		/**
		 * Picks a light by its power.
		 */
		this.sampleLight = Fn( ( [ u ] ) => {

			const low = int( 0 ).toVar();
			const high = int( Math.max( lightCount, 1 ) - 1 ).toVar();

			Loop( Math.ceil( Math.log2( Math.max( lightCount, 2 ) ) ), () => {

				const middle = low.add( high ).shiftRight( 1 ).toVar();

				If( lightItem( middle, 0 ).w.lessThanEqual( u ), () => {

					low.assign( middle.add( 1 ).min( high ) );

				} ).Else( () => {

					high.assign( middle );

				} );

			} );

			return uint( low );

		}, { u: 'float', return: 'uint' } );

		/**
		 * The density of a sample of a light.
		 */
		this.lightDensity = ( index ) => lightItem( index, 3 ).w;

		/**
		 * Rays cannot hit analytic lights, including rectangles sampled as two triangles.
		 */
		this.isAnalyticLight = ( index ) => index.greaterThanEqual( uint( this._emitters.length ) );

		/**
		 * The direction and distance from a position to a point on a light. The distance is zero for directional lights.
		 */
		this.lightVector = Fn( ( [ index, packedUV, position ] ) => {

			const origin = lightItem( index, 0 ).toVar();
			const edge = lightItem( index, 1 ).toVar();
			const point = origin.xyz.toVar();

			If( edge.w.lessThan( LIGHT_POINT ), () => {

				const u = unpackUnorm2x16( packedUV ).toVar();
				const s = sqrt( u.x ).toVar();

				point.addAssign( edge.xyz.mul( s.mul( u.y.oneMinus() ) ).add( lightItem( index, 2 ).xyz.mul( s.mul( u.y ) ) ) );

			} );

			const offset = point.sub( position ).toVar();
			const distance = length( offset ).max( 1e-6 ).toVar();

			return select( edge.w.equal( LIGHT_DIRECTIONAL ), vec4( edge.xyz.negate(), 0 ), vec4( offset.div( distance ), distance ) );

		}, { index: 'uint', packedUV: 'uint', position: 'vec3', return: 'vec4' } );

		/**
		 * The light arriving along a vector of `lightVector()`: per area for emissive triangles, else the irradiance facing the light.
		 */
		this.lightRadiance = Fn( ( [ index, vector ] ) => {

			const edge = lightItem( index, 1 ).toVar();
			const params = lightItem( index, 2 ).toVar();
			const falloff = float( 1 ).toVar();

			If( edge.w.lessThan( LIGHT_POINT ), () => {

				const cosine = dot( normalize( cross( edge.xyz, params.xyz ) ), vector.xyz ).negate().toVar();

				falloff.assign( select( edge.w.equal( LIGHT_TRIANGLE_DOUBLE ), cosine.abs(), cosine.max( 0 ) ).div( vector.w.mul( vector.w ).max( 1e-6 ) ) );

			} ).ElseIf( edge.w.lessThan( LIGHT_DIRECTIONAL ), () => {

				// like getDistanceAttenuation() and SpotLightNode

				falloff.assign( vector.w.pow( params.y ).max( 0.01 ).reciprocal() );
				falloff.mulAssign( select( params.x.greaterThan( 0 ), vector.w.div( params.x.max( 1e-6 ) ).pow( 4 ).oneMinus().clamp().pow2(), float( 1 ) ) );

				If( edge.w.equal( LIGHT_SPOT ), () => {

					falloff.mulAssign( smoothstep( params.z, params.w, dot( vector.xyz, edge.xyz ).negate() ) );

				} );

			} );

			return lightItem( index, 3 ).rgb.mul( falloff );

		}, { index: 'uint', vector: 'vec4', return: 'vec3' } );

		// the irradiance from one light, picked from a few candidates with resampled importance sampling

		const directIrradiance = Fn( ( [ position, normal, pixel, dimension ] ) => {

			const irradiance = vec3( 0 ).toVar();

			if ( lightCount === 0 ) return irradiance;

			if ( this.singleDeltaLight ) {

				const vector = this.lightVector( uint( 0 ), uint( 0 ), position ).toVar();
				const cosine = dot( normal, vector.xyz ).toVar();

				If( cosine.greaterThan( 0 ).and( this.visible( position, vector.xyz, vector.w.mul( 0.999 ) ) ), () => {

					irradiance.assign( this.lightRadiance( uint( 0 ), vector ).mul( cosine ).min( this._maxIrradiance ) );

				} );

				return irradiance;

			}

			const vector = vec4( 0 ).toVar();
			const sum = float( 0 ).toVar();

			Loop( { start: uint( 0 ), end: uint( LIGHT_CANDIDATES ), type: 'uint', condition: '<' }, ( { i } ) => {

				const u = random4( pixel, this.frame, dimension.add( i ) ).toVar();
				const index = this.sampleLight( u.x ).toVar();
				const candidate = this.lightVector( index, packUnorm2x16( u.yz ), position ).toVar();
				const light = this.lightRadiance( index, candidate ).mul( dot( normal, candidate.xyz ).max( 0 ) ).toVar();
				const target = luminance( light ).toVar();

				If( target.greaterThan( 0 ), () => {

					const weight = target.div( this.lightDensity( index ) ).toVar();

					sum.addAssign( weight );

					If( u.w.mul( sum ).lessThan( weight ), () => {

						vector.assign( candidate );
						irradiance.assign( light.div( target ) );

					} );

				} );

			} );

			If( sum.greaterThan( 0 ), () => {

				irradiance.mulAssign( sum.div( LIGHT_CANDIDATES ) );

				If( this.visible( position, vector.xyz, vector.w.mul( 0.999 ) ).not(), () => {

					irradiance.assign( vec3( 0 ) );

				} );

			} );

			return irradiance.min( this._maxIrradiance );

		}, { position: 'vec3', normal: 'vec3', pixel: 'uvec2', dimension: 'uint', return: 'vec3' } );

		/**
		 * The irradiance at a hit, whose position is above the surface. Comes from the cache, unless `train` samples it to update
		 * the cache or `sharp` asks for a new sample of the direct light.
		 */
		this.hitIrradiance = Fn( ( [ position, normal, pixel, dimension, train, sharp ] ) => {

			const u = random4( pixel, this.frame, dimension ).toVar();
			const irradiance = vec4( 0 ).toVar();

			If( train.not(), () => {

				irradiance.assign( readCache( position, normal, u.xy, select( sharp, uint( CACHE_INDIRECT ), uint( CACHE_TOTAL ) ) ) );

			} );

			const isCold = irradiance.w.lessThan( CACHE_WARM ).toVar();

			If( isCold.or( sharp ), () => {

				const direct = directIrradiance( position, normal, pixel, dimension.add( 1 ) ).toVar();

				If( isCold, () => {

					const direction = cosineDirection( normal, u.zw ).toVar();
					const hit = this.trace( position, direction );
					const indirect = vec3( 0 ).toVar();

					If( hit.isMiss, () => {

						indirect.assign( this.skyRadiance( direction ).mul( Math.PI ) );

					} ).Else( () => {

						// the light emitted by the hit is part of the direct light

						const hitNormal = hit.normal.toVar();
						const hitPosition = position.add( direction.mul( hit.distance ) ).add( hitNormal.mul( this.bias ) ).toVar();
						const next = readCache( hitPosition, hitNormal, u.xy, uint( CACHE_TOTAL ) ).toVar();

						If( next.w.lessThan( CACHE_WARM ), () => {

							next.rgb.assign( directIrradiance( hitPosition, hitNormal, pixel, dimension.add( 1 + LIGHT_CANDIDATES ) ) );

						} );

						indirect.assign( next.rgb.mul( this.hitMaterial( hit ).color ) );

					} );

					indirect.assign( indirect.min( this._maxIrradiance ) );
					writeCache( position, normal, direct.add( indirect ), indirect );

					irradiance.rgb.assign( indirect );

				} );

				irradiance.rgb.addAssign( direct );

			} );

			return irradiance.rgb;

		}, { position: 'vec3', normal: 'vec3', pixel: 'uvec2', dimension: 'uint', train: 'bool', sharp: 'bool', return: 'vec3' } );

		this.getCellSize = getCellSize;

	}

	/**
	 * Creates the kernel that adds the samples of the last frame to the averages of the cache.
	 *
	 * @private
	 */
	_createResolve() {

		const cache = this._cache;

		this._resolveCache = Fn( () => {

			const base = instanceIndex.mul( CACHE_STRIDE ).toVar();
			const item = ( offset ) => cache.element( base.add( offset ) );
			const loadFloat = ( offset ) => uintBitsToFloat( atomicLoad( item( offset ) ) );
			const storeFloat = ( offset, value ) => atomicStore( item( offset ), floatBitsToUint( value ) );

			If( atomicLoad( item( 0 ) ).notEqual( 0 ), () => {

				const count = float( atomicLoad( item( 7 ) ) ).min( CACHE_MAX_SAMPLES ).toVar();

				If( count.equal( 0 ), () => {

					const age = loadFloat( CACHE_INDIRECT + 3 ).add( 1 ).toVar();

					storeFloat( CACHE_INDIRECT + 3, age );

					If( age.greaterThan( CACHE_LIFETIME ), () => {

						for ( let i = 0; i < CACHE_STRIDE; i ++ ) atomicStore( item( i ), uint( 0 ) );

					} );

				} ).Else( () => {

					const history = loadFloat( CACHE_TOTAL + 3 ).add( count ).min( CACHE_HISTORY ).toVar();
					const alpha = max( count.div( history ), 1 / CACHE_FRAMES ).min( 1 ).toVar();
					const scale = this._maxIrradiance.div( CACHE_PRECISION ).div( count ).toVar();

					[ CACHE_TOTAL, CACHE_INDIRECT ].forEach( ( target, i ) => {

						for ( let c = 0; c < 3; c ++ ) {

							const source = item( i * 3 + 1 + c );
							const average = float( atomicLoad( source ) ).mul( scale );

							storeFloat( target + c, mix( loadFloat( target + c ), average, alpha ) );
							atomicStore( source, uint( 0 ) );

						}

					} );

					storeFloat( CACHE_TOTAL + 3, history );
					storeFloat( CACHE_INDIRECT + 3, float( 0 ) );
					atomicStore( item( 7 ), uint( 0 ) );

				} );

			} );

		} )().compute( CACHE_SIZE ).setName( 'ReSTIR / Resolve Cache' );

	}

	/**
	 * Frees internal resources.
	 */
	dispose() {

		this._bvh.dispose();
		this._data.value.dispose();
		this._cache.value.dispose();
		this._maps?.dispose();
		this._resolveCache.dispose();

	}

}

const _white = /*@__PURE__*/ new Color( 1, 1, 1 );

const WRAPPINGS = [ RepeatWrapping, ClampToEdgeWrapping, MirroredRepeatWrapping ];

// the image of a texture as sRGB pixels, from the bottom row of its uvs, or null

function readPixels( { image, flipY, colorSpace }, size ) {

	try {

		const context = new OffscreenCanvas( size, size ).getContext( '2d' );
		context.imageSmoothingQuality = 'high';
		if ( flipY === true ) context.setTransform( 1, 0, 0, - 1, 0, size );
		context.drawImage( image, 0, 0, size, size );

		const { data } = context.getImageData( 0, 0, size, size );

		if ( colorSpace !== SRGBColorSpace ) {

			const color = new Color();

			for ( let i = 0; i < data.length; i += 4 ) {

				color.fromArray( data, i ).multiplyScalar( 1 / 255 ).convertLinearToSRGB().multiplyScalar( 255 ).toArray( data, i );

			}

		}

		return data;

	} catch {

		return null; // compressed and data textures are not drawable

	}

}

function isVisible( object ) {

	while ( object !== null ) {

		if ( object.visible === false ) return false;
		object = object.parent;

	}

	return true;

}

function getLuminance( { r, g, b } ) {

	return 0.2126 * r + 0.7152 * g + 0.0722 * b;

}

/**
 * The BVH of the scene. The record of an object also stores its material, in the padding of the record.
 *
 * @private
 */
class SceneBVH extends BVHComputeData {

	constructor( scene, owner ) {

		super( scene, { attributes: { position: 'vec4f', normal: 'oct16', ...( owner._maps !== null && { uv: '2x16float' } ) } } );

		this.owner = owner;
		this._tlasLength = 0;

	}

	async update() {

		await super.update();

		// Only the top-level nodes at the start of the buffer change on refit.

		this._tlasLength = 0;
		this.bvh.traverse( () => {

			this._tlasLength += bvhNodeStruct.getLength();

		} );

	}

	updateTransforms() {

		super.updateTransforms();

		const nodes = this.storage.nodes.value;
		if ( nodes.updateRanges.length === 0 ) nodes.addUpdateRange( 0, this._tlasLength );

	}

	writeObjectRecord( info, premultiplyMatrix, writeOffset, targetBuffer ) {

		super.writeObjectRecord( info, premultiplyMatrix, writeOffset, targetBuffer );

		const { object, group } = info;
		const material = Array.isArray( object.material ) ? this.owner._meshes.get( object ).ranges[ group ].material : object.material;

		const data = new Uint32Array( targetBuffer );
		const offset = writeOffset * this.structs.objectRecord.getLength();

		if ( material.transparent || ! material.visible ) data[ offset + 32 ] = 0;
		data[ offset + 35 ] = this.owner._materialIndices.get( material );

	}

}

export { ReSTIRScene, cosineDirection, random4 };
