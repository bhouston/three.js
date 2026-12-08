import { Box3, Color, Matrix4, Vector2, Vector3, BackSide, DoubleSide, SRGBColorSpace } from 'three/webgpu';

const _matrix = /*@__PURE__*/ new Matrix4();
const _identity = /*@__PURE__*/ new Matrix4();
const _box = /*@__PURE__*/ new Box3();
const _va = /*@__PURE__*/ new Vector3();
const _vb = /*@__PURE__*/ new Vector3();
const _vc = /*@__PURE__*/ new Vector3();
const _ab = /*@__PURE__*/ new Vector3();
const _ac = /*@__PURE__*/ new Vector3();
const _uva = /*@__PURE__*/ new Vector2();
const _uvb = /*@__PURE__*/ new Vector2();
const _uvc = /*@__PURE__*/ new Vector2();
const _uv = /*@__PURE__*/ new Vector2();
const _color = /*@__PURE__*/ new Color();
const _albedo = /*@__PURE__*/ new Color();
const _emissive = /*@__PURE__*/ new Color();

const IMAGE_SAMPLE_SIZE = 64;

/**
 * Number of floats per triangle record: three positions (vec4 each, the first w holds the
 * index of the triangle's matrix), albedo (rgb + side flag) and emissive (rgb + unused).
 */
export const TRIANGLE_STRIDE = 20;

const _srgbLUT = new Float32Array( 256 );

for ( let i = 0; i < 256; i ++ ) {

	const c = i / 255;
	_srgbLUT[ i ] = ( c < 0.04045 ) ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );

}

class GrowableFloat32Array {

	constructor( initialSize ) {

		this.array = new Float32Array( initialSize );
		this.length = 0;

	}

	ensure( count ) {

		if ( this.length + count > this.array.length ) {

			let size = this.array.length * 2;
			while ( size < this.length + count ) size *= 2;

			const array = new Float32Array( size );
			array.set( this.array );
			this.array = array;

		}

	}

	push4( x, y, z, w ) {

		const a = this.array, i = this.length;
		a[ i ] = x; a[ i + 1 ] = y; a[ i + 2 ] = z; a[ i + 3 ] = w;
		this.length += 4;

	}

	result() {

		return this.array.slice( 0, this.length );

	}

}

/**
 * Downscales a texture image into a small pixel buffer so triangle colors can be
 * looked up on the CPU. Returns `null` for images that cannot be read.
 *
 * @private
 * @param {Texture} texture - The texture.
 * @param {Map<string, ?Object>} cache - Cache keyed by texture uuid.
 * @return {?{data: Uint8ClampedArray, width: number, height: number, srgb: boolean}} The image sampler.
 */
function getImageSampler( texture, cache ) {

	if ( cache.has( texture.uuid ) ) return cache.get( texture.uuid );

	let sampler = null;
	const image = texture.image;

	if ( image && texture.isCompressedTexture !== true ) {

		const srgb = texture.colorSpace === SRGBColorSpace;

		if ( image.data !== undefined && image.width !== undefined ) {

			// DataTexture (RGBA 8-bit only)

			if ( image.data.length === image.width * image.height * 4 && image.data.BYTES_PER_ELEMENT === 1 ) {

				sampler = { data: image.data, width: image.width, height: image.height, srgb };

			}

		} else if ( image.width > 0 && image.height > 0 ) {

			try {

				const size = IMAGE_SAMPLE_SIZE;
				const canvas = ( typeof OffscreenCanvas !== 'undefined' ) ? new OffscreenCanvas( size, size ) : document.createElement( 'canvas' );
				canvas.width = size;
				canvas.height = size;

				const context = canvas.getContext( '2d', { willReadFrequently: true } );
				context.imageSmoothingEnabled = true;
				context.imageSmoothingQuality = 'high';
				context.drawImage( image, 0, 0, size, size );

				sampler = { data: context.getImageData( 0, 0, size, size ).data, width: size, height: size, srgb };

			} catch ( e ) {

				sampler = null;

			}

		}

	}

	cache.set( texture.uuid, sampler );

	return sampler;

}

