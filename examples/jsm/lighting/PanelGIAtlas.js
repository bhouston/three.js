import { Box3, BufferAttribute, BufferGeometry, Color, Frustum, Matrix3, Matrix4, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector2, Vector3 } from 'three';

export const ATLAS = 1024, TEXEL = 0.2;
export const INTERVAL = 4, SURFACE_STRIDE = 4;

const uvNames = [ 'uv', 'uv1', 'uv2', 'uv3' ];
const attributeVersion = ( attribute ) => attribute?.isInterleavedBufferAttribute ? attribute.data.version : attribute?.version;

function captureTexture( texture ) {

	if ( ! texture ) return null;

	return {
		texture, image: texture.image, version: texture.version, sourceVersion: texture.source.version,
		flipY: texture.flipY, channel: texture.channel, colorSpace: texture.colorSpace, mapping: texture.mapping, wrapS: texture.wrapS, wrapT: texture.wrapT,
		auto: texture.matrixAutoUpdate, matrix: texture.matrix.clone(), offset: texture.offset.clone(),
		repeat: texture.repeat.clone(), center: texture.center.clone(), rotation: texture.rotation
	};

}

function textureChanged( texture, previous ) {

	if ( ! texture ) return previous !== null;
	if ( previous === null ) return true;

	return previous.texture !== texture || previous.image !== texture.image ||
		previous.version !== texture.version || previous.sourceVersion !== texture.source.version ||
		previous.flipY !== texture.flipY || previous.channel !== texture.channel || previous.colorSpace !== texture.colorSpace || previous.mapping !== texture.mapping ||
		previous.wrapS !== texture.wrapS || previous.wrapT !== texture.wrapT ||
		previous.auto !== texture.matrixAutoUpdate ||
		( texture.matrixAutoUpdate ?
			! previous.offset.equals( texture.offset ) || ! previous.repeat.equals( texture.repeat ) ||
			! previous.center.equals( texture.center ) || previous.rotation !== texture.rotation :
			! previous.matrix.equals( texture.matrix ) );

}

function captureMaterial( material ) {

	return {
		material,
		color: material?.color?.clone(), emissive: material?.emissive?.clone(), intensity: material?.emissiveIntensity,
		map: captureTexture( material?.map ), emissiveMap: captureTexture( material?.emissiveMap ),
		visible: material?.visible
	};

}

function sameColor( a, b ) {

	return a === b || ( a !== undefined && b !== undefined && a.equals( b ) );

}

function materialChanged( current, previous ) {

	return previous.material !== current ||
		! sameColor( previous.color, current?.color ) || ! sameColor( previous.emissive, current?.emissive ) ||
		previous.intensity !== current?.emissiveIntensity ||
		textureChanged( current?.map, previous.map ) || textureChanged( current?.emissiveMap, previous.emissiveMap ) ||
		previous.visible !== current?.visible;

}

function uvChanged( geometry, previous ) {

	for ( let i = 0; i < uvNames.length; i ++ ) {

		const attribute = geometry.getAttribute( uvNames[ i ] );
		if ( attribute !== previous[ i ].attribute || attributeVersion( attribute ) !== previous[ i ].version ) return true;

	}

	return false;

}

export function needsCapture( mesh, previous ) {

	const geometry = mesh.geometry;
	const position = geometry.getAttribute( 'position' ), normal = geometry.getAttribute( 'normal' );
	const index = geometry.getIndex();

	return previous === undefined || previous.geometry !== geometry || previous.material !== mesh.material ||
		previous.drawStart !== geometry.drawRange.start || previous.drawCount !== geometry.drawRange.count ||
		( Array.isArray( mesh.material ) ? (
			previous.materials.length !== mesh.material.length || mesh.material.some( ( material, i ) => materialChanged( material, previous.materials[ i ] ) ) ||
			previous.groups.length !== geometry.groups.length || geometry.groups.some( ( group, i ) => {

				const old = previous.groups[ i ];
				return group.start !== old.start || group.count !== old.count || group.materialIndex !== old.materialIndex;

			} )
		) : materialChanged( mesh.material, previous.materials[ 0 ] ) ) ||
		! previous.matrix.equals( mesh.matrixWorld ) ||
		previous.instanceCount !== mesh.count ||
		previous.instanceMatrix !== mesh.instanceMatrix || previous.instanceVersion !== attributeVersion( mesh.instanceMatrix ) ||
		previous.position !== position || previous.positionVersion !== attributeVersion( position ) ||
		previous.normal !== normal || previous.normalVersion !== attributeVersion( normal ) ||
		uvChanged( geometry, previous.uvs ) ||
		previous.index !== index || previous.indexVersion !== attributeVersion( index );

}

