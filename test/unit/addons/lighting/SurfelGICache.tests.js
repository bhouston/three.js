import { DataUtils } from 'three';
import { Fn, array, bool, float, instanceIndex, instancedArray, storage, uint, vec3, vec4 } from 'three/tsl';
import { createSurfelAccumulation, createSurfelGather, createSurfelGridPasses, createSurfelRegionTest, DEPTH_ROWS, LIGHT } from '../../../../examples/jsm/lighting/surfels/SurfelGICache.js';
import { createSurfelGrid } from '../../../../examples/jsm/lighting/surfels/SurfelGIMath.js';
import { rawComputeTest, readIntBuffer, readUintBuffer } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

const SIZE = 8;
const LEVELS = 4;
const WORKGROUP_SIZE = 64;
const CELLS = SIZE ** 3 * LEVELS;
const LIST_BASE = CELLS * 2;
const NORMAL = [ 0, 0, 1 ];
const storageOf = ( values, type ) => instancedArray( new Float32Array( values ), type );

function assertClose( assert, actual, expected, message, tolerance = 1e-5 ) {

	assert.ok( expected.every( ( v, i ) => Math.abs( actual[ i ] - v ) < tolerance ), `${ message } (expected [${ expected }], got [${ Array.from( actual ) }])` );

}

function createGridFixture( renderer, surfels, options = {} ) {

	const { cascades = true, tight = true, listSize = 512, pendingHits = 0 } = options;
	const size = Math.ceil( surfels.length / WORKGROUP_SIZE ) * WORKGROUP_SIZE;
	const geometryData = new Float32Array( size * 8 );
	geometryData.set( surfels.flatMap( ( { position, radius, normal = NORMAL } ) => [ ...position, radius, ...normal, 0 ] ) );
	const geometry = instancedArray( geometryData, 'vec4' );
	const grid = instancedArray( new Uint32Array( LIST_BASE + listSize + 1 ), 'uint' ).toAtomic();
	const gridRead = storage( grid.value, 'uint' ).toReadOnly();
	const hitCount = instancedArray( new Int32Array( [ pendingHits ] ), 'int' ).toAtomic();
	const gridCenter = vec3( 0 );
	const coordinates = createSurfelGrid( SIZE, float( 2 ), gridCenter, bool( cascades ) );
	const geometryRead = storage( geometry.value, 'vec4' ).toReadOnly();
	const { clearGrid, countGrid, allocateGrid, scatterGrid } = createSurfelGridPasses( {
		grid, gridCenter, cascades: bool( cascades ), tightGrid: bool( tight ), geometryRead, hitCount: hitCount.element( 0 ),
		coordinates, size: SIZE, levels: LEVELS, listSize
	} );

	return {
		geometry, geometryRead, grid, gridRead, hitCount, coordinates, listSize,
		rebuild() {

			renderer.compute( clearGrid );
			renderer.compute( countGrid, size );
			renderer.compute( allocateGrid );
			renderer.compute( scatterGrid, size );

		},
		dispose() {

			for ( const pass of [ clearGrid, countGrid, allocateGrid, scatterGrid ] ) pass.dispose();

		}
	};

}

function cellList( data, level, x, y, z ) {

	const head = 2 * ( x + SIZE * ( y + SIZE * ( z + SIZE * level ) ) );
	const start = LIST_BASE + data[ head ];
	const end = Math.min( start + data[ head + 1 ], data.length - 1 );
	return Array.from( data.subarray( start, end ) ).sort( ( a, b ) => a - b );

}

function gridTest( name, surfels, options, run ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const fixture = createGridFixture( renderer, surfels, options );
		try {

			fixture.rebuild();
			await run( assert, await readUintBuffer( renderer, fixture.grid ), fixture, renderer );

		} finally {

			fixture.dispose();

		}

	} );

}

