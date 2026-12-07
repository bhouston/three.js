import { DataUtils, Vector3 } from 'three';
import { If, bool, float, instanceIndex, instancedArray, mat4, uint, uniform, vec3, vec4 } from 'three/tsl';
import { DEPTH_ROWS, LIGHT } from '../../../../examples/jsm/lighting/surfels/SurfelGICache.js';
import { createSurfelGrid } from '../../../../examples/jsm/lighting/surfels/SurfelGIMath.js';
import { createSurfelTracePasses, GUIDE, MAX_RAYS, RAY_REQUEST_SCALE } from '../../../../examples/jsm/lighting/surfels/SurfelGITrace.js';
import { rawComputeTest, readIntBuffer } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

const WORKGROUP_SIZE = 64;

function assertClose( assert, actual, expected, message, tolerance = 1e-5 ) {

	assert.ok( expected.every( ( value, i ) => Math.abs( actual[ i ] - value ) < tolerance ), `${ message } (expected [${ expected }], got [${ Array.from( actual ) }])` );

}

function hit( albedo, emission = [ 0, 0, 0 ], side = 1, emissionSide = 0, distance = 1, normal = [ 0, 0, 1 ] ) {

	return mat4( vec4( ...normal, distance ), vec4( ...albedo, side ), vec4( ...emission, emissionSide ), vec4( 0 ) );

}

function packHalf( first, second ) {

	return DataUtils.toHalfFloat( first ) | DataUtils.toHalfFloat( second ) << 16;

}

function unpackHalf( bits ) {

	return [ DataUtils.fromHalfFloat( bits & 0xffff ), DataUtils.fromHalfFloat( bits >>> 16 ) ];

}

