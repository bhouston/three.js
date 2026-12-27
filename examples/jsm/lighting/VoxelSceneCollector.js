import { Box3, Color, MathUtils, Matrix4, Vector2, Vector3, BackSide, DoubleSide, FrontSide, SRGBColorSpace } from 'three/webgpu';

const _matrix = /*@__PURE__*/ new Matrix4();
const _box = /*@__PURE__*/ new Box3();
const _va = /*@__PURE__*/ new Vector3();
const _vb = /*@__PURE__*/ new Vector3();
const _vc = /*@__PURE__*/ new Vector3();
const _uva = /*@__PURE__*/ new Vector2();
const _uvb = /*@__PURE__*/ new Vector2();
const _uvc = /*@__PURE__*/ new Vector2();
const _uv = /*@__PURE__*/ new Vector2();
const _color = /*@__PURE__*/ new Color();
const _albedo = /*@__PURE__*/ new Color();
const _emissive = /*@__PURE__*/ new Color();

const IMAGE_SAMPLE_SIZE = 64;
const POSITION_QUANTIZATION = 131072;

/**
 * Number of floats per triangle record: three positions (vec4 each, w unused),
 * albedo (rgb + side flag) and emissive (rgb + whether the triangle is part of a closed mesh).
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
		opacity: material.transparent === true ? material.opacity : 1,
		alphaTest: material.alphaTest || 0,
		color: material.color ? material.color : null,
		emissive: ( ! unlit && material.emissive ) ? material.emissive : null,
		emissiveIntensity: material.emissiveIntensity !== undefined ? material.emissiveIntensity : 1,
		map: null,
		mapSampler: null,
		emissiveMap: null,
		emissiveMapSampler: null
	};

	if ( material.map && material.map.isTexture ) {

		info.mapSampler = getImageSampler( material.map, imageCache );
		if ( info.mapSampler !== null ) info.map = material.map;

	}

	if ( ! unlit && material.emissiveMap && material.emissiveMap.isTexture ) {

		info.emissiveMapSampler = getImageSampler( material.emissiveMap, imageCache );
		if ( info.emissiveMapSampler !== null ) info.emissiveMap = material.emissiveMap;

	}

	// the uv transform is normally updated by the renderer

	if ( info.map !== null && info.map.matrixAutoUpdate === true ) info.map.updateMatrix();
	if ( info.emissiveMap !== null && info.emissiveMap.matrixAutoUpdate === true ) info.emissiveMap.updateMatrix();

	cache.set( material, info );

	return info;

}

/**
 * Returns `true` if the object should contribute geometry to the voxel volume.
 *
 * @private
 */
function isVoxelizable( object, layers ) {

	return object.isMesh === true && object.isSkyMesh !== true && object.isVoxelClipmapHelper !== true && object.isBatchedMesh !== true &&
		layers.test( object.layers ) === true && object.geometry !== undefined;

}

/**
 * Computes the world-space bounding box of all voxelizable meshes.
 *
 * @param {Scene} scene - The scene.
 * @param {Layers} layers - Only objects that pass the layer test are considered.
 * @param {Box3} target - The target box.
 * @return {Box3} The bounding box.
 */
export function computeSceneBounds( scene, layers, target ) {

	target.makeEmpty();

	scene.traverseVisible( ( object ) => {

		if ( isVoxelizable( object, layers ) ) {

			target.expandByObject( object, true );

		}

	} );

	return target;

}

/**
 * Collects the triangles of all meshes in the scene as flat, world-space records suitable
 * for GPU voxelization. Per-triangle albedo and emissive colors are resolved on the CPU
 * (material color multiplied with a texture lookup at the triangle's centroid). The triangles
 * of closed meshes with opaque, single-sided materials are marked, so their interior can be filled.
 *
 * @param {Scene} scene - The scene.
 * @param {Object} options - Options.
 * @param {Layers} options.layers - Objects must pass this layer test.
 * @param {number} [options.minOpacity=0] - Triangles with lower opacity are skipped.
 * @return {{data: Float32Array, count: number}} The triangle records and triangle count.
 */