function gatherTest( name, surfels, cases, options = {} ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const { useVisibility = false, shown = false, traced = false } = options;
		const fixture = createGridFixture( renderer, surfels, options );
		const count = surfels.length;
		const lightData = new Float32Array( count * ( LIGHT + DEPTH_ROWS ) * 4 );

		for ( let i = 0; i < count; i ++ ) {

			const { irradiance = [ 0, 0, 0, 0 ], trace = [ 0, 0, 0, 0 ], depth = 0 } = surfels[ i ];
			lightData.set( irradiance, i * LIGHT * 4 );
			lightData.set( trace, ( i * LIGHT + 3 ) * 4 );
			const packed = new Uint32Array( lightData.buffer );
			const depthStart = ( count * LIGHT + i * DEPTH_ROWS ) * 4;
			packed.fill( DataUtils.toHalfFloat( depth ) | DataUtils.toHalfFloat( depth ** 2 ) << 16, depthStart, depthStart + 16 );

		}

		const light = instancedArray( lightData, 'vec4' ).toReadOnly();
		const getGather = createSurfelGather( {
			gridRead: fixture.gridRead, coordinates: fixture.coordinates, listSize: fixture.listSize, listBase: LIST_BASE,
			useVisibility: bool( useVisibility ), filterDepth: bool( false ), fourMoments: bool( false )
		} );
		const gather = traced ? getGather( fixture.geometryRead, light, uint( count * LIGHT ), 3, rays => rays ) : getGather( fixture.geometryRead, light, uint( count * LIGHT ) );
		const queries = array( cases.map( entry => vec3( ...entry.position ) ) );
		const normals = array( cases.map( entry => vec3( ...( entry.normal ?? NORMAL ) ) ) );
		const output = instancedArray( cases.length, 'vec4' );

		const read = Fn( () => {

			const shownResult = vec4( 0 ).toVar();
			const value = vec4().toVar();
			value.assign( gather( queries.element( instanceIndex ), normals.element( instanceIndex ), shown ? shownResult : undefined ) );
			output.element( instanceIndex ).assign( shown ? shownResult : value );

		} )().compute( cases.length );

		try {

			fixture.rebuild();
			renderer.compute( read );
			const actual = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );
			for ( let i = 0; i < cases.length; i ++ ) {

				assertClose( assert, actual.subarray( i * 4, i * 4 + 4 ), cases[ i ].expected, cases[ i ].name );

			}

		} finally {

			read.dispose();
			fixture.dispose();

		}

	} );

}