// Places the panels and captures the surface into their texels: the scene as world space triangles
// with the place of each vertex in the atlas, and per texel the position, the normal and the albedo.
// Split connected surfaces where their projections would compete for the same atlas texels.

export function createPanels( root, capturedMeshes, texelSize = TEXEL ) {

	const samplers = new Map();
	const albedo = new Color(), emission = new Color();

	// The atlas samples small CPU copies of the base color and emissive maps.

	const size = 32;
	const coordinate = new Vector2();

	const sampleMap = ( map ) => {

		const image = map?.image;

		if ( ! image || map.isCompressedTexture ) return null;

		let width, height, data;

		if ( map.isDataTexture ) {

			if ( map.format !== RGBAFormat || map.type !== UnsignedByteType || ! image.data ) return null;

			( { width, height, data } = image );

		} else {

			const context = new OffscreenCanvas( size, size ).getContext( '2d' );
			context.drawImage( image, 0, 0, size, size );
			data = context.getImageData( 0, 0, size, size ).data;
			width = height = size;

		}

		if ( map.matrixAutoUpdate ) map.updateMatrix();

		return ( u, v, color ) => {

			coordinate.set( u, v );
			map.transformUv( coordinate );

			// transformUv leaves exact endpoints unchanged. Repeat samples the first texel at U or V = 1.
			if ( map.wrapS === RepeatWrapping && coordinate.x === 1 ) coordinate.x = 0;
			if ( map.wrapT === RepeatWrapping && coordinate.y === ( map.flipY ? 0 : 1 ) ) coordinate.y = map.flipY ? 1 : 0;

			const x = Math.min( width - 1, Math.floor( coordinate.x * width ) );
			const y = Math.min( height - 1, Math.floor( coordinate.y * height ) );
			const texel = ( y * width + x ) * 4;
			return color.setRGB( data[ texel ] / 255, data[ texel + 1 ] / 255, data[ texel + 2 ] / 255, map.colorSpace );

		};

	};

	const samplerOf = ( material ) => {

		if ( samplers.has( material ) ) return samplers.get( material );

		const baseMap = sampleMap( material.map );
		const emissiveMap = sampleMap( material.emissiveMap );

		const sampler = ( u, v, emissiveU, emissiveV ) => {

			if ( baseMap !== null ) baseMap( u, v, albedo ).multiply( material.color );
			else albedo.copy( material.color );

			emission.setRGB( 0, 0, 0 );

			if ( material.emissive !== undefined ) {

				if ( emissiveMap !== null ) emissiveMap( emissiveU, emissiveV, emission ).multiply( material.emissive );
				else emission.copy( material.emissive );

				emission.multiplyScalar( material.emissiveIntensity );

			}

		};

		samplers.set( material, sampler );

		return sampler;

	};

	// the triangles in world space

	const meshes = [];

	let count = 0;

	const nextMeshes = new Map();
	root.traverseVisible( ( mesh ) => {

		if ( ! mesh.isMesh ) return;

		const geometry = mesh.geometry;
		const position = geometry.getAttribute( 'position' ), normal = geometry.getAttribute( 'normal' );
		const index = geometry.getIndex();
		const changed = needsCapture( mesh, capturedMeshes.get( mesh ) );
		const arrayMaterial = Array.isArray( mesh.material );
		nextMeshes.set( mesh, {
			geometry, material: mesh.material, matrix: mesh.matrixWorld.clone(),
			materials: arrayMaterial ? Array.from( mesh.material, captureMaterial ) : [ captureMaterial( mesh.material ) ],
			groups: arrayMaterial ? geometry.groups.map( group => ( { ...group } ) ) : [],
			drawStart: geometry.drawRange.start, drawCount: geometry.drawRange.count,
			instanceCount: mesh.count, instanceMatrix: mesh.instanceMatrix, instanceVersion: attributeVersion( mesh.instanceMatrix ),
			position, positionVersion: attributeVersion( position ), normal, normalVersion: attributeVersion( normal ),
			uvs: uvNames.map( name => {

				const attribute = geometry.getAttribute( name );
				return { attribute, version: attributeVersion( attribute ) };

			} ),
			index, indexVersion: attributeVersion( index )
		} );

		const vertices = index?.count ?? position.count;
		const instanceCount = mesh.isInstancedMesh ? mesh.count : 1;
		const ranges = [];
		const groups = arrayMaterial ? geometry.groups : [ { start: 0, count: vertices, materialIndex: 0 } ];

		for ( const group of groups ) {

			const material = arrayMaterial ? mesh.material[ group.materialIndex ] : mesh.material;
			if ( ! material?.visible ) continue;

			const start = Math.max( group.start, geometry.drawRange.start );
			const length = Math.min( vertices, group.start + group.count, geometry.drawRange.start + geometry.drawRange.count ) - start;
			const end = start + Math.floor( length / 3 ) * 3;

			if ( end <= start ) continue;

			const baseUV = material.map ? geometry.getAttribute( uvNames[ material.map.channel ] ) : undefined;
			const emissiveUV = material.emissiveMap ? geometry.getAttribute( uvNames[ material.emissiveMap.channel ] ) : undefined;
			ranges.push( { start, end, sampler: samplerOf( material ), baseUV, emissiveUV } );
			count += ( end - start ) * instanceCount;

		}

		meshes.push( { mesh, ranges, changed, instanceCount, position, normal, index } );

	} );

	const positions = new Float32Array( count * 3 ), normals = new Float32Array( count * 3 ), uvs = new Float32Array( count * 4 );
	const atlas = new Float32Array( count * 3 ).fill( - 1 ), materials = [];
	const triangleKeys = [], changedTriangles = new Uint8Array( count / 3 );
	const vertex = new Vector3(), normalMatrix = new Matrix3(), worldMatrix = new Matrix4();

	let offset = 0;

	for ( const { mesh, ranges, changed, instanceCount, position, normal, index } of meshes ) {

		for ( let instance = 0; instance < instanceCount; instance ++ ) {

			if ( mesh.isInstancedMesh ) {

				mesh.getMatrixAt( instance, worldMatrix );
				worldMatrix.premultiply( mesh.matrixWorld );

			} else {

				worldMatrix.copy( mesh.matrixWorld );

			}

			normalMatrix.getNormalMatrix( worldMatrix );

			for ( const { start, end, sampler, baseUV, emissiveUV } of ranges ) {

				for ( let i = start; i < end; i += 3 ) {

					changedTriangles[ materials.length ] = changed;
					triangleKeys.push( `${ mesh.id }:${ instance }:${ i }` );
					materials.push( sampler );

					for ( let j = i; j < i + 3; j ++, offset ++ ) {

						const v = index !== null ? index.getX( j ) : j;

						vertex.fromBufferAttribute( position, v ).applyMatrix4( worldMatrix ).toArray( positions, offset * 3 );
						vertex.fromBufferAttribute( normal, v ).applyMatrix3( normalMatrix ).normalize().toArray( normals, offset * 3 );

						if ( baseUV !== undefined ) {

							uvs[ offset * 4 ] = baseUV.getX( v );
							uvs[ offset * 4 + 1 ] = baseUV.getY( v );

						}

						if ( emissiveUV !== undefined ) {

							uvs[ offset * 4 + 2 ] = emissiveUV.getX( v );
							uvs[ offset * 4 + 3 ] = emissiveUV.getY( v );

						}

					}

				}

			}

		}

	}

	// Panels: a triangle faces the axis direction its normal is closest to, and the triangles that are
	// joined by corners and face the same direction make a panel

	const a = new Vector3(), b = new Vector3(), c = new Vector3();
	const facing = new Int8Array( count / 3 ).fill( - 1 ), parent = new Int32Array( count / 3 ).map( ( value, i ) => i );
	const corners = new Map();

	const find = ( i ) => {

		while ( parent[ i ] !== i ) i = parent[ i ] = parent[ parent[ i ] ];

		return i;

	};

	for ( let t = 0; t < count / 3; t ++ ) {

		a.fromArray( positions, t * 9 );
		b.fromArray( positions, t * 9 + 3 );
		c.fromArray( positions, t * 9 + 6 );

		const normal = b.clone().sub( a ).cross( c.clone().sub( a ) );

		if ( normal.lengthSq() === 0 ) continue;

		const axis = Math.abs( normal.x ) > Math.abs( normal.y ) ? ( Math.abs( normal.x ) > Math.abs( normal.z ) ? 0 : 2 ) : ( Math.abs( normal.y ) > Math.abs( normal.z ) ? 1 : 2 );

		facing[ t ] = axis * 2 + ( normal.getComponent( axis ) > 0 ? 1 : 0 );

		for ( const point of [ a, b, c ] ) {

			const key = `${ facing[ t ] },${ Math.round( point.x * 1000 ) },${ Math.round( point.y * 1000 ) },${ Math.round( point.z * 1000 ) }`;

			if ( corners.has( key ) ) parent[ find( t ) ] = find( corners.get( key ) ); else corners.set( key, t );

		}

	}

	const components = new Map(), panelOf = new Int32Array( count / 3 ).fill( - 1 );

	for ( let t = 0; t < count / 3; t ++ ) {

		if ( facing[ t ] === - 1 ) continue;

		const key = find( t );

		if ( ! components.has( key ) ) components.set( key, [] );

		components.get( key ).push( t );

	}

	// Two projected triangles can share an edge. They can share a chart if an edge separates their interiors.

	const separates = ( t, other, u, v, winding ) => {

		for ( let k = 0; k < 3; k ++ ) {

			const i = t * 9 + k * 3, j = t * 9 + ( ( k + 1 ) % 3 ) * 3;
			const x = positions[ i + u ], y = positions[ i + v ];
			const dx = positions[ j + u ] - x, dy = positions[ j + v ] - y;

			let inside = false;

			for ( let l = 0; l < 3; l ++ ) {

				const offset = other * 9 + l * 3;
				const side = dx * ( positions[ offset + v ] - y ) - dy * ( positions[ offset + u ] - x );

				if ( side * winding > 0 ) {

					inside = true;
					break;

				}

			}

			if ( ! inside ) return true;

		}

		return false;

	};

	const list = [];
	const binSize = texelSize * 4;

	for ( const triangles of components.values() ) {

		const direction = facing[ triangles[ 0 ] ], axis = direction >> 1, u = ( axis + 1 ) % 3, v = ( axis + 2 ) % 3;
		const winding = direction % 2 === 1 ? 1 : - 1;
		const charts = [], bins = new Map(), visited = new Set(), blocked = new Set();

		for ( const t of triangles ) {

			const i = t * 9;
			const minU = Math.min( positions[ i + u ], positions[ i + 3 + u ], positions[ i + 6 + u ] );
			const maxU = Math.max( positions[ i + u ], positions[ i + 3 + u ], positions[ i + 6 + u ] );
			const minV = Math.min( positions[ i + v ], positions[ i + 3 + v ], positions[ i + 6 + v ] );
			const maxV = Math.max( positions[ i + v ], positions[ i + 3 + v ], positions[ i + 6 + v ] );

			visited.clear();
			blocked.clear();

			for ( let y = Math.floor( minV / binSize ); y <= Math.floor( maxV / binSize ); y ++ ) {

				for ( let x = Math.floor( minU / binSize ); x <= Math.floor( maxU / binSize ); x ++ ) {

					const key = `${ x },${ y }`;

					if ( ! bins.has( key ) ) bins.set( key, [] );

					const candidates = bins.get( key );

					for ( const other of candidates ) {

						const chart = panelOf[ other ];
						if ( blocked.has( chart ) || visited.has( other ) ) continue;

						visited.add( other );

						if ( ! separates( t, other, u, v, winding ) && ! separates( other, t, u, v, winding ) ) blocked.add( chart );

					}

					candidates.push( t );

				}

			}

			let panel = charts.find( ( chart ) => ! blocked.has( chart.id ) );

			if ( panel === undefined ) {

				panel = { id: list.length, facing: direction, u, v, minU, minV, maxU, maxV, x: 0, y: 0, width: 0, height: 0, members: [], dirty: false };
				list.push( panel );
				charts.push( panel );

			}

			panel.minU = Math.min( panel.minU, minU );
			panel.maxU = Math.max( panel.maxU, maxU );
			panel.minV = Math.min( panel.minV, minV );
			panel.maxV = Math.max( panel.maxV, maxV );
			panelOf[ t ] = panel.id;
			panel.members.push( triangleKeys[ t ] );
			panel.dirty ||= changedTriangles[ t ] !== 0;

		}

	}

	// Atlas: the panels on shelves, the tallest first, with an empty texel between them

	for ( const panel of list ) {

		const span = panel.maxU - panel.minU;
		panel.texelSize = Math.max( texelSize, span / ( ATLAS - 1 ) );
		panel.width = Math.min( ATLAS, Math.ceil( span / panel.texelSize ) + 1 );
		panel.height = Math.ceil( ( panel.maxV - panel.minV ) / panel.texelSize ) + 1;

	}

	let x = 0, y = 0, shelf = 0;

	for ( const panel of [ ...list ].sort( ( a, b ) => b.height - a.height ) ) {

		if ( x + panel.width > ATLAS ) {

			x = 0;
			y += shelf + 1;
			shelf = 0;

		}

		panel.x = x;
		panel.y = y;

		x += panel.width + 1;
		shelf = Math.max( shelf, panel.height );

	}

	const height = y + shelf;

	// the place of the vertices in the atlas, with the center of a texel at its half, and their panel

	for ( let i = 0; i < count; i ++ ) {

		const panel = list[ panelOf[ Math.floor( i / 3 ) ] ];

		if ( panel === undefined ) continue;

		atlas[ i * 3 ] = panel.x + ( positions[ i * 3 + panel.u ] - panel.minU ) / panel.texelSize + 0.5;
		atlas[ i * 3 + 1 ] = panel.y + ( positions[ i * 3 + panel.v ] - panel.minV ) / panel.texelSize + 0.5;
		atlas[ i * 3 + 2 ] = panel.id;

	}

	// Capture: the triangles are rasterized into the atlas. A texel that a triangle only touches takes the
	// closest point of it, so the texels along the borders of a panel are filled as well

	const texelCount = ATLAS * height;
	// Pack the uploaded schedule behind the surface properties to stay within the
	// eight compute storage bindings already used by the integrator.
	const scheduleSize = Math.ceil( Math.ceil( texelCount / INTERVAL ) / 4 ) * 4;
	const texels = new Float32Array( texelCount * SURFACE_STRIDE * 4 + scheduleSize ), edgeDistance = new Float32Array( texelCount ).fill( Infinity );
	const weights = [ 0, 0, 0 ];

	let used = 0;

	for ( let t = 0; t < count / 3; t ++ ) {

		const panel = list[ panelOf[ t ] ];

		if ( panel === undefined ) continue;

		const i = t * 3;
		const ax = atlas[ i * 3 ], ay = atlas[ i * 3 + 1 ], bx = atlas[ i * 3 + 3 ], by = atlas[ i * 3 + 4 ], cx = atlas[ i * 3 + 6 ], cy = atlas[ i * 3 + 7 ];
		const area = ( bx - ax ) * ( cy - ay ) - ( by - ay ) * ( cx - ax );

		if ( area === 0 ) continue;

		const x = [ ax, bx, cx ], y = [ ay, by, cy ];
		const dx = [ bx - ax, cx - bx, ax - cx ], dy = [ by - ay, cy - by, ay - cy ];
		const inverseLengthSquared = dx.map( ( edge, k ) => 1 / ( edge * edge + dy[ k ] * dy[ k ] ) );

		const x0 = Math.max( Math.floor( Math.min( ax, bx, cx ) - 1 ), panel.x ), x1 = Math.min( Math.floor( Math.max( ax, bx, cx ) + 1 ), panel.x + panel.width - 1 );
		const y0 = Math.max( Math.floor( Math.min( ay, by, cy ) - 1 ), panel.y ), y1 = Math.min( Math.floor( Math.max( ay, by, cy ) + 1 ), panel.y + panel.height - 1 );

		for ( let py = y0; py <= y1; py ++ ) {

			for ( let px = x0; px <= x1; px ++ ) {

				const qx = px + 0.5, qy = py + 0.5;

				weights[ 1 ] = ( ( qx - ax ) * ( cy - ay ) - ( qy - ay ) * ( cx - ax ) ) / area;
				weights[ 2 ] = ( ( bx - ax ) * ( qy - ay ) - ( by - ay ) * ( qx - ax ) ) / area;
				weights[ 0 ] = 1 - weights[ 1 ] - weights[ 2 ];

				const covered = weights[ 0 ] >= 0 && weights[ 1 ] >= 0 && weights[ 2 ] >= 0;
				const texel = py * ATLAS + px, surfaceOffset = texel * SURFACE_STRIDE * 4;

				let distance = 0;

				if ( covered === false ) {

					if ( edgeDistance[ texel ] === 0 ) continue;

					// For a point outside the triangle, the nearest point lies on one of its edges.
					let bestDistance = Infinity, bestEdge = 0, bestT = 0, border = Infinity;

					for ( let k = 0; k < 3; k ++ ) {

						const qdx = qx - x[ k ], qdy = qy - y[ k ];
						const t = Math.min( 1, Math.max( 0, ( qdx * dx[ k ] + qdy * dy[ k ] ) * inverseLengthSquared[ k ] ) );
						const ex = qdx - t * dx[ k ], ey = qdy - t * dy[ k ];
						const distance = ex * ex + ey * ey;

						if ( distance < bestDistance ) {

							bestDistance = distance;
							bestEdge = k;
							bestT = t;
							border = Math.max( Math.abs( ex ), Math.abs( ey ) );

						}

					}

					distance = Math.fround( bestDistance );
					if ( border > 1 || distance >= edgeDistance[ texel ] ) continue;

					weights.fill( 0 );
					weights[ bestEdge ] = 1 - bestT;
					weights[ ( bestEdge + 1 ) % 3 ] = bestT;

				}

				if ( texels[ surfaceOffset + 3 ] === 0 ) used ++;

				edgeDistance[ texel ] = distance;

				let u = 0, v = 0, emissiveU = 0, emissiveV = 0;

				a.set( 0, 0, 0 );
				b.set( 0, 0, 0 );

				for ( let k = 0; k < 3; k ++ ) {

					a.addScaledVector( vertex.fromArray( positions, ( i + k ) * 3 ), weights[ k ] );
					b.addScaledVector( vertex.fromArray( normals, ( i + k ) * 3 ), weights[ k ] );
					const uvIndex = ( i + k ) * 4;
					u += uvs[ uvIndex ] * weights[ k ];
					v += uvs[ uvIndex + 1 ] * weights[ k ];
					emissiveU += uvs[ uvIndex + 2 ] * weights[ k ];
					emissiveV += uvs[ uvIndex + 3 ] * weights[ k ];

				}

				materials[ t ]( u, v, emissiveU, emissiveV );

				a.toArray( texels, surfaceOffset );
				b.normalize().toArray( texels, surfaceOffset + 4 );

				// the bounces converge with an albedo below one

				texels[ surfaceOffset + 3 ] = 1;
				texels[ surfaceOffset + 8 ] = Math.min( albedo.r, 0.9 );
				texels[ surfaceOffset + 9 ] = Math.min( albedo.g, 0.9 );
				texels[ surfaceOffset + 10 ] = Math.min( albedo.b, 0.9 );
				emission.toArray( texels, surfaceOffset + 12 );

			}

		}

	}

	const occupied = new Uint32Array( used );
	const charts = new Map();
	let cursor = 0;

	for ( const panel of list ) {

		const { x, y, width, height, dirty } = panel;
		const bounds = new Box3();
		const start = cursor;

		for ( let row = y; row < y + height; row ++ ) {

			for ( let column = x; column < x + width; column ++ ) {

				const id = row * ATLAS + column;
				const offset = id * SURFACE_STRIDE * 4;

				if ( texels[ offset + 3 ] === 0 ) continue;

				occupied[ cursor ++ ] = id;
				bounds.expandByPoint( vertex.fromArray( texels, offset ) );

			}

		}

		if ( cursor === start ) continue;

		const key = panel.members.join( ',' );
		const indices = occupied.subarray( start, cursor );
		charts.set( key, { id: panel.id, facing: panel.facing, x, y, width, height, bounds, dirty, indices } );

	}

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new BufferAttribute( positions, 3 ) );
	geometry.setAttribute( 'atlas', new BufferAttribute( atlas, 3 ) );
	geometry.setIndex( new BufferAttribute( new Uint32Array( count ).map( ( value, i ) => i ), 1 ) );

	return { geometry, texels, height, occupied, charts, count: list.length, capturedMeshes: nextMeshes };

}