export function collectSceneTriangles( scene, options ) {

	const { layers, minOpacity = 0 } = options;

	const materialCache = new Map();
	const imageCache = new Map();
	const buffer = new GrowableFloat32Array( 1024 * TRIANGLE_STRIDE );

	const closedGeometries = new Map();

	function processMesh( mesh, matrixWorld ) {

		const geometry = mesh.geometry;
		const positionAttribute = geometry.getAttribute( 'position' );

		if ( positionAttribute === undefined ) return;

		const index = geometry.index;
		const materials = Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ];
		const vertexCount = index !== null ? index.count : positionAttribute.count;

		let groups = geometry.groups;

		if ( Array.isArray( mesh.material ) === false || groups.length === 0 ) {

			groups = [ { start: 0, count: vertexCount, materialIndex: 0 } ];

		}

		const drawRange = geometry.drawRange;
		const rangeStart = drawRange.start;
		const rangeEnd = Math.min( vertexCount, drawRange.start + drawRange.count );

		// the interior is only filled if the whole closed surface is voxelized

		if ( closedGeometries.has( geometry ) === false ) closedGeometries.set( geometry, isClosed( geometry ) && facesOutwards( geometry ) );

		const solid = closedGeometries.get( geometry ) && hasSolidMaterials( mesh ) && rangeStart === 0 && rangeEnd === vertexCount ? 1 : 0;

		// Preserve outward winding for both the signed interior fill and directional radiance.

		const mirrored = matrixWorld.determinant() < 0;
		const second = mirrored ? 2 : 1;
		const third = mirrored ? 1 : 2;

		for ( const group of groups ) {

			const material = materials[ group.materialIndex ];

			if ( material === undefined || material === null || material.visible === false ) continue;

			const info = getMaterialInfo( material, materialCache, imageCache );

			if ( info.opacity < minOpacity ) continue;

			const uvAttribute = info.map !== null ? geometry.getAttribute( info.map.channel > 0 ? 'uv' + info.map.channel : 'uv' ) : null;
			const emissiveUVAttribute = info.emissiveMap !== null ? geometry.getAttribute( info.emissiveMap.channel > 0 ? 'uv' + info.emissiveMap.channel : 'uv' ) : null;

			const start = Math.max( group.start, rangeStart );
			const end = Math.min( group.start + group.count, rangeEnd );

			for ( let i = start; i + 2 < end; i += 3 ) {

				const ia = index !== null ? index.getX( i ) : i;
				const ib = index !== null ? index.getX( i + second ) : i + second;
				const ic = index !== null ? index.getX( i + third ) : i + third;

				_va.fromBufferAttribute( positionAttribute, ia ).applyMatrix4( matrixWorld );
				_vb.fromBufferAttribute( positionAttribute, ib ).applyMatrix4( matrixWorld );
				_vc.fromBufferAttribute( positionAttribute, ic ).applyMatrix4( matrixWorld );

				// skip degenerate triangles

				_box.makeEmpty().expandByPoint( _va ).expandByPoint( _vb ).expandByPoint( _vc );

				if ( _box.min.distanceToSquared( _box.max ) < 1e-14 ) continue;

				// resolve colors

				let alpha = info.opacity;

				if ( info.color !== null ) _albedo.copy( info.color ); else _albedo.setRGB( 1, 1, 1 );

				if ( uvAttribute !== undefined && uvAttribute !== null ) {

					_uva.fromBufferAttribute( uvAttribute, ia );
					_uvb.fromBufferAttribute( uvAttribute, ib );
					_uvc.fromBufferAttribute( uvAttribute, ic );
					_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

					alpha *= sampleTexture( info.map, info.mapSampler, _uva, _color );
					_albedo.multiply( _color );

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

				buffer.ensure( TRIANGLE_STRIDE );
				buffer.push4( _va.x, _va.y, _va.z, 0 );
				buffer.push4( _vb.x, _vb.y, _vb.z, 0 );
				buffer.push4( _vc.x, _vc.y, _vc.z, 0 );
				buffer.push4( _albedo.r, _albedo.g, _albedo.b, info.side );
				buffer.push4( _emissive.r, _emissive.g, _emissive.b, solid );

			}

		}

	}

	scene.traverseVisible( ( object ) => {

		if ( isVoxelizable( object, layers ) === false ) return;

		if ( object.isInstancedMesh === true ) {

			for ( let i = 0; i < object.count; i ++ ) {

				object.getMatrixAt( i, _matrix );
				_matrix.premultiply( object.matrixWorld );
				processMesh( object, _matrix );

			}

		} else {

			processMesh( object, object.matrixWorld );

		}

	} );

	const data = buffer.result();

	return { data, count: data.length / TRIANGLE_STRIDE };

}

/**
 * Returns `true` if all materials of the mesh render an opaque, single-sided surface.
 *
 * @private
 */
function hasSolidMaterials( mesh ) {

	const materials = Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ];

	for ( const material of materials ) {

		if ( material.visible === false || material.side !== FrontSide || material.transparent === true || material.alphaTest > 0 ) return false;

	}

	return true;

}

/**
 * Returns `true` if every edge of the geometry is shared by an even number of triangles. Vertices with
 * the same position (e.g. at uv seams) are treated as one vertex.
 *
 * @private
 */