function historyTest( name, states, samples, options, validate ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const { radius = 1, maxFrames = 1024, maxHistoryRays = 16384, averageFrames = 256, weighted = true, recovery = false,
			clamp = false, boostFrames = 0, boostShare = 0, shared = [ 0, 0, 0 ] } = options;
		const geometryData = new Float32Array( WORKGROUP_SIZE * 8 );
		geometryData.set( [ 0, 0, 0, radius, ...NORMAL, 0 ] );
		const geometryRead = instancedArray( geometryData, 'vec4' ).toReadOnly();
		const lightData = new Float32Array( WORKGROUP_SIZE * LIGHT * 4 );
		lightData.set( states );
		const light = instancedArray( lightData, 'vec4' );
		const accumulate = createSurfelAccumulation( {
			light, geometryRead, gatherSamples: () => vec4( ...shared, 1 ), boostFrames: float( boostFrames ), boostShare: float( boostShare ),
			averageFrames: float( averageFrames ), maxFrames: float( maxFrames ), maxHistoryRays, rayWeightedHistory: bool( weighted ),
			motionRecovery: bool( recovery ), clampSamples: bool( clamp )
		} );

		try {

			for ( const sample of samples ) {

				const seed = Fn( () => {

					light.element( uint( 3 ) ).assign( vec4( ...sample ) );

				} )().compute( 1 );
				renderer.compute( seed );
				renderer.compute( accumulate, WORKGROUP_SIZE );
				seed.dispose();

			}

			const actual = new Float32Array( await renderer.getArrayBufferAsync( light.value ) );
			validate( assert, actual.subarray( 0, LIGHT * 4 ) );

		} finally {

			accumulate.dispose();

		}

	} );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'SurfelGI cache lifecycle', () => {

			const fixtureSurfel = { position: [ 0.5, 0.5, 0.5 ], radius: 0.25 };
			const cold = [ 0, 0, 0, 0, 0, 0, 0, 1, ...new Array( 12 ).fill( 0 ) ];

			gridTest( 'grid clear drops staged hit count and ignores inactive surfels', [ { ...fixtureSurfel, radius: 0 } ], { pendingHits: 23 }, async ( assert, data, fixture, renderer ) => {

				assert.strictEqual( data.at( - 1 ), 0, 'no list slots required' );
				assert.ok( data.subarray( 0, LIST_BASE ).every( value => value === 0 ), 'all cell headers are empty' );
				assert.deepEqual( Array.from( await readIntBuffer( renderer, fixture.hitCount ) ), [ 0 ], 'the old hit count was reset' );

			} );

			gridTest( 'grid claims a distinct cell for each X/Y/Z offset and no duplicate IDs', [
				fixtureSurfel, { ...fixtureSurfel, position: [ 2.5, 0.5, 0.5 ] }, { ...fixtureSurfel, position: [ 0.5, 2.5, 0.5 ] }, { ...fixtureSurfel, position: [ 0.5, 0.5, 2.5 ] }
			], {}, ( assert, data ) => {

				assert.strictEqual( data.at( - 1 ), 4, 'four compact list slots' );
				assert.deepEqual( cellList( data, 0, 4, 4, 4 ), [ 0 ] );
				assert.deepEqual( cellList( data, 0, 5, 4, 4 ), [ 1 ] );
				assert.deepEqual( cellList( data, 0, 4, 5, 4 ), [ 2 ] );
				assert.deepEqual( cellList( data, 0, 4, 4, 5 ), [ 3 ] );

			} );

			for ( const edge of [ 8, 16, 32 ] ) {

				gridTest( `overlapping cascade lists retain surfels across both ±${ edge } boundaries`, [
					{ position: [ edge - 0.125, 0.5, 0.5 ], radius: 0.25 },
					{ position: [ - edge + 0.125, 0.5, 0.5 ], radius: 0.25 }
				], {}, ( assert, data ) => {

					const nest = Math.log2( edge / 8 );
					assert.deepEqual( cellList( data, nest, 7, 4, 4 ), [ 0 ], 'positive inner cell' );
					assert.deepEqual( cellList( data, nest + 1, 6, 4, 4 ), [ 0 ], 'positive outer cell' );
					assert.deepEqual( cellList( data, nest, 0, 4, 4 ), [ 1 ], 'negative inner cell' );
					assert.deepEqual( cellList( data, nest + 1, 1, 4, 4 ), [ 1 ], 'negative outer cell' );

				} );

			}

			gridTest( 'disabled cascades route near and far surfels to the uniform middle grid', [
				fixtureSurfel, { ...fixtureSurfel, position: [ 24.5, 0.5, 0.5 ] }
			], { cascades: false }, ( assert, data ) => {

				assert.strictEqual( data.at( - 1 ), 2 );
				assert.deepEqual( cellList( data, 0, 4, 4, 4 ), [] );
				assert.deepEqual( cellList( data, 2, 4, 4, 4 ), [ 0 ] );
				assert.deepEqual( cellList( data, 2, 7, 4, 4 ), [ 1 ] );

			} );

			gridTest( 'tight scatter rejects a diagonal AABB overlap outside the surfel sphere', [
				{ position: [ 1.75, 1.75, 0.5 ], radius: 0.3 }
			], {}, ( assert, data ) => {

				assert.deepEqual( cellList( data, 0, 5, 4, 4 ), [ 0 ], 'sphere reaches the right neighbor' );
				assert.deepEqual( cellList( data, 0, 4, 5, 4 ), [ 0 ], 'sphere reaches the upper neighbor' );
				assert.deepEqual( cellList( data, 0, 5, 5, 4 ), [], 'the diagonal corner is √2/4 away and outside' );

			} );

			gridTest( 'loose scatter keeps the diagonal cell in the axis-aligned bounds', [
				{ position: [ 1.75, 1.75, 0.5 ], radius: 0.3 }
			], { tight: false }, ( assert, data ) => {

				assert.deepEqual( cellList( data, 0, 5, 5, 4 ), [ 0 ] );

			} );

			gridTest( 'concurrent allocation and scatter preserve every active ID across workgroups', Array.from( { length: 130 }, () => fixtureSurfel ), {}, ( assert, data ) => {

				assert.strictEqual( data.at( - 1 ), 130 );
				assert.deepEqual( cellList( data, 0, 4, 4, 4 ), Array.from( { length: 130 }, ( _, i ) => i ) );

			} );

			gridTest( 'scatter truncates an overflowing cell without writing beyond the list', Array.from( { length: 8 }, () => fixtureSurfel ), { listSize: 3 }, ( assert, data ) => {

				const ids = cellList( data, 0, 4, 4, 4 );
				assert.strictEqual( data.at( - 1 ), 8, 'reservation cursor is intact' );
				assert.strictEqual( ids.length, 3 );
				assert.strictEqual( new Set( ids ).size, 3 );
				assert.ok( ids.every( id => id < 8 ), 'only real active IDs were retained' );

			} );

			gridTest( 'rebuilding after a move removes stale cell membership', [ fixtureSurfel ], {}, async ( assert, data, fixture, renderer ) => {

				assert.deepEqual( cellList( data, 0, 4, 4, 4 ), [ 0 ] );
				fixture.geometry.value.array[ 0 ] = 2.5;
				fixture.geometry.value.needsUpdate = true;
				fixture.rebuild();
				const moved = await readUintBuffer( renderer, fixture.grid );
				assert.deepEqual( cellList( moved, 0, 4, 4, 4 ), [] );
				assert.deepEqual( cellList( moved, 0, 5, 4, 4 ), [ 0 ] );
				assert.strictEqual( moved.at( - 1 ), 1, 'cursor from previous grid was reset' );

			} );

			gatherTest( 'gather returns black and no coverage for empty space and for outside the cache', [ fixtureSurfel ], [
				{ name: 'empty in-cache cell', position: [ 2.5, 0.5, 0.5 ], expected: [ 0, 0, 0, 0 ] },
				{ name: 'outside all cascades', position: [ 65, 0.5, 0.5 ], expected: [ 0, 0, 0, 0 ] }
			] );

			gatherTest( 'gather normalizes irradiance by maturity-weighted support while reporting total support', [
				{ ...fixtureSurfel, irradiance: [ 1, 0, 0, 32 ] },
				{ ...fixtureSurfel, irradiance: [ 0, 0, 1, 8 ] }
			], [
				{ name: 'same surface, 4:1 mature to young', position: fixtureSurfel.position, expected: [ 0.8, 0, 0.2, 2 ] },
				{ name: 'backface', position: fixtureSurfel.position, normal: [ 0, 0, - 1 ], expected: [ 0, 0, 0, 0 ] }
			] );

			gatherTest( 'gather keeps separate support for geometry and normal disagreement', [
				{ ...fixtureSurfel, radius: 1, irradiance: [ 1, 2, 3, 32 ] }
			], [
				{ name: 'half-radius point', position: [ 1, 0.5, 0.5 ], expected: [ 1, 2, 3, 9 / 16 ] },
				{ name: 'normal slab edge', position: [ 0.5, 0.5, 1 ], expected: [ 0, 0, 0, 0 ] },
				{ name: 'radius edge', position: [ 1.5, 0.5, 0.5 ], expected: [ 0, 0, 0, 0 ] }
			] );

			gatherTest( 'unobserved depth is neutral but a near blocker vetoes support', [
				{ position: [ 0.25, 0.5, 0.5 ], radius: 1, irradiance: [ 1, 0, 0, 32 ], depth: 0.0625 },
				{ position: [ 1.25, 0.5, 0.5 ], radius: 1, irradiance: [ 0, 0, 1, 32 ] }
			], [
				{ name: 'equidistant point sees only blue surfel', position: [ 0.75, 0.5, 0.5 ], expected: [ 0, 0, 1, 9 / 16 ] }
			], { useVisibility: true } );

			gatherTest( 'disabled visibility leaves blocked and unobserved histories equally weighted', [
				{ position: [ 0.25, 0.5, 0.5 ], radius: 1, irradiance: [ 1, 0, 0, 32 ], depth: 0.0625 },
				{ position: [ 1.25, 0.5, 0.5 ], radius: 1, irradiance: [ 0, 0, 1, 32 ] }
			], [
				{ name: 'equidistant point sees red and blue', position: [ 0.75, 0.5, 0.5 ], expected: [ 0.5, 0, 0.5, 18 / 16 ] }
			] );

			gatherTest( 'display gather uses smooth fade independently of simulation confidence', [
				{ ...fixtureSurfel, irradiance: [ 1, 0, 0, 4 ] },
				{ ...fixtureSurfel, irradiance: [ 0, 1, 0, 18 ] },
				{ ...fixtureSurfel, irradiance: [ 0, 0, 1, 32 ] }
			], [
				{ name: 'fade begins at 4, reaches one half at 18, and ends at 32', position: fixtureSurfel.position, expected: [ 0, 0.5, 1, 1.5 ] }
			], { shown: true } );

			gatherTest( 'trace sample sharing weights observations by their ray count', [
				{ ...fixtureSurfel, trace: [ 4, 0, 0, 1 ] },
				{ ...fixtureSurfel, trace: [ 0, 4, 0, 3 ] },
				{ ...fixtureSurfel, trace: [ 0, 0, 999, 0 ] }
			], [
				{ name: 'one red ray and three green rays', position: fixtureSurfel.position, expected: [ 1, 3, 0, 3 ] }
			], { traced: true } );

			gatherTest( 'gather safely clips a cell whose reservation is only partly written', Array.from( { length: 5 }, () => ( {
				...fixtureSurfel, irradiance: [ 1, 2, 3, 32 ]
			} ) ), [
				{ name: 'all retained IDs share the same irradiance', position: fixtureSurfel.position, expected: [ 1, 2, 3, 2 ] }
			], { listSize: 2 } );

			historyTest( 'cold first batch establishes mean and zero sample variance', cold, [[ 1, 3, 5, 4 ]], {}, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 1, 3, 5, 1 ], 'first sample should initialize the mean' );
				assertClose( assert, data.subarray( 4, 7 ), [ 1, 3, 5 ], 'short mean starts at the same sample' );
				assertClose( assert, data.subarray( 8, 11 ), [ 0, 0, 0 ], 'variance of one sample is zero' );
				assert.strictEqual( data[ 16 ], 4, 'every ray is counted' );

			} );

			historyTest( 'ray-weighted warm-up remains a plain average across changing inputs', cold, [[ 6, 12, 18, 3 ], [ 2, 4, 6, 1 ]], {}, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 5, 10, 15, 2 ], 'three old rays plus one new ray' );
				assertClose( assert, data.subarray( 8, 11 ), [ 3, 12, 27 ], 'population variance across four rays' );
				assert.strictEqual( data[ 16 ], 4 );

			} );

			historyTest( 'frame-weighted warm-up ignores unequal per-frame ray counts', cold, [[ 6, 12, 18, 3 ], [ 2, 4, 6, 1 ]], { weighted: false }, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 4, 8, 12, 2 ], 'two equally weighted frame estimates' );
				assertClose( assert, data.subarray( 8, 11 ), [ 4, 16, 36 ], 'population variance across two frames' );

			} );

			historyTest( 'zero rays leave established history untouched', [
				1, 2, 3, 7, 3, 2, 1, 0.5, 5, 4, 3, 0.25, 0, 0, 0, 0, 14, 0, 0, 0
			], [[ 99, 98, 97, 0 ]], {}, ( assert, data ) => {

				assert.deepEqual( Array.from( data ), [ 1, 2, 3, 7, 3, 2, 1, 0.5, 5, 4, 3, 0.25, 99, 98, 97, 0, 14, 0, 0, 0 ] );

			} );

			historyTest( 'inactive surfels ignore an otherwise valid trace sample', cold, [[ 8, 4, 2, 3 ]], { radius: 0 }, ( assert, data ) => {

				assert.deepEqual( Array.from( data ), [ ...cold.slice( 0, 12 ), 8, 4, 2, 3, ...cold.slice( 16 ) ] );

			} );

			historyTest( 'frame count and ray count saturate independently without wrapping', [
				2, 2, 2, 8, 2, 2, 2, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 14, 0, 0, 0
			], [[ 2, 2, 2, 5 ], [ 2, 2, 2, 7 ]], { maxFrames: 9, maxHistoryRays: 16 }, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 2, 2, 2, 9 ], 'constant input stays constant at the frame cap' );
				assertClose( assert, data.subarray( 16 ), [ 16, 0, 0, 0 ], 'ray history stops at its own cap' );

			} );

			historyTest( 'warm-up shares nearby irradiance only before the boost frame threshold', cold, [
				[ 1, 1, 1, 2 ], [ 1, 1, 1, 2 ]
			], { boostFrames: 1, boostShare: 0.5, shared: [ 3, 5, 7 ] }, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 1.5, 2, 2.5, 2 ], 'initial blended sample followed by an unshared sample' );

			} );

			historyTest( 'mature short history uses the exponential per-ray update', [
				0, 0, 0, 20, 0, 0, 0, 0, ...new Array( 8 ).fill( 0 ), 20, 0, 0, 0
			], [[ 4, 8, 12, 1 ]], { averageFrames: 0 }, ( assert, data ) => {

				const blend = 1 - Math.exp( - 1 / 12.5 );
				assertClose( assert, data.subarray( 4, 7 ), [ 4 * blend, 8 * blend, 12 * blend ], 'one ray sets the exact short-history blend' );
				assertClose( assert, data.subarray( 0, 3 ), [ 0, 0, 0 ], 'zero confidence prevents long history catch-up' );

			} );

			historyTest( 'mature short history caps the update from a large ray batch', [
				0, 0, 0, 20, 0, 0, 0, 0, ...new Array( 8 ).fill( 0 ), 20, 0, 0, 0
			], [[ 4, 8, 12, 16 ]], { averageFrames: 0 }, ( assert, data ) => {

				assertClose( assert, data.subarray( 4, 7 ), [ 0.4, 0.8, 1.2 ], 'the short-history weight is capped at 0.10' );

			} );

			historyTest( 'mature bright outliers are capped per channel using the old short mean and variance', [
				1, 2, 3, 16, 1, 2, 3, 0, 0.25, 1, 4, 0, 0, 0, 0, 0, 16, 0, 0, 0
			], [[ 64, 64, 64, 16 ]], { averageFrames: 0, clamp: true }, ( assert, data ) => {

				assertClose( assert, data.subarray( 4, 7 ), [ 1.41, 2.81, 4.61 ], 'short mean receives one tenth of each channel’s configured clamp range' );

			} );

			historyTest( 'motion recovery bypasses the bright clamp and advances mature history', [
				1, 2, 3, 16, 1, 2, 3, 0, 0.25, 1, 4, 0, 0, 0, 0, 0, 16, 0, 0, 0
			], [[ 17, 34, 51, 16 ]], { averageFrames: 0, clamp: true, recovery: true }, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 2, 4, 6, 17 ], 'the mature mean follows a sixteenth of the lighting step' );
				assertClose( assert, data.subarray( 4, 7 ), [ 2.6, 5.2, 7.8 ], 'the short history accepts the full bright sample' );

			} );

			historyTest( 'explicit motion recovery can still accelerate a warming history', [
				1, 2, 3, 64, 1, 2, 3, 0, 1, 1, 1, 0, 0, 0, 0, 0, 64, 0, 0, 0
			], [[ 17, 34, 51, 1 ]], { recovery: true }, ( assert, data ) => {

				assertClose( assert, data.subarray( 0, 4 ), [ 2, 4, 6, 65 ], 'recovery opts into the one-sixteenth minimum during warm-up' );

			} );

			rawComputeTest( 'moved bounds invalidate old and new locations while leaving the teleport gap untouched', {}, async ( { assert, renderer } ) => {

				const regions = storageOf( [ 0, 0, 0, 0, 1, 1, 1, 0, 10, 0, 0, 0, 11, 1, 1, 0 ], 'vec4' ).toReadOnly();
				const active = createSurfelRegionTest( regions, uint( 2 ) );
				const empty = createSurfelRegionTest( regions, uint( 0 ) );
				const points = array( [ vec3( 0.5, 0.5, 0.5 ), vec3( 10.5, 0.5, 0.5 ), vec3( 5.5, 0.5, 0.5 ), vec3( - 0.25, 0.5, 0.5 ), vec3( - 0.26, 0.5, 0.5 ) ] );
				const output = instancedArray( 5, 'vec4' );
				const pass = Fn( () => {

					const point = points.element( instanceIndex );
					output.element( instanceIndex ).assign( vec4( float( active( point, float( 0 ) ) ), float( active( point, float( 0.25 ) ) ), float( empty( point, float( 1 ) ) ), 0 ) );

				} )().compute( 5 );

				try {

					renderer.compute( pass );
					const data = new Float32Array( await renderer.getArrayBufferAsync( output.value ) );
					assert.deepEqual( Array.from( data ), [ 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0 ] );

				} finally {

					pass.dispose();

				}

			} );

		} );

	} );

} );
