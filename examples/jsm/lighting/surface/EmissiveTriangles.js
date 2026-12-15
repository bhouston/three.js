import { Matrix4, Vector3 } from 'three';

// Enumerate visible emissive triangles in world space. Rebuild after transforms,
// geometry, visibility, or material changes. Texture evaluation remains the caller's
// responsibility; retaining material and vertex indices allows the caller to do so.
export function collectEmissiveTriangles( root ) {

	const triangles = [];
	const instanceMatrix = new Matrix4(), worldMatrix = new Matrix4();
	const edge1 = new Vector3(), edge2 = new Vector3();

	for ( let parent = root.parent; parent !== null; parent = parent.parent ) {

		if ( ! parent.visible ) return triangles;

	}

	root.updateWorldMatrix( true, true );
	root.traverseVisible( ( object ) => {

		if ( ! object.isMesh ) return;
		const geometry = object.geometry, positions = geometry.getAttribute( 'position' );
		if ( positions === undefined ) return;
		const materials = Array.isArray( object.material ) ? object.material : [ object.material ];
		const emissive = materials.some( material => material && material.visible && material.emissive && material.emissiveIntensity > 0 && Math.max( material.emissive.r, material.emissive.g, material.emissive.b ) > 0 );
		if ( ! emissive ) return;

		// The static positions do not describe these surfaces. Fail closed so a
		// caller can use hit-only sampling instead of silently missing emitters.
		if ( object.isSkinnedMesh || object.isBatchedMesh || object.morphTargetInfluences?.some( value => value !== 0 ) ) {

			throw new Error( 'Emissive triangle collection does not support deformed or batched meshes.' );

		}

		const index = geometry.getIndex();
		const count = index ? index.count : positions.count;
		const drawStart = Math.max( 0, geometry.drawRange.start );
		const drawEnd = Math.min( count, drawStart + geometry.drawRange.count );
		const groups = Array.isArray( object.material ) ? geometry.groups : [ { start: 0, count, materialIndex: 0 } ];
		const instanceCount = object.isInstancedMesh ? object.count : 1;

		for ( let instance = 0; instance < instanceCount; instance ++ ) {

			if ( object.isInstancedMesh ) {

				object.getMatrixAt( instance, instanceMatrix );
				worldMatrix.multiplyMatrices( object.matrixWorld, instanceMatrix );

			} else {

				worldMatrix.copy( object.matrixWorld );

			}

			for ( const group of groups ) {

				const material = materials[ group.materialIndex ];
				if ( ! material || ! material.visible || ! material.emissive || material.emissiveIntensity <= 0 || Math.max( material.emissive.r, material.emissive.g, material.emissive.b ) <= 0 ) continue;
				const start = Math.max( drawStart, group.start );
				const end = Math.min( drawEnd, group.start + group.count );

				for ( let i = start; i + 2 < end; i += 3 ) {

					const indices = index ? [ index.getX( i ), index.getX( i + 1 ), index.getX( i + 2 ) ] : [ i, i + 1, i + 2 ];
					const vertices = indices.map( vertex => new Vector3().fromBufferAttribute( positions, vertex ).applyMatrix4( worldMatrix ) );
					const area = edge1.subVectors( vertices[ 1 ], vertices[ 0 ] ).cross( edge2.subVectors( vertices[ 2 ], vertices[ 0 ] ) ).length() * 0.5;
					if ( area === 0 ) continue;
					triangles.push( { object, instance: object.isInstancedMesh ? instance : null, material, indices, vertices, area, emission: material.emissive.clone().multiplyScalar( material.emissiveIntensity ) } );

				}

			}

		}

	} );
	return triangles;

}
