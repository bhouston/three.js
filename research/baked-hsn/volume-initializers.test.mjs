import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { hsn } from './hsn.js';
import { VOLUME_SIZE, VOLUME_DEPTH, makeInitialVolumeU32, volumeToFloat24 } from './volume-initializers.js';

const offset = ( x, y, frame ) => ( frame * VOLUME_SIZE + y ) * VOLUME_SIZE + x;

test( 'HSN volume matches the scalar reference with frame-major layout', () => {

	const raw = makeInitialVolumeU32( 'hsn', 1 );
	const values = volumeToFloat24( raw );
	assert.equal( values.length, 128 * 128 * 32 );
	for ( const frame of [ 0, 1, 31 ] ) for ( const y of [ 0, 7, 65, 127 ] ) for ( const x of [ 0, 3, 75, 127 ] ) {

		assert.equal( values[ offset( x, y, frame ) ], hsn( x, y, frame, 5 ) );

	}

} );

test( 'HSN spatial strata hold for each frame and aligned tile', () => {

	const raw = makeInitialVolumeU32( 'hsn', 2 );
	for ( let frame = 0; frame < VOLUME_DEPTH; frame ++ ) for ( const size of [ 2, 4, 8 ] ) {

		for ( let y = 0; y < VOLUME_SIZE; y += size ) for ( let x = 0; x < VOLUME_SIZE; x += size ) {

			const ranks = new Set();
			for ( let j = 0; j < size; j ++ ) for ( let i = 0; i < size; i ++ ) ranks.add( Math.floor( raw[ offset( x + i, y + j, frame ) ] / ( 2 ** 32 / ( size * size ) ) ) );
			assert.equal( ranks.size, size * size );

		}

	}

} );

test( 'deterministic per-seed volumes and exact 24-bit float representation', () => {

	for ( const method of [ 'hsn', 'white' ] ) {

		const a = makeInitialVolumeU32( method, 3 ), b = makeInitialVolumeU32( method, 3 ), c = makeInitialVolumeU32( method, 4 );
		assert.deepEqual( a, b );
		assert.notDeepEqual( a, c );
		const f = volumeToFloat24( a );
		for ( let i = 0; i < a.length; i ++ ) assert.equal( f[ i ] * 16777216, a[ i ] >>> 8 );

	}
	assert.throws( () => makeInitialVolumeU32( 'white', - 1 ), RangeError );
	assert.throws( () => makeInitialVolumeU32( 'other', 1 ), RangeError );

} );

test( 'white float24 vectors match the pinned temporal NumPy implementation', () => {

	const values = volumeToFloat24( makeInitialVolumeU32( 'white', 1 ) );
	for ( const [ x, y, frame, bits ] of [ [ 0, 0, 0, 5649252 ], [ 127, 127, 31, 2517732 ], [ 19, 63, 7, 7079846 ] ] ) {

		assert.equal( values[ offset( x, y, frame ) ] * 16777216, bits );

	}

} );
