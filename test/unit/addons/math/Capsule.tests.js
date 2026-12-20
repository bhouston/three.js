import { Vector3 } from 'three';
import { Capsule } from '../../../../examples/jsm/math/Capsule.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'Capsule', () => {

		QUnit.test( 'getCenter with start as target', ( assert ) => {

			const capsule = new Capsule( new Vector3( 1, 2, 3 ), new Vector3( 5, 6, 7 ), 1 );

			capsule.getCenter( capsule.start );
			assert.deepEqual( capsule.start, new Vector3( 3, 4, 5 ), 'Midpoint' );

		} );

	} );

} );