export function collectPanelHistory( occupied, charts, previous ) {

	const dirty = new Uint32Array( occupied.length );
	let dirtyCount = 0;

	for ( const [ key, chart ] of charts ) {

		const old = previous?.charts.get( key );

		if ( chart.dirty || old === undefined || chart.width !== old.width || chart.height !== old.height ) {

			dirty.set( chart.indices, dirtyCount );
			dirtyCount += chart.indices.length;

		}

	}

	const pairs = new Uint32Array( ( occupied.length - dirtyCount ) * 2 );
	let count = 0;

	if ( pairs.length > 0 ) {

		for ( const [ key, chart ] of charts ) {

			const old = previous.charts.get( key );

			if ( chart.dirty || old === undefined || chart.width !== old.width || chart.height !== old.height ) continue;

			const offset = ( old.y - chart.y ) * ATLAS + old.x - chart.x;

			for ( const next of chart.indices ) {

				const source = next + offset;

				if ( previous.texels[ source * SURFACE_STRIDE * 4 + 3 ] === 0 ) {

					dirty[ dirtyCount ++ ] = next;
					continue;

				}

				pairs[ count * 2 ] = source;
				pairs[ count * 2 + 1 ] = next;
				count ++;

			}

		}

	}

	return { dirty: dirty.subarray( 0, dirtyCount ), pairs: pairs.subarray( 0, count * 2 ) };

}

