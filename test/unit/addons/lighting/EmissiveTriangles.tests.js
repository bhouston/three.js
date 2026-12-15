import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { collectEmissiveTriangles } from '../../../../examples/jsm/lighting/surface/EmissiveTriangles.js';

function geometry() {

	const result = new BufferGeometry();
	result.setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 2, 0, 0, 0, 1, 0, 2, 1, 0 ], 3 ) );
	result.setIndex( [ 0, 1, 2, 1, 3, 2 ] );
	return result;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'EmissiveTriangles', () => {

			QUnit.test( 'Indexed groups and draw ranges select emitting faces', assert => {

				const g = geometry();
				g.addGroup( 0, 3, 0 );
				g.addGroup( 3, 3, 1 );
				const dark = new MeshStandardMaterial();
				const light = new MeshStandardMaterial( { emissive: 0xff0000, emissiveIntensity: 2 } );
				const mesh = new Mesh( g, [ dark, light ] );
				let triangles = collectEmissiveTriangles( mesh );
				assert.strictEqual( triangles.length, 1 );
				assert.deepEqual( triangles[ 0 ].indices, [ 1, 3, 2 ] );
				assert.strictEqual( triangles[ 0 ].area, 1 );
				assert.deepEqual( triangles[ 0 ].emission.toArray(), [ 2, 0, 0 ] );
				g.setDrawRange( 0, 3 );
				triangles = collectEmissiveTriangles( mesh );
				assert.strictEqual( triangles.length, 0 );

			} );

			QUnit.test( 'Nonindexed instances use world transforms and preserve material', assert => {

				const g = geometry().toNonIndexed();
				g.setDrawRange( 0, 3 );
				const light = new MeshStandardMaterial( { emissive: 0xffffff } );
				const mesh = new InstancedMesh( g, light, 2 );
				mesh.setMatrixAt( 0, new Matrix4().makeScale( 2, 3, 1 ) );
				mesh.setMatrixAt( 1, new Matrix4().makeTranslation( 4, 0, 0 ) );
				mesh.position.set( 0, 5, 0 );
				const triangles = collectEmissiveTriangles( mesh );
				assert.strictEqual( triangles.length, 2 );
				assert.deepEqual( triangles.map( triangle => triangle.area ), [ 6, 1 ] );
				assert.deepEqual( triangles[ 1 ].vertices[ 0 ].toArray(), [ 4, 5, 0 ] );
				assert.strictEqual( triangles[ 0 ].material, light );
				assert.deepEqual( triangles.map( triangle => triangle.instance ), [ 0, 1 ] );

			} );

			QUnit.test( 'Rebuilding tracks transforms and rejects deformed emitters', assert => {

				const light = new MeshStandardMaterial( { emissive: 0xffffff } );
				const mesh = new Mesh( geometry(), light );
				mesh.position.x = 2;
				assert.strictEqual( collectEmissiveTriangles( mesh )[ 0 ].vertices[ 0 ].x, 2 );
				mesh.position.x = 7;
				assert.strictEqual( collectEmissiveTriangles( mesh )[ 0 ].vertices[ 0 ].x, 7 );
				mesh.morphTargetInfluences = [ 1 ];
				assert.throws( () => collectEmissiveTriangles( mesh ), /deformed or batched/ );

			} );

			QUnit.test( 'Visibility, dark materials, tiny emission, and degeneracy', assert => {

				const root = new Group(), g = geometry();
				const light = new MeshStandardMaterial( { emissive: 0xffffff, emissiveIntensity: 1e-8 } );
				const hidden = new Mesh( g, light );
				hidden.visible = false;
				root.add( hidden, new Mesh( g, light ) );
				assert.strictEqual( collectEmissiveTriangles( root ).length, 2 );
				light.visible = false;
				assert.strictEqual( collectEmissiveTriangles( root ).length, 0 );
				light.visible = true;
				root.children[ 1 ].scale.set( 0, 0, 0 );
				assert.strictEqual( collectEmissiveTriangles( root ).length, 0 );

			} );

		} );

	} );

} );