function isClosed( geometry ) {

	const position = geometry.getAttribute( 'position' );

	if ( position === undefined ) return false;

	const index = geometry.index;
	const indices = index !== null ? index.array : null;
	const count = index !== null ? index.count : position.count;

	_box.setFromBufferAttribute( position );

	const min = _box.min;
	const size = _box.getSize( _vb );
	const scaleX = POSITION_QUANTIZATION / Math.max( size.x, 1e-9 );
	const scaleY = POSITION_QUANTIZATION / Math.max( size.y, 1e-9 );
	const scaleZ = POSITION_QUANTIZATION / Math.max( size.z, 1e-9 );

	const vertexMask = MathUtils.ceilPowerOfTwo( Math.max( position.count, 1 ) * 2 ) - 1;
	const vertexKeys = new Int32Array( ( vertexMask + 1 ) * 3 );
	const vertexSlots = new Int32Array( vertexMask + 1 ).fill( - 1 );
	const vertexIds = new Int32Array( position.count );
	let vertexCount = 0;

	for ( let i = 0; i < position.count; i ++ ) {

		const x = Math.round( ( position.getX( i ) - min.x ) * scaleX );
		const y = Math.round( ( position.getY( i ) - min.y ) * scaleY );
		const z = Math.round( ( position.getZ( i ) - min.z ) * scaleZ );

		let slot = ( Math.imul( x, 73856093 ) ^ Math.imul( y, 19349663 ) ^ Math.imul( z, 83492791 ) ) & vertexMask;

		while ( vertexSlots[ slot ] !== - 1 && ( vertexKeys[ slot * 3 ] !== x || vertexKeys[ slot * 3 + 1 ] !== y || vertexKeys[ slot * 3 + 2 ] !== z ) ) slot = ( slot + 1 ) & vertexMask;

		if ( vertexSlots[ slot ] === - 1 ) {

			vertexSlots[ slot ] = vertexCount ++;
			vertexKeys[ slot * 3 ] = x;
			vertexKeys[ slot * 3 + 1 ] = y;
			vertexKeys[ slot * 3 + 2 ] = z;

		}

		vertexIds[ i ] = vertexSlots[ slot ];

	}

	const edgeMask = MathUtils.ceilPowerOfTwo( Math.max( count, 1 ) * 2 ) - 1;
	const edgeKeys = new Int32Array( ( edgeMask + 1 ) * 2 ).fill( - 1 );
	const edgeParity = new Uint8Array( edgeMask + 1 );
	let openEdges = 0;

	const toggleEdge = ( a, b ) => {

		if ( a > b ) {

			const t = a; a = b; b = t;

		}

		let slot = ( Math.imul( a, 73856093 ) ^ Math.imul( b, 19349663 ) ) & edgeMask;

		while ( edgeKeys[ slot * 2 ] !== - 1 && ( edgeKeys[ slot * 2 ] !== a || edgeKeys[ slot * 2 + 1 ] !== b ) ) slot = ( slot + 1 ) & edgeMask;

		edgeKeys[ slot * 2 ] = a;
		edgeKeys[ slot * 2 + 1 ] = b;
		edgeParity[ slot ] ^= 1;
		openEdges += edgeParity[ slot ] === 1 ? 1 : - 1;

	};

	for ( let i = 0; i + 2 < count; i += 3 ) {

		const a = vertexIds[ indices !== null ? indices[ i ] : i ];
		const b = vertexIds[ indices !== null ? indices[ i + 1 ] : i + 1 ];
		const c = vertexIds[ indices !== null ? indices[ i + 2 ] : i + 2 ];

		if ( a === b || b === c || c === a ) continue;

		toggleEdge( a, b );
		toggleEdge( b, c );
		toggleEdge( c, a );

	}

	return openEdges === 0;

}

/**
 * Returns `true` if the triangles of the given closed geometry face outwards (positive signed volume).
 *
 * @private
 */
function facesOutwards( geometry ) {

	const position = geometry.getAttribute( 'position' );
	const index = geometry.index;
	const indices = index !== null ? index.array : null;
	const count = index !== null ? index.count : position.count;

	_box.min.fromBufferAttribute( position, 0 );

	let volume = 0;

	for ( let i = 0; i + 2 < count; i += 3 ) {

		_va.fromBufferAttribute( position, indices !== null ? indices[ i ] : i ).sub( _box.min );
		_vb.fromBufferAttribute( position, indices !== null ? indices[ i + 1 ] : i + 1 ).sub( _box.min );
		_vc.fromBufferAttribute( position, indices !== null ? indices[ i + 2 ] : i + 2 ).sub( _box.min );

		volume += _va.dot( _vb.cross( _vc ) );

	}

	return volume > 0;

}
