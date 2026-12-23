import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';

import { MeshPhysicalMaterial } from '../../../../src/materials/MeshPhysicalMaterial.js';
import { dynamicMaps, dynamicSlotCount, getDynamicSlots } from '../../../../src/nodes/accessors/DynamicMaterial.js';
import { Texture } from '../../../../src/textures/Texture.js';
import { Material } from '../../../../src/materials/Material.js';

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'MeshStandardMaterial', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.strictEqual(
				object instanceof Material, true,
				'MeshStandardMaterial extends from Material'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok( object, 'Can instantiate a MeshStandardMaterial.' );

		} );

		// PROPERTIES

		QUnit.test( 'type', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok(
				object.type === 'MeshStandardMaterial',
				'MeshStandardMaterial.type should be MeshStandardMaterial'
			);

		} );

		QUnit.test( 'dynamic', ( assert ) => {

			const material = new MeshStandardMaterial();

			assert.strictEqual( material.dynamic, false );
			assert.strictEqual( material.toJSON().dynamic, undefined );

			material.dynamic = true;

			assert.strictEqual( material.clone().dynamic, true );

			const copy = new MeshStandardMaterial();
			copy.fromJSON( material.toJSON() );
			assert.strictEqual( copy.dynamic, true );

		} );

		QUnit.test( 'dynamic texture slots', ( assert ) => {

			const material = new MeshPhysicalMaterial( { dynamic: true } );
			const slotOf = ( name ) => getDynamicSlots( material ).indices[ dynamicMaps.indexOf( name ) ];

			assert.strictEqual( slotOf( 'map' ), dynamicSlotCount, 'Missing map' );
			assert.ok( getDynamicSlots( material ).textures.every( texture => texture.isTexture ), 'Empty slots are filled' );

			const orm = new Texture();
			material.aoMap = material.roughnessMap = material.metalnessMap = material.clearcoatMap = orm;
			material.map = new Texture();

			assert.deepEqual( [ 'map', 'roughnessMap', 'metalnessMap', 'aoMap', 'clearcoatMap' ].map( slotOf ), [ 0, 1, 1, 1, 1 ], 'Shared textures use one slot' );
			assert.strictEqual( getDynamicSlots( material ).textures[ 1 ], orm );

			for ( const name of dynamicMaps ) material[ name ] = new Texture();

			assert.strictEqual( slotOf( dynamicMaps[ dynamicSlotCount - 1 ] ), dynamicSlotCount - 1 );
			assert.strictEqual( slotOf( dynamicMaps[ dynamicSlotCount ] ), - 1, 'All slots are taken' );

		} );

		// PUBLIC
		QUnit.test( 'isMeshStandardMaterial', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok(
				object.isMeshStandardMaterial,
				'MeshStandardMaterial.isMeshStandardMaterial should be true'
			);

		} );

	} );

} );
