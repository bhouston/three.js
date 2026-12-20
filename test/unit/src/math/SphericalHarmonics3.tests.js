import { Vector3 } from '../../../../src/math/Vector3.js';
import { SphericalHarmonics3 } from '../../../../src/math/SphericalHarmonics3.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'SphericalHarmonics3', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new SphericalHarmonics3();
			assert.ok( object, 'Can instantiate a SphericalHarmonics3.' );

		} );

		// PUBLIC
		QUnit.test( 'isSphericalHarmonics3', ( assert ) => {

			const object = new SphericalHarmonics3();
			assert.ok(
				object.isSphericalHarmonics3,
				'SphericalHarmonics3.isSphericalHarmonics3 should be true'
			);

		} );

		QUnit.test( 'sampling with a coefficient as target', ( assert ) => {

			const sh = new SphericalHarmonics3();
			const normal = new Vector3( 1, 2, 3 ).normalize();
			const expected = new Vector3();

			for ( let i = 0; i < 9; i ++ ) {

				sh.coefficients[ i ].set( i, i + 1, i + 2 );

			}

			for ( const method of [ 'getAt', 'getIrradianceAt' ] ) {

				sh[ method ]( normal, expected );

				for ( let i = 0; i < 9; i ++ ) {

					const copy = sh.clone();
					copy[ method ]( normal, copy.coefficients[ i ] );
					assert.deepEqual( copy.coefficients[ i ], expected, method + ' coefficient ' + i );

				}

			}

		} );

	} );

} );