function traceTest( name, options, run ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const {
			count = 1, guideAge = 0, boostFrames = 32, boostRays = 4, rayScale = 1, frame = 0, lastSeen = frame,
			guide = null, guided = false, guideResolution = 8, useVisibility = false, depthProbes = false, fourMoments = false,
			normal = [ 0, 0, 1 ], shortRGB = null, environment = () => vec3( 0 ), trace = () => mat4( 0 ),
			traceDepth = ( _origin, _direction, limit ) => limit, gatherBounce = () => vec4( 0 ), directIrradiance = () => vec3( 0 ),
			radius = 1, emissiveBounce = 1, sourceDepth = null
		} = options;
		const capacity = Math.ceil( count / WORKGROUP_SIZE ) * WORKGROUP_SIZE;
		const guideSource = capacity * LIGHT, guideTarget = guideSource + capacity * GUIDE;
		const depthSource = guideTarget + capacity * GUIDE, depthTarget = depthSource + capacity * DEPTH_ROWS;
		const geometry = new Float32Array( capacity * 8 );
		const data = new Float32Array( ( depthTarget + capacity * DEPTH_ROWS ) * 4 );
		const packed = new Uint32Array( data.buffer );

		for ( let i = 0; i < count; i ++ ) {

			geometry.set( [ 0, 0, 0, radius, ...normal, lastSeen ], i * 8 );
			data[ i * LIGHT * 4 + 3 ] = guideAge;
			if ( shortRGB !== null ) data.set( shortRGB, ( i * LIGHT + 1 ) * 4 );

			if ( guide !== null ) {

				for ( let j = 0; j < guideResolution ** 2; j += 2 ) {

					packed[ ( guideSource + i * GUIDE ) * 4 + j / 2 ] = packHalf( guide[ j ], guide[ j + 1 ] );

				}

			}

			if ( sourceDepth !== null ) {

				for ( let j = 0; j < sourceDepth.length; j ++ ) packed[ ( depthSource + i * DEPTH_ROWS ) * 4 + j ] = packHalf( ...sourceDepth[ j ] );

			}

		}

		const light = instancedArray( data, 'vec4' );
		const geometryRead = instancedArray( geometry, 'vec4' ).toReadOnly();
		const gridRead = instancedArray( new Uint32Array( 8 ** 3 * 8 + 16 ), 'uint' ).toReadOnly();
		const rayRequest = instancedArray( 1, 'int' ).toAtomic();
		const staged = instancedArray( capacity * 2, 'vec4' );
		const frameNode = uniform( frame );
		const readDepth = uniform( depthSource, 'uint' ), writeDepth = uniform( depthTarget, 'uint' );
		const passes = createSurfelTracePasses( {
			geometryRead, light, gridRead, rayRequest: rayRequest.element( 0 ), coordinates: createSurfelGrid( 8, float( 2 ), vec3( 0 ), bool( true ) ),
			listSize: 16, listBase: 8 ** 3 * 8,
			settings: {
				frame: frameNode, boostFrames: float( boostFrames ), boostRays: float( boostRays ), rayScale: float( rayScale ),
				guideSource: uint( guideSource ), guideTarget: uint( guideTarget ), guideShare: float( 0 ), guideResolution: uint( guideResolution ),
				depthSource: readDepth, depthTarget: writeDepth, useVisibility: bool( useVisibility ), depthProbes: bool( depthProbes ),
				fourMoments: bool( fourMoments ), emissiveBounce: float( emissiveBounce )
			},
			trace, traceDepth, sampleEnvironment: environment, gatherBounce, directIrradiance,
			stageHit: ( _seed, coverage, point, hitNormal ) => {

				staged.element( instanceIndex.mul( 2 ) ).assign( vec4( point, coverage ) );
				staged.element( instanceIndex.mul( 2 ).add( 1 ) ).assign( vec4( hitNormal, 1 ) );

			}
		} );

		const compute = ( nextFrame = frame, swapDepth = false ) => {

			frameNode.value = nextFrame;
			if ( swapDepth ) {

				const prior = readDepth.value;
				readDepth.value = writeDepth.value;
				writeDepth.value = prior;

			}

			renderer.compute( guided ? passes.traceGuided : passes.traceCosine, capacity );

		};

		const read = async () => {

			const buffer = await renderer.getArrayBufferAsync( light.value );
			const values = new Float32Array( buffer );
			const packed = new Uint32Array( buffer );
			const samples = Array.from( { length: count }, ( _, i ) => values.subarray( ( i * LIGHT + 3 ) * 4, ( i * LIGHT + 4 ) * 4 ) );
			const mean = samples.reduce( ( result, sample ) => result.map( ( v, i ) => v + sample[ i ] / count ), [ 0, 0, 0, 0 ] );
			const output = ( bank, size ) => Array.from( packed.subarray( bank * 4, ( bank + size ) * 4 ) ).flatMap( unpackHalf );
			return { samples, mean, guide: output( guideTarget, GUIDE ), depth: output( writeDepth.value, DEPTH_ROWS ) };

		};

		try {

			await run( assert, {
				compute, read, requested: async () => ( await readIntBuffer( renderer, rayRequest ) )[ 0 ],
				staged: async () => new Float32Array( await renderer.getArrayBufferAsync( staged.value ) )
			} );

		} finally {

			passes.traceCosine.dispose();
			passes.traceGuided.dispose();

		}

	} );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'SurfelGI transport', () => {

			traceTest( 'cosine transport integrates constant RGB environment to π times radiance', {
				environment: () => vec3( 0.25, 0.5, 2 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ Math.PI / 4, Math.PI / 2, Math.PI * 2, 4 ], 'Lambert hemisphere has projected area π' );

			} );

			traceTest( 'cosine rays match independent RGB hemisphere integrals', {
				count: 2048, boostRays: 16,
				environment: direction => vec3( direction.x.add( 1 ), direction.z.mul( 2 ), direction.z.pow2() )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ Math.PI, 4 * Math.PI / 3, Math.PI / 2, 16 ], 'horizontal first moment cancels, normal moments are 2/3 and 1/2', 0.025 );

			} );

			traceTest( 'cosine rays rotate with a non-vertical surfel', {
				count: 2048, boostRays: 16, normal: [ 1, 0, 0 ],
				environment: direction => vec3( direction.y.add( 1 ), direction.x.mul( 2 ), direction.x.pow2() )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ Math.PI, 4 * Math.PI / 3, Math.PI / 2, 16 ], 'rotation leaves the analytic integrals unchanged', 0.025 );

			} );

			for ( const guideResolution of [ 4, 8 ] ) {

				traceTest( `guided ${ guideResolution }×${ guideResolution } transport preserves the RGB integral under a skewed proposal`, {
					count: 4096, boostRays: 16, guideAge: 20, guided: true, guideResolution,
					guide: Array.from( { length: guideResolution ** 2 }, ( _, i ) => i === 2 ? 500 : 0 ),
					environment: direction => vec3( direction.x.add( 1 ), direction.z.mul( 2 ), direction.z.pow2() )
				}, async ( assert, { compute, read } ) => {

					compute();
					const { mean } = await read();
					assertClose( assert, mean, [ Math.PI, 4 * Math.PI / 3, Math.PI / 2, 16 ], 'PDF compensation recovers three independent analytic integrals', 0.07 );

				} );

			}

			traceTest( 'one diffuse bounce applies albedo componentwise to cached and direct irradiance and adds emission', {
				trace: () => hit( [ 0.5, 0.25, 0.125 ], [ 1, 2, 3 ], - 1, 2 ),
				environment: () => vec3( 9 ), gatherBounce: () => vec4( 2, 0, 4, 0.75 ), directIrradiance: () => vec3( 0, 4, 4 )
			}, async ( assert, { compute, read, staged } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ 1 + Math.PI, 1 + Math.PI * 2, 1 + Math.PI * 3, 4 ], 'shade with the hit material and use π once for emission' );
				const candidates = await staged();
				assertClose( assert, candidates.subarray( 3, 8 ), [ 0.75, 0, 0, - 1, 1 ], 'handoff uses unchanged coverage and a normal facing the incoming ray' );

			} );

			traceTest( 'radiance and irradiance units stay consistent across two diffuse bounces', {
				trace: () => hit( [ 0.5, 0.25, 0.75 ] ),
				gatherBounce: () => vec4( 0.25 * Math.PI, 0.5 * Math.PI, 0.125 * Math.PI, 1 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ Math.PI / 8, Math.PI / 8, 3 * Math.PI / 32, 4 ], 'the next cache multiplies previous irradiance by its reflectance' );

			} );

			const previousBounce = uniform( new Vector3() );

			traceTest( 'repeated diffuse bounces follow the analytic geometric series', {
				lastSeen: 5,
				trace: () => hit( [ 0.5, 0.25, 0.75 ], [ 1, 2, 3 ], - 1, 2 ),
				gatherBounce: () => vec4( previousBounce, 1 )
			}, async ( assert, { compute, read } ) => {

				const reflectance = [ 0.5, 0.25, 0.75 ];
				const emission = [ 1, 2, 3 ];
				previousBounce.value.set( 0, 0, 0 );
				for ( let bounce = 1; bounce <= 5; bounce ++ ) {

					compute( bounce );
					const { mean } = await read();
					const expected = reflectance.map( ( rho, i ) => Math.PI * emission[ i ] * ( 1 - rho ** bounce ) / ( 1 - rho ) );
					assertClose( assert, mean, expected, `cached radiance after ${ bounce } bounces` );
					previousBounce.value.set( ...mean.slice( 0, 3 ) );

				}

			} );

			traceTest( 'half-hit and half-miss transport matches the analytic cosine-weighted mixture', {
				count: 2048, boostRays: 16, environment: () => vec3( 1, 0, 2 ),
				trace: ( _origin, direction ) => {

					const result = mat4( 0 ).toVar();
					If( direction.z.greaterThan( Math.SQRT1_2 ), () => result.assign( hit( [ 0, 0, 0 ], [ 3, 4, 0 ], - 1, 2 ) ) );
					return result;

				}
			}, async ( assert, { compute, read } ) => {

				compute();
				const { mean } = await read();
				assertClose( assert, mean, [ 2 * Math.PI, 2 * Math.PI, Math.PI, 16 ], 'the z=√½ cone and remainder each have half the cosine-weighted mass', 0.06 );

			} );

			for ( const [ description, side, emissionSide, enabled, expected ] of [
				[ 'front emission on a front hit', 1, 0, 1, 1 ],
				[ 'front emission vanishes on a back hit', - 1, 0, 1, 0 ],
				[ 'back emission on a back hit', - 1, 1, 1, 1 ],
				[ 'back emission vanishes on a front hit', 1, 1, 1, 0 ],
				[ 'double-sided emission honors the disabled contribution', - 1, 2, 0, 0 ]
			] ) {

				traceTest( description, { emissiveBounce: enabled, trace: () => hit( [ 0.5, 1, 0.25 ], [ 2, 3, 4 ], side, emissionSide ) }, async ( assert, { compute, read } ) => {

					compute();
					const { mean } = await read();
					assertClose( assert, mean, [ 2 * Math.PI * expected, 3 * Math.PI * expected, 4 * Math.PI * expected, 4 ], 'only matching emissive sides contribute' );

				} );

			}

			traceTest( 'zero radiance-ray budget clears the trace result and carries the guide between banks', {
				guided: true, rayScale: 0, guide: Array.from( { length: 64 }, ( _, i ) => i + 1 ), environment: () => vec3( 100 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const result = await read();
				assert.deepEqual( result.mean, [ 0, 0, 0, 0 ] );
				assert.deepEqual( result.guide, Array.from( { length: 64 }, ( _, i ) => i + 1 ) );

			} );

			traceTest( 'guide learning stores raw luminance in exactly one direction', {
				guided: true, boostRays: 1, environment: () => vec3( 0, 4, 0 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { guide } = await read();
				const learned = guide.filter( value => value !== 0 );
				assert.strictEqual( learned.length, 1 );
				assertClose( assert, learned, [ 4 * 0.587 ], 'a first observation initializes only its chosen direction', 0.002 );

			} );

			traceTest( 'guide learning blends an existing bin and leaves other bins unchanged', {
				guided: true, guideAge: 16, boostRays: 1, environment: () => vec3( 1 ), guide: Array.from( { length: 64 }, () => 2 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { guide } = await read();
				assert.strictEqual( guide.filter( v => v === 2 ).length, 63 );
				assertClose( assert, guide.filter( v => v !== 2 ), [ 1.8 ], '20 percent new radiance changes weight 2 to 1.8', 0.002 );

			} );

			traceTest( 'a finite hit writes all four depth powers into its direction', {
				useVisibility: true, fourMoments: true, boostRays: 1, trace: () => hit( [ 0, 0, 0 ], [ 0, 0, 0 ], - 1, 0, 0.5 )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { depth } = await read();
				const first = depth.slice( 0, 32 ), higher = depth.slice( 32 );
				const index = first.findIndex( value => value !== 0 );
				assert.ok( index >= 0 && index % 2 === 0, 'one bin contains a nonzero first moment' );
				assert.deepEqual( first.filter( v => v !== 0 ), [ 0.5, 0.25 ] );
				assert.deepEqual( higher.filter( v => v !== 0 ), [ 0.125, 0.0625 ] );
				assert.deepEqual( higher.slice( index, index + 2 ), [ 0.125, 0.0625 ], 'four moments align by direction' );

			} );

			for ( const [ description, ray ] of [
				[ 'miss', () => mat4( 0 ) ],
				[ 'hit beyond visibility range', () => hit( [ 0, 0, 0 ], [ 0, 0, 0 ], - 1, 0, 16 ) ]
			] ) {

				traceTest( `${ description } records the bounded visibility distance`, {
					useVisibility: true, fourMoments: false, boostRays: 1, radius: 0.375, trace: ray
				}, async ( assert, { compute, read } ) => {

					compute();
					const { depth } = await read();
					assert.deepEqual( depth.slice( 0, 32 ).filter( v => v !== 0 ), [ 0.75, 0.5625 ], 'distance history ends at twice the surfel radius' );
					assert.ok( depth.slice( 32 ).every( value => value === 0 ), 'the two-moment mode leaves the higher bank untouched' );

				} );

			}

			traceTest( 'a reserved probe schedules all 16 depth bins across bank swaps without emitting irradiance', {
				useVisibility: true, depthProbes: true, fourMoments: true, boostRays: 1, lastSeen: 60, environment: () => vec3( 9 ),
				traceDepth: () => float( 0.5 )
			}, async ( assert, { compute, read } ) => {

				for ( let frame = 0; frame < 64; frame += 4 ) compute( frame, frame > 0 );
				const { depth, mean } = await read();
				assert.deepEqual( mean, [ 0, 0, 0, 0 ], 'the probe-only final pass has no radiance samples' );
				assert.deepEqual( depth.slice( 0, 32 ), Array.from( { length: 16 }, () => [ 0.5, 0.25 ] ).flat() );
				assert.deepEqual( depth.slice( 32 ), Array.from( { length: 16 }, () => [ 0.125, 0.0625 ] ).flat() );

			} );

			traceTest( 'zero-ray frames preserve previous directional depth moments', {
				useVisibility: true, fourMoments: true, rayScale: 0, sourceDepth: Array.from( { length: 32 }, ( _, i ) => [ i + 1, i + 2 ] )
			}, async ( assert, { compute, read } ) => {

				compute();
				const { depth, mean } = await read();
				assert.deepEqual( mean, [ 0, 0, 0, 0 ] );
				assert.deepEqual( depth, Array.from( { length: 32 }, ( _, i ) => [ i + 1, i + 2 ] ).flat() );

			} );

			traceTest( 'offscreen ray requests are reduced to one eighth and inactive lanes request nothing', {
				frame: 8, lastSeen: 0, boostRays: 8
			}, async ( assert, { compute, read, requested } ) => {

				compute();
				assert.strictEqual( await requested(), RAY_REQUEST_SCALE, 'one offscreen ray, with the remaining lanes inactive' );
				const { mean } = await read();
				assert.strictEqual( mean[ 3 ], 1 );

			} );

			traceTest( 'ray budget feedback includes requests from quiet offscreen surfels', {
				count: 64, guideAge: 32, shortRGB: [ 1, 1, 1 ], frame: 8, lastSeen: 0
			}, async ( assert, { compute, requested } ) => {

				compute();
				assert.strictEqual( await requested() / RAY_REQUEST_SCALE, 2, '64 minimum demands of 1/32 ray add up to 2 requested rays' );

			} );

			traceTest( 'actual radiance samples cap at the maximum rays per surfel', { boostRays: 6, rayScale: 4 }, async ( assert, { compute, read, requested } ) => {

				compute();
				assert.strictEqual( await requested(), 6 * RAY_REQUEST_SCALE );
				const { mean } = await read();
				assert.strictEqual( mean[ 3 ], MAX_RAYS );

			} );

		} );

	} );

} );
