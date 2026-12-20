import { Vector3 } from 'three';
import { OBB } from '../../../../examples/jsm/math/OBB.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'OBB', () => {

		QUnit.test( 'clampPoint with halfSize as target', ( assert ) => {

			const box = new OBB( new Vector3( 1, 2, 3 ), new Vector3( 2, 2, 2 ) );

			box.clampPoint( new Vector3( 5, 2, 3 ), box.halfSize );
			assert.deepEqual( box.halfSize, new Vector3( 3, 2, 3 ), 'Closest point on the box' );

		} );

	} );

} );
