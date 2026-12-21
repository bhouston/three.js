import { BezierInterpolant } from '../../../../../src/math/interpolants/BezierInterpolant.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'Interpolants', () => {

		QUnit.module( 'BezierInterpolant', () => {

			QUnit.test( 'evaluate near flat time tangents', ( assert ) => {

				const curve = new BezierInterpolant( [ 0, 1 ], [ 0, 1 ], 1 );

				// Time is s³ and value is s.
				curve.outTangents = [ 0, 1 / 3, 0, 0 ];
				curve.inTangents = [ 0, 0, 0, 2 / 3 ];

				for ( const t of [ 1e-12, 2 ** - 21, 0.0001, 0.125 ] ) {

					assert.ok( Math.abs( curve.evaluate( t )[ 0 ] - Math.cbrt( t ) ) < 1e-6, 'Time ' + t );

				}

				// Mirror the curve so time is 1 - ( 1 - s )³.
				curve.outTangents[ 0 ] = 1;
				curve.inTangents[ 2 ] = 1;

				const t = 0.9999;
				assert.ok( Math.abs( curve.evaluate( t )[ 0 ] - ( 1 - Math.cbrt( 1 - t ) ) ) < 1e-6 );

			} );

			QUnit.test( 'evaluate with and without tangents', ( assert ) => {

				const curve = new BezierInterpolant( [ 0, 1 ], [ 0, 1 ], 1 );
				assert.strictEqual( curve.evaluate( 0.25 )[ 0 ], 0.25 );

				curve.outTangents = [ 1 / 3, 0, 0, 0 ];
				curve.inTangents = [ 0, 0, 2 / 3, 0 ];

				assert.strictEqual( curve.evaluate( 0 )[ 0 ], 0 );
				assert.strictEqual( curve.evaluate( 0.5 )[ 0 ], 0.125 );
				assert.strictEqual( curve.evaluate( 1 )[ 0 ], 1 );

			} );

		} );

	} );

} );