/**
 * Samples the given texture at the given uv coordinates. The result is written
 * into `target` (linear rgb) and the alpha is returned.
 *
 * @private
 */
function sampleTexture( texture, sampler, uv, target ) {

	_uv.copy( uv );
	texture.transformUv( _uv );

	const x = Math.min( sampler.width - 1, Math.max( 0, Math.floor( _uv.x * sampler.width ) ) );
	const y = Math.min( sampler.height - 1, Math.max( 0, Math.floor( _uv.y * sampler.height ) ) );
	const i = ( y * sampler.width + x ) * 4;
	const data = sampler.data;

	if ( sampler.srgb ) {

		target.setRGB( _srgbLUT[ data[ i ] ], _srgbLUT[ data[ i + 1 ] ], _srgbLUT[ data[ i + 2 ] ] );

	} else {

		target.setRGB( data[ i ] / 255, data[ i + 1 ] / 255, data[ i + 2 ] / 255 );

	}

	return data[ i + 3 ] / 255;

}

function getMaterialInfo( material, cache, imageCache ) {

	if ( cache.has( material ) ) return cache.get( material );

	const unlit = material.isMeshBasicMaterial === true || material.isMeshBasicNodeMaterial === true;

	const info = {
		unlit,
		side: material.side === BackSide ? 1 : ( material.side === DoubleSide ? 2 : 0 ),
		opacity: material.transparent === true || material.alphaTest > 0 ? material.opacity : 1,
		alphaTest: material.alphaTest || 0,
		color: material.color ? material.color : null,
		metalness: material.metalnessMap ? 0 : ( material.metalness || 0 ), // ponytail: metalness maps are not sampled, such materials bounce as dielectrics
		emissive: ( ! unlit && material.emissive ) ? material.emissive : null,
		emissiveIntensity: material.emissiveIntensity !== undefined ? material.emissiveIntensity : 1,
		map: null,
		mapSampler: null,
		alphaMap: null,
		alphaMapSampler: null,
		emissiveMap: null,
		emissiveMapSampler: null
	};

	if ( material.map && material.map.isTexture ) {

		info.mapSampler = getImageSampler( material.map, imageCache );
		if ( info.mapSampler !== null ) info.map = material.map;

	}

	if ( material.alphaMap && material.alphaMap.isTexture && ( material.transparent === true || info.alphaTest > 0 ) ) {

		info.alphaMapSampler = getImageSampler( material.alphaMap, imageCache );
		if ( info.alphaMapSampler !== null ) info.alphaMap = material.alphaMap;

	}

	if ( ! unlit && material.emissiveMap && material.emissiveMap.isTexture ) {

		info.emissiveMapSampler = getImageSampler( material.emissiveMap, imageCache );
		if ( info.emissiveMapSampler !== null ) info.emissiveMap = material.emissiveMap;

	}

	// the uv transform is normally updated by the renderer

	if ( info.map !== null && info.map.matrixAutoUpdate === true ) info.map.updateMatrix();
	if ( info.alphaMap !== null && info.alphaMap.matrixAutoUpdate === true ) info.alphaMap.updateMatrix();
	if ( info.emissiveMap !== null && info.emissiveMap.matrixAutoUpdate === true ) info.emissiveMap.updateMatrix();

	cache.set( material, info );

	return info;

}

/**
 * Returns `true` if the object should contribute geometry to the voxel volume.
 *
 * @private
 */
function isVoxelizable( object, layers, exclude ) {

	return object.isMesh === true && object.isSkyMesh !== true && object.isBatchedMesh !== true &&
		layers.test( object.layers ) === true && exclude.has( object ) === false && object.geometry !== undefined;

}