export function createPanelAtlasScheduler( height, occupied, charts, dirty, schedule, stats ) {

	const texelCount = ATLAS * height;
	const inFrustum = new Uint32Array( occupied.length ), scheduled = new Uint32Array( texelCount );
	const viewProjection = new Matrix4(), previousViewProjection = new Matrix4();
	const frustum = new Frustum();
	const legacyCounts = new Uint32Array( INTERVAL );
	let epoch = 0, cursor = 0, visibleCursor = 0, visibleCount = 0, dirtyCursor = 0;
	let scheduledCount = 0;

	for ( const index of occupied ) legacyCounts[ index % INTERVAL ] ++;

	function enqueue( texel ) {

		if ( scheduled[ texel ] === epoch ) return;

		scheduled[ texel ] = epoch;
		schedule[ scheduledCount ++ ] = texel;

	}

	return function scheduleUpdates( camera, budget, frame ) {

		stats.dirty = 0;
		stats.visible = 0;

		if ( budget === 0 ) {

			stats.updated = legacyCounts[ frame % INTERVAL ];
			return Math.ceil( texelCount / INTERVAL );

		}

		const cap = Math.min( Math.ceil( occupied.length / INTERVAL ), budget );
		camera.updateMatrixWorld();
		viewProjection.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );

		if ( ! previousViewProjection.equals( viewProjection ) ) {

			previousViewProjection.copy( viewProjection );
			frustum.setFromProjectionMatrix( viewProjection, camera.coordinateSystem, camera.reversedDepth );
			visibleCount = 0;

			for ( const chart of charts.values() ) {

				if ( ! frustum.intersectsBox( chart.bounds ) ) continue;

				inFrustum.set( chart.indices, visibleCount );
				visibleCount += chart.indices.length;

			}

			visibleCursor = visibleCount > 0 ? visibleCursor % visibleCount : 0;

		}

		epoch ++;
		scheduledCount = 0;
		// Round-robin slots guarantee that off-screen surfaces keep receiving bounces.
		const fair = Math.ceil( cap / 2 );

		while ( scheduledCount < fair ) {

			enqueue( occupied[ cursor ] );
			cursor = ( cursor + 1 ) % occupied.length;

		}

		// Give newly captured texels their first update promptly. Both priority lists
		// share the remaining slots and skip anything selected by the fair pass.
		const dirtyLimit = fair + Math.ceil( ( cap - fair ) / 2 );

		while ( dirtyCursor < dirty.length && scheduledCount < dirtyLimit ) {

			enqueue( dirty[ dirtyCursor ++ ] );

		}

		stats.dirty = scheduledCount - fair;
		const beforeVisible = scheduledCount;

		for ( let i = 0; i < visibleCount && scheduledCount < cap; i ++ ) {

			enqueue( inFrustum[ visibleCursor ] );
			visibleCursor = ( visibleCursor + 1 ) % visibleCount;

		}

		stats.visible = scheduledCount - beforeVisible;

		while ( scheduledCount < cap ) {

			enqueue( occupied[ cursor ] );
			cursor = ( cursor + 1 ) % occupied.length;

		}

		stats.updated = scheduledCount;
		return scheduledCount;

	};

}

export function getPanelProbeTile( width, height, minimum, limit ) {

	let tile = Math.max( 1, minimum, Math.ceil( Math.sqrt( width * height / limit ) ) );

	while ( Math.ceil( width / tile ) * Math.ceil( height / tile ) > limit ) tile ++;

	return tile;

}
