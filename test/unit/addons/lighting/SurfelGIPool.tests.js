import { DataTexture, FloatType, IndirectStorageBufferAttribute, Matrix4, PerspectiveCamera, RGBAFormat, StorageBufferAttribute, Vector3, WebGPUCoordinateSystem } from 'three/webgpu';
import { Fn, bool, float, instanceIndex, int, storage, texture, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { DEPTH_ROWS, LIGHT } from '../../../../examples/jsm/lighting/surfels/SurfelGICache.js';
import { createSurfelDispatchArgs, createSurfelHitSpawn, createSurfelPool, createSurfelRecycle, createSurfelScreenSpawn } from '../../../../examples/jsm/lighting/surfels/SurfelGIPool.js';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

function createFixture( renderer, capacity ) {

	const guideRows = 8, guideBase = capacity * LIGHT, guideSize = capacity * guideRows;
	const hitBase = guideBase + guideSize * 2, depthBase = hitBase + capacity * 2, depthBankSize = capacity * DEPTH_ROWS;
	const geometryAttribute = new StorageBufferAttribute( new Float32Array( capacity * 8 ), 4 );
	const lightAttribute = new StorageBufferAttribute( new Float32Array( ( depthBase + depthBankSize * 2 ) * 4 ), 4 );
	const poolAttribute = new StorageBufferAttribute( Int32Array.from( { length: capacity + 3 }, ( _, i ) => i <= capacity ? i : 0 ), 1 );
	const highWaterAttribute = new StorageBufferAttribute( new Uint32Array( 1 ), 1 );
	const geometry = storage( geometryAttribute, 'vec4' );
	const light = storage( lightAttribute, 'vec4' );
	const lightRead = storage( lightAttribute, 'vec4' ).toReadOnly();
	const pool = storage( poolAttribute, 'int' ).toAtomic();
	const freeTop = pool.element( capacity ), hitCount = pool.element( capacity + 2 );
	const highWater = storage( highWaterAttribute, 'uint' ).toAtomic().element( 0 );
	const frame = uniform( 17 );
	const { allocate, release, reset } = createSurfelPool( { geometry, light, pool, freeTop, highWater, capacity, frame,
		guideRows, guideBase, guideSize, depthBase, depthBankSize } );
	const resources = [ reset, geometryAttribute, lightAttribute, poolAttribute, highWaterAttribute ];
	const read = async ( attribute, Type ) => new Type( await renderer.getArrayBufferAsync( attribute ) );

	return {
		geometry, light, lightRead, freeTop, hitCount, highWater, frame, allocate, release, reset,
		geometryAttribute, lightAttribute, poolAttribute, guideRows, guideBase, guideSize, hitBase, depthBase, depthBankSize, capacity,
		compute( kernel, count = null ) {

			resources.push( kernel );
			renderer.compute( kernel, count );

		},
		readGeometry: () => read( geometryAttribute, Float32Array ),
		readLight: () => read( lightAttribute, Float32Array ),
		readPool: () => read( poolAttribute, Int32Array ),
		readHighWater: async () => ( await read( highWaterAttribute, Uint32Array ) )[ 0 ],
		dispose() {

			for ( const resource of resources ) resource.dispose();

		}
	};

}

function poolTest( name, capacity, run ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const fixture = createFixture( renderer, capacity );

		try {

			await run( assert, fixture, renderer );

		} finally {

			fixture.dispose();

		}

	} );

}

function spawnTestSurfel( fixture, count, irradiance = vec4( 1, 2, 3, 4 ) ) {

	fixture.compute( Fn( () => {

		fixture.allocate( vec3( instanceIndex, 2, 3 ), vec3( 0, 1, 0 ), float( 0.5 ), irradiance );

	} )().compute( count ) );

}

function activeIds( data ) {

	return Array.from( { length: data.length / 8 }, ( _, i ) => i ).filter( i => data[ i * 8 + 3 ] > 0 );

}

function assertNear( assert, actual, expected, message ) {

	assert.ok( expected.every( ( value, i ) => Math.abs( actual[ i ] - value ) < 2e-5 ), `${ message }, expected [${ expected }], got [${ Array.from( actual ) }]` );

}