/**
 * Returns `true` if the object or one of its ancestors is dynamic.
 *
 * @private
 */
function isDynamic( object, dynamic ) {

	while ( object !== null ) {

		if ( dynamic.has( object ) ) return true;

		object = object.parent;

	}

	return false;

}

/**
 * Collects the triangles of all meshes in the scene as flat records suitable for GPU
 * voxelization. Static meshes are stored in world space. The meshes below a dynamic object
 * follow in local space, each with the index of a matrix that places it. Per-triangle albedo and emissive colors are resolved on the CPU
 * (material color multiplied with a texture lookup at the triangle's centroid).
 *
 * @param {Scene} scene - The scene.
 * @param {Object} options - Options.
 * @param {Layers} options.layers - Objects must pass this layer test.
 * @param {Set<Object3D>} options.exclude - Objects to skip.
 * @param {Set<Object3D>} options.dynamic - Objects whose meshes move.
 * @param {number} options.minOpacity - Triangles with lower opacity are skipped.
 * @return {{data: Float32Array, count: number, staticCount: number, meshes: Array<Mesh>}} The triangle records, their count, the count of static triangles and the dynamic meshes. Mesh `i` uses matrix `i + 1`.
 */
export function collectSceneTriangles( scene, options ) {

	const { layers, exclude, dynamic, minOpacity } = options;

	const materialCache = new Map();
	const imageCache = new Map();
	const buffer = new GrowableFloat32Array( 1024 * TRIANGLE_STRIDE );

	function emit( a, b, c, albedo, emissive, side, matrixIndex ) {

		buffer.ensure( TRIANGLE_STRIDE );
		buffer.push4( a.x, a.y, a.z, matrixIndex );
		buffer.push4( b.x, b.y, b.z, 0 );
		buffer.push4( c.x, c.y, c.z, 0 );
		buffer.push4( albedo.r, albedo.g, albedo.b, side );
		buffer.push4( emissive.r, emissive.g, emissive.b, 0 );

	}

	function processMesh( mesh, matrixWorld, matrixIndex ) {

		const geometry = mesh.geometry;
		const positionAttribute = geometry.getAttribute( 'position' );

		if ( positionAttribute === undefined ) return;

		const index = geometry.index;
		const materials = Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ];
		const vertexCount = index !== null ? index.count : positionAttribute.count;
		const flipWinding = matrixWorld.determinantAffine() < 0;

		let groups = geometry.groups;

		if ( Array.isArray( mesh.material ) === false || groups.length === 0 ) {

			groups = [ { start: 0, count: vertexCount, materialIndex: 0 } ];

		}

		const drawRange = geometry.drawRange;
		const rangeStart = drawRange.start;
		const rangeEnd = Math.min( vertexCount, drawRange.start + drawRange.count );

		for ( const group of groups ) {

			const material = materials[ group.materialIndex ];

			if ( material === undefined || material === null || material.visible === false ) continue;

			const info = getMaterialInfo( material, materialCache, imageCache );

			if ( info.opacity < minOpacity ) continue;

			const uvAttribute = info.map !== null ? geometry.getAttribute( info.map.channel > 0 ? 'uv' + info.map.channel : 'uv' ) : null;
			const alphaUVAttribute = info.alphaMap !== null ? geometry.getAttribute( info.alphaMap.channel > 0 ? 'uv' + info.alphaMap.channel : 'uv' ) : null;
			const emissiveUVAttribute = info.emissiveMap !== null ? geometry.getAttribute( info.emissiveMap.channel > 0 ? 'uv' + info.emissiveMap.channel : 'uv' ) : null;

			const start = Math.max( group.start, rangeStart );
			const end = Math.min( group.start + group.count, rangeEnd );

			for ( let i = start; i + 2 < end; i += 3 ) {

				const ia = index !== null ? index.getX( i ) : i;
				const ib = index !== null ? index.getX( i + 1 ) : i + 1;
				const ic = index !== null ? index.getX( i + 2 ) : i + 2;

				_va.fromBufferAttribute( positionAttribute, ia ).applyMatrix4( matrixWorld );
				_vb.fromBufferAttribute( positionAttribute, ib ).applyMatrix4( matrixWorld );
				_vc.fromBufferAttribute( positionAttribute, ic ).applyMatrix4( matrixWorld );

				// skip degenerate triangles

				_box.makeEmpty().expandByPoint( _va ).expandByPoint( _vb ).expandByPoint( _vc );

				if ( _box.min.distanceToSquared( _box.max ) < 1e-14 ) continue;
				if ( _ab.subVectors( _vb, _va ).cross( _ac.subVectors( _vc, _va ) ).lengthSq() === 0 ) continue;

				// resolve colors

				let alpha = info.opacity;

				if ( info.color !== null ) _albedo.copy( info.color ); else _albedo.setRGB( 1, 1, 1 );

				_albedo.multiplyScalar( 1 - info.metalness ); // metals have no diffuse bounce

				if ( uvAttribute !== undefined && uvAttribute !== null ) {

					_uva.fromBufferAttribute( uvAttribute, ia );
					_uvb.fromBufferAttribute( uvAttribute, ib );
					_uvc.fromBufferAttribute( uvAttribute, ic );
					_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

					alpha *= sampleTexture( info.map, info.mapSampler, _uva, _color );
					_albedo.multiply( _color );

				}

				if ( alphaUVAttribute !== undefined && alphaUVAttribute !== null ) {

					_uva.fromBufferAttribute( alphaUVAttribute, ia );
					_uvb.fromBufferAttribute( alphaUVAttribute, ib );
					_uvc.fromBufferAttribute( alphaUVAttribute, ic );
					_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

					sampleTexture( info.alphaMap, info.alphaMapSampler, _uva, _color );
					alpha *= _color.g;

				}

				if ( info.alphaTest > 0 && alpha < info.alphaTest ) continue;
				if ( alpha < minOpacity ) continue;

				if ( info.unlit ) {

					_emissive.copy( _albedo );
					_albedo.setRGB( 0, 0, 0 );

				} else {

					if ( info.emissive !== null ) {

						_emissive.copy( info.emissive ).multiplyScalar( info.emissiveIntensity );

						if ( emissiveUVAttribute !== undefined && emissiveUVAttribute !== null ) {

							_uva.fromBufferAttribute( emissiveUVAttribute, ia );
							_uvb.fromBufferAttribute( emissiveUVAttribute, ib );
							_uvc.fromBufferAttribute( emissiveUVAttribute, ic );
							_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

							sampleTexture( info.emissiveMap, info.emissiveMapSampler, _uva, _color );
							_emissive.multiply( _color );

						}

					} else {

						_emissive.setRGB( 0, 0, 0 );

					}

				}

				emit( _va, flipWinding ? _vc : _vb, flipWinding ? _vb : _vc, _albedo, _emissive, info.side, matrixIndex );

			}

		}

	}

	const meshes = [];

	scene.traverseVisible( ( object ) => {

		if ( isVoxelizable( object, layers, exclude ) === false ) return;

		if ( object.isInstancedMesh === true ) {

			for ( let i = 0; i < object.count; i ++ ) {

				object.getMatrixAt( i, _matrix );
				_matrix.premultiply( object.matrixWorld );
				processMesh( object, _matrix, 0 );

			}

		} else if ( isDynamic( object, dynamic ) ) {

			meshes.push( object );

		} else {

			processMesh( object, object.matrixWorld, 0 );

		}

	} );

	const staticCount = buffer.length / TRIANGLE_STRIDE;

	for ( let i = 0; i < meshes.length; i ++ ) processMesh( meshes[ i ], _identity, i + 1 );

	const data = buffer.result();

	return { data, count: data.length / TRIANGLE_STRIDE, staticCount, meshes };

}