function cameraFixture( width, height, translated = false ) {

	const camera = new PerspectiveCamera( 60, width / height, 0.1, 20 );
	camera.coordinateSystem = WebGPUCoordinateSystem;
	camera.updateProjectionMatrix();

	if ( translated ) {

		camera.position.set( 2, 1, 3 );
		camera.rotation.y = Math.PI / 3;

	}

	camera.updateMatrixWorld();
	const projectDepth = z => Math.fround( new Vector3( 0, 0, z ).applyMatrix4( camera.projectionMatrix ).z );
	const pixelPosition = ( i, z ) => new Vector3( 2 * ( i % width + 0.5 ) / width - 1, 1 - 2 * ( Math.floor( i / width ) + 0.5 ) / height, projectDepth( z ) ).unproject( camera ).toArray();

	return { camera, projectDepth, pixelPosition };

}

function makeTexture( values, width, height ) {

	const image = new DataTexture( new Float32Array( values.flat() ), width, height, RGBAFormat, FloatType );
	image.needsUpdate = true;
	return image;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'Surfel GI pool', () => {

			poolTest( 'oversubscribed allocation assigns each slot once and restores the free count to zero', 8, async ( assert, fixture ) => {

				spawnTestSurfel( fixture, 128 );
				const data = await fixture.readGeometry();
				const ids = activeIds( data );
				assert.strictEqual( ids.length, 8, 'every slot is live' );
				assert.strictEqual( new Set( ids.map( i => data[ i * 8 ] ) ).size, 8, 'no candidate was written to multiple slots' );
				assert.strictEqual( ( await fixture.readPool() )[ 8 ], 0, 'failed reservations did not underflow the free stack' );
				assert.strictEqual( await fixture.readHighWater(), 8, 'last live slot is included in indirect dispatch' );

			} );

			poolTest( 'a full pool leaves existing geometry and irradiance untouched', 8, async ( assert, fixture ) => {

				spawnTestSurfel( fixture, 8 );
				const geometry = await fixture.readGeometry();
				const light = await fixture.readLight();
				spawnTestSurfel( fixture, 64, vec4( 9, 9, 9, 9 ) );
				assert.deepEqual( await fixture.readGeometry(), geometry );
				assert.deepEqual( await fixture.readLight(), light );

			} );

			poolTest( 'release makes a slot available and reuse clears both guide and depth histories', 8, async ( assert, fixture ) => {

				spawnTestSurfel( fixture, 1 );
				const slot = 7;
				const g = fixture.guideBase + slot * fixture.guideRows, d = fixture.depthBase + slot * DEPTH_ROWS;
				const rows = [ g, g + fixture.guideSize, d, d + fixture.depthBankSize ];
				fixture.compute( Fn( () => {

					for ( const [ i, row ] of rows.entries() ) {

						const count = i < 2 ? fixture.guideRows : DEPTH_ROWS;
						for ( let j = 0; j < count; j ++ ) fixture.light.element( row + j ).assign( vec4( 8 ) );

					}

					fixture.light.element( fixture.hitBase ).assign( vec4( 9 ) );
					fixture.release( uint( slot ) );

				} )().compute( 1 ) );

				assert.deepEqual( activeIds( await fixture.readGeometry() ), [], 'released surfel is invisible to readers' );
				assert.strictEqual( ( await fixture.readPool() )[ 8 ], 8, 'slot is back on the stack' );
				fixture.frame.value = 31;
				spawnTestSurfel( fixture, 1, vec4( 2, 4, 6, 0 ) );
				const geometry = await fixture.readGeometry();
				const light = await fixture.readLight();
				assert.deepEqual( activeIds( geometry ), [ slot ], 'the released slot is used first' );
				assert.strictEqual( geometry[ slot * 8 + 7 ], 31, 'reuse updates the last-seen frame' );
				assert.deepEqual( Array.from( light.subarray( slot * LIGHT * 4, ( slot + 1 ) * LIGHT * 4 ) ),
					[ 2, 4, 6, 0, 2, 4, 6, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 ], 'reuse resets all five irradiance records' );
				for ( const [ i, row ] of rows.entries() ) {

					const count = i < 2 ? fixture.guideRows : DEPTH_ROWS;
					assert.ok( light.subarray( row * 4, ( row + count ) * 4 ).every( value => value === 0 ), `bank ${ i } is clear` );

				}

				assert.deepEqual( Array.from( light.subarray( fixture.hitBase * 4, fixture.hitBase * 4 + 4 ) ), [ 9, 9, 9, 9 ], 'the neighboring hit buffer is intact' );

			} );

			poolTest( 'reset restores the full stack and zeroes indirect-dispatch high water', 8, async ( assert, fixture, renderer ) => {

				spawnTestSurfel( fixture, 4 );
				renderer.compute( fixture.reset );
				assert.deepEqual( activeIds( await fixture.readGeometry() ), [] );
				assert.deepEqual( Array.from( ( await fixture.readPool() ).subarray( 0, 9 ) ), [ 0, 1, 2, 3, 4, 5, 6, 7, 8 ] );
				assert.strictEqual( await fixture.readHighWater(), 0 );
				spawnTestSurfel( fixture, 8 );
				assert.strictEqual( activeIds( await fixture.readGeometry() ).length, 8, 'all slots can be used after reset' );

			} );

			poolTest( 'indirect dispatch rounds up only at workgroup boundaries', 128, async ( assert, fixture, renderer ) => {

				const attribute = new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1 ] ), 3 );
				try {

					const count = uniform( 0, 'uint' );
					const dispatch = createSurfelDispatchArgs( attribute, () => count );
					fixture.compute( dispatch );
					for ( const [ n, groups ] of [[ 0, 0 ], [ 1, 1 ], [ 63, 1 ], [ 64, 1 ], [ 65, 2 ], [ 128, 2 ]] ) {

						count.value = n;
						renderer.compute( dispatch );
						const args = new Uint32Array( await renderer.getArrayBufferAsync( attribute ) );
						assert.deepEqual( Array.from( args.subarray( 0, 3 ) ), [ groups, 1, 1 ], `${ n } candidates` );

					}

				} finally {

					attribute.dispose();

				}

			} );

			for ( const hitCount of [ 0, 1, 2 ] ) {

				poolTest( `ray-hit admission consumes exactly ${ hitCount } staged records`, 8, async ( assert, fixture ) => {

					const hits = [ 2, 3, 4, 0, 0, 1, 0, 0, - 1, - 2, - 3, 0, 0, 0, 1, 0 ];
					fixture.lightAttribute.array.set( hits, fixture.hitBase * 4 );
					fixture.poolAttribute.array[ fixture.capacity + 2 ] = hitCount;
					const spawn = createSurfelHitSpawn( { hitCount: fixture.hitCount, hitBase: fixture.hitBase,
						light: fixture.light, allocate: fixture.allocate, widthAt: level => float( 0.5 ).mul( float( level ).exp2() ),
						levelOf: position => uint( position.x.lessThan( 0 ) ) } );
					fixture.compute( spawn, fixture.capacity );
					const data = await fixture.readGeometry();
					const active = activeIds( data );
					assert.strictEqual( active.length, hitCount );
					const records = active.map( i => Array.from( data.subarray( i * 8, i * 8 + 8 ) ) ).sort( ( a, b ) => b[ 0 ] - a[ 0 ] );
					assert.deepEqual( records, [[ 2, 3, 4, 0.5, 0, 1, 0, 17 ], [ - 1, - 2, - 3, 1, 0, 0, 1, 17 ]].slice( 0, hitCount ) );
					const light = await fixture.readLight();
					for ( const i of active ) assert.deepEqual( Array.from( light.subarray( i * LIGHT * 4, i * LIGHT * 4 + 4 ) ), [ 0, 0, 0, 0 ], 'hit spawns begin without a screen history' );

				} );

			}

			const screenCases = [
				{ name: 'selects the least covered surface and initializes it from the gather', coverages: [ 0.7, 0.4, 0.1, 0.5 ], winner: 2 },
				{ name: 'ignores background even when its coverage is zero', coverages: [ 0, 0.4, 0.1, 0.5 ], depths: [ 1, - 2, - 2, - 2 ], winner: 2 },
				{ name: 'requires coverage strictly below the spawn threshold', coverages: [ 1, 1, 1, 1 ] },
				{ name: 'uses the random admission decision after selecting a pixel', coverages: [ 0.1, 0.1, 0.1, 0.1 ], random: 0.75 },
				{ name: 'rejects a surface outside the cache', coverages: [ 0.1, 0.1, 0.1, 0.1 ], inCache: false },
				{ name: 'rejects stale G-buffer samples in a moved region', coverages: [ 0.1, 0.1, 0.1, 0.1 ], moved: true },
				{ name: 'falls back to an uncovered pixel when the lowest-coverage pixel is stale', coverages: [ 0.05, 0.4, 0.5, 0.7 ], movedLeft: true, winner: 1 },
				{ name: 'falls back to an uncovered pixel when the lowest-coverage pixel is out of range', coverages: [ 0.05, 0.4, 0.5, 0.7 ], cacheRight: true, winner: 1 },
				{ name: 'uses the previous camera world transform to reconstruct a sample', coverages: [ 0.5, 0.3, 0.4, 0.4 ], winner: 1, translated: true },
				{ name: 'handles a partial edge tile without sampling outside the G-buffer', width: 3, coverages: [ 1, 1, 0.3, 1, 1, 1 ], winner: 2 }
			];

			for ( const entry of screenCases ) {

				poolTest( `screen surfelization ${ entry.name }`, 8, async ( assert, fixture ) => {

					const width = entry.width ?? 2, height = 2;
					const { camera, projectDepth, pixelPosition } = cameraFixture( width, height, entry.translated );
					const depth = makeTexture( entry.coverages.map( ( _, i ) => [ entry.depths?.[ i ] === 1 ? 1 : projectDepth( - 2 ), 0, 0, 0 ] ), width, height );
					const normal = makeTexture( entry.coverages.map( () => [ 0.5, 1, 0.5, 1 ] ), width, height );
					const coverage = makeTexture( entry.coverages.map( ( alpha, i ) => [ i + 1, 2, 3, alpha ] ), width, height );
					try {

						const spawn = createSurfelScreenSpawn( {
							tileSize: int( 2 ), lowSize: vec2( width, height ), lowDepthTexture: texture( depth ),
							lowNormalTexture: texture( normal ), coverageTexture: texture( coverage ),
							previousWorld: uniform( camera.matrixWorld ), previousProjectionInverse: uniform( camera.projectionMatrixInverse ),
							inCache: position => entry.cacheRight ? position.x.greaterThan( 0 ) : bool( entry.inCache ?? true ),
							inMovedRegion: position => entry.movedLeft ? position.x.lessThan( 0 ) : bool( entry.moved ?? false ),
							random: () => float( entry.random ?? 0 ), allocate: fixture.allocate, cameraPosition: uniform( camera.position ),
							surfelSize: float( 0.04 ), widthAt: () => float( 1 ), levelOf: () => uint( 0 ), spawnCoverage: 1, spawnChance: 0.25
						} );
						spawn.count = Math.ceil( width / 2 );
						fixture.compute( spawn );

						const data = await fixture.readGeometry(), ids = activeIds( data );
						assert.strictEqual( ids.length, Number( entry.winner !== undefined ) );
						if ( entry.winner === undefined || ids.length !== 1 ) return;

						const offset = ids[ 0 ] * 8;
						assertNear( assert, data.subarray( offset, offset + 8 ), [ ...pixelPosition( entry.winner, - 2 ), 0.2, 0, 1, 0, 17 ], 'world position, radius, normal and frame' );
						const light = await fixture.readLight();
						const state = ids[ 0 ] * LIGHT * 4;
						const history = entry.coverages[ entry.winner ] > 0.25 ? 4 : 0;
						assertNear( assert, light.subarray( state, state + 4 ), [ entry.winner + 1, 2, 3, history ], 'irradiance seed and its confidence' );

					} finally {

						depth.dispose();
						normal.dispose();
						coverage.dispose();

					}

				} );

			}

			for ( const [ reason, moved, inCache, expected ] of [[ 'moved', true, true, 0 ], [ 'outside', false, false, 0 ], [ 'unaffected', false, true, 1 ]] ) {

				poolTest( `recycle returns only ${ reason === 'unaffected' ? 'affected' : reason } surfels to the free stack`, 64, async ( assert, fixture ) => {

					spawnTestSurfel( fixture, 1 );
					const outsideView = new Matrix4().makeTranslation( 0, 0, 50 );
					const { camera } = cameraFixture( 1, 1 );
					const image = makeTexture( [[ 1, 0, 0, 0 ]], 1, 1 );
					try {

						const recycle = createSurfelRecycle( {
							geometry: fixture.geometry, lightRead: fixture.lightRead, freeTop: fixture.freeTop,
							capacity: fixture.capacity, release: fixture.release, frame: fixture.frame, previousView: uniform( outsideView ),
							previousProjection: uniform( camera.projectionMatrix ), previousProjectionInverse: uniform( camera.projectionMatrixInverse ),
							lowDepthTexture: texture( image ), coverageTexture: texture( image ), lowSize: vec2( 1 ),
							surfelSize: float( 0.04 ), cameraPosition: vec3( 0 ), widthAt: () => float( 1 ), levelOf: () => uint( 0 ),
							inMovedRegion: () => bool( moved ), inCache: () => bool( inCache ), random: () => float( 0.5 ), maxCoverage: 6
						} );
						fixture.compute( recycle, fixture.capacity );
						assert.strictEqual( activeIds( await fixture.readGeometry() ).length, expected );
						assert.strictEqual( ( await fixture.readPool() )[ fixture.capacity ], fixture.capacity - expected, 'only one free push can occur' );

					} finally {

						image.dispose();

					}

				} );

			}

			for ( const [ name, age, sceneZ, coverageValue, live, seen ] of [
				[ 'updates last-seen time and radius for the visible surface', 12, - 2, 1, true, 17 ],
				[ 'retains a surfel hidden behind the visible surface', 12, - 1, 8, true, 5 ],
				[ 'thins a young surfel in an overcrowded pixel', 12, - 2, 8, false, 0 ],
				[ 'retains a mature surfel at the same coverage and random sample', 64, - 2, 8, true, 17 ],
				[ 'keeps a young surfel at the exact coverage threshold', 12, - 2, 6, true, 17 ]
			] ) {

				poolTest( `recycle ${ name }`, 64, async ( assert, fixture ) => {

					const { camera, projectDepth } = cameraFixture( 1, 1 );
					const depth = makeTexture( [[ projectDepth( sceneZ ), 0, 0, 0 ]], 1, 1 );
					const coverage = makeTexture( [[ 0, 0, 0, coverageValue ]], 1, 1 );
					fixture.frame.value = 5;
					fixture.compute( Fn( () => {

						fixture.allocate( vec3( 0, 0, - 2 ), vec3( 0, 0, 1 ), float( 0.5 ), vec4( 0, 0, 0, age ) );

					} )().compute( 1 ) );

					try {

						await fixture.readGeometry();
						fixture.frame.value = 17;
						const recycle = createSurfelRecycle( {
							geometry: fixture.geometry, lightRead: fixture.lightRead, freeTop: fixture.freeTop,
							capacity: fixture.capacity, release: fixture.release, frame: fixture.frame, previousView: uniform( camera.matrixWorldInverse ),
							previousProjection: uniform( camera.projectionMatrix ), previousProjectionInverse: uniform( camera.projectionMatrixInverse ),
							lowDepthTexture: texture( depth ), coverageTexture: texture( coverage ), lowSize: vec2( 1 ),
							surfelSize: float( 0.04 ), cameraPosition: vec3( 0 ), widthAt: () => float( 1 ), levelOf: () => uint( 0 ),
							inMovedRegion: () => bool( false ), inCache: () => bool( true ), random: () => float( 0.01 ), maxCoverage: 6
						} );
						fixture.compute( recycle, fixture.capacity );
						const data = await fixture.readGeometry();
						const last = fixture.capacity - 1;
						assert.deepEqual( activeIds( data ), live ? [ last ] : [] );
						if ( live ) {

							assert.strictEqual( data[ last * 8 + 7 ], seen, 'last seen frame' );
							assertNear( assert, data.subarray( last * 8 + 3 ), [ seen === 17 ? 0.485 : 0.5 ], 'radius' );

						}

					} finally {

						depth.dispose();
						coverage.dispose();

					}

				} );

			}

		} );

	} );

} );
