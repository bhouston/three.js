import { DataTexture, FloatType, PerspectiveCamera, RGBAFormat, Vector3, WebGPUCoordinateSystem } from 'three';
import { Fn, Loop, bool, dot, float, instancedArray, texture, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { getPanelProbeDirection, getPanelProbeBasis, getPanelIrradianceBasis, getPanelAtlasNeighbor, getPanelSpotAttenuation, getPanelCosineDirection, getPanelOutgoingRadiance, createPanelScreenTrace, gatherPanelAtlas, getPanelWorldPosition, updatePanelHistory } from '../../../../examples/jsm/lighting/PanelGILighting.js';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

const strata = 8;
const sampleCount = strata ** 2;
const normal = vec3( 0, 0, 1 );
const tangent = vec3( 1, 0, 0 );
const bitangent = vec3( 0, 1, 0 );

async function readCompute( renderer, output, write ) {

	const compute = Fn( write )().compute( 1 );

	try {

		await renderer.computeAsync( compute );
		return new Float32Array( await renderer.getArrayBufferAsync( output.value ) );

	} finally {

		compute.dispose();
		output.value.dispose();

	}

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Panel GI lighting', () => {

		rawComputeTest( 'atlas filtering uses only in-bounds cardinal neighbors', {}, async ( { assert, renderer } ) => {

			const output = instancedArray( 12, 'vec4' );
			const data = await readCompute( renderer, output, () => {

				Loop( 12, ( { i } ) => {

					const texel = uint( i );
					output.element( i ).assign( vec4(
						getPanelAtlasNeighbor( texel, - 1, 0, 4, 3 ),
						getPanelAtlasNeighbor( texel, 1, 0, 4, 3 ),
						getPanelAtlasNeighbor( texel, 0, - 1, 4, 3 ),
						getPanelAtlasNeighbor( texel, 0, 1, 4, 3 )
					) );

				} );

			} );

			assert.deepEqual( Array.from( data ), [
				- 1, 1, - 1, 4, 0, 2, - 1, 5, 1, 3, - 1, 6, 2, - 1, - 1, 7,
				- 1, 5, 0, 8, 4, 6, 1, 9, 5, 7, 2, 10, 6, - 1, 3, 11,
				- 1, 9, 4, - 1, 8, 10, 5, - 1, 9, 11, 6, - 1, 10, - 1, 7, - 1
			], 'edges neither wrap to the adjacent row nor clamp to an unrelated texel' );

		} );

		for ( const [ outer, inner, expected ] of [
			[ 0.5, 0.5, [ 0, 1, 1, 1 ]],
			[ 0.5, 1, [ 0, 0, 0.15625, 1 ]]
		] ) {

			rawComputeTest( `spotlight falloff with cone cosines ${ outer } and ${ inner }`, {}, async ( { assert, renderer } ) => {

				const input = instancedArray( new Float32Array( [ 0.25, 0.5, 0.625, 1 ] ), 'float' );
				const output = instancedArray( 4, 'vec4' );

				try {

					const data = await readCompute( renderer, output, () => {

						Loop( 4, ( { i } ) => {

							output.element( i ).assign( vec4( getPanelSpotAttenuation( input.element( i ), outer, inner ), 0, 0, 0 ) );

						} );

					} );

					for ( const [ i, value ] of expected.entries() ) {

						assert.strictEqual( data[ i * 4 ], value, `spotlight sample ${ i }` );

					}

				} finally {

					input.value.dispose();

				}

			} );

		}


		for ( const [ polar, azimuth ] of [[ 0.5, 0.5 ], [ 0.13, 0.91 ]] ) {

			rawComputeTest( `probe directions cover one sample per equal-solid-angle cell (${ polar }, ${ azimuth })`, {}, async ( { assert, renderer } ) => {

				const output = instancedArray( sampleCount, 'vec4' );
				const data = await readCompute( renderer, output, () => {

					Loop( sampleCount, ( { i } ) => {

						const direction = getPanelProbeDirection( normal, tangent, bitangent, i, float( polar ), float( azimuth ), strata );
						output.element( i ).assign( vec4( direction, 0 ) );

					} );

				} );

				const visited = new Set();
				let maxError = 0;
				for ( let i = 0; i < sampleCount; i ++ ) {

					const [ x, y, z ] = data.subarray( i * 4, i * 4 + 3 );
					const actualAzimuth = ( Math.atan2( y, x ) / ( 2 * Math.PI ) + 1 ) % 1;
					const row = Math.floor( i / strata );
					const column = i % strata;
					maxError = Math.max( maxError, Math.abs( Math.hypot( x, y, z ) - 1 ),
						Math.abs( z - ( column + polar ) / strata ), Math.abs( actualAzimuth - ( row + azimuth ) / strata ) );
					visited.add( Math.floor( z * strata ) + ':' + Math.floor( actualAzimuth * strata ) );

				}

				assert.strictEqual( visited.size, sampleCount, 'each angular cell is sampled exactly once' );
				assert.ok( maxError < 2e-6, `maximum direction error ${ maxError }` );

			} );

		}

		rawComputeTest( 'cosine-weighted atlas rays follow the analytic polar distribution in a rotated frame', {}, async ( { assert, renderer } ) => {

			const output = instancedArray( sampleCount, 'vec4' );
			const data = await readCompute( renderer, output, () => {

				Loop( sampleCount, ( { i } ) => {

					const u = float( i ).add( 0.5 ).div( sampleCount );
					const direction = getPanelCosineDirection( tangent, bitangent, normal, u, float( Math.PI / 2 ) );
					output.element( i ).assign( vec4( direction, 0 ) );

				} );

			} );

			let maxError = 0;

			for ( let i = 0; i < sampleCount; i ++ ) {

				// The cosine density integrates to P(cos(theta) <= x) = x^2.
				const [ x, y, z ] = data.subarray( i * 4, i * 4 + 3 );
				maxError = Math.max( maxError, Math.abs( x * x - ( 1 - ( i + 0.5 ) / sampleCount ) ),
					Math.abs( Math.hypot( x, y, z ) - 1 ), Math.abs( z - Math.sqrt( ( i + 0.5 ) / sampleCount ) ), Math.abs( y ) );

			}

			assert.ok( maxError < 2e-6, `maximum direction error ${ maxError }` );

		} );

		rawComputeTest( 'Lambertian atlas transport preserves albedo and adds emission independently', {}, async ( { assert, renderer } ) => {

			const output = instancedArray( 2, 'vec4' );
			const data = await readCompute( renderer, output, () => {

				const irradiance = vec3( 2, 3, 4 ).mul( Math.PI );
				output.element( 0 ).assign( vec4( getPanelOutgoingRadiance( vec3( 1, 0.5, 0 ), irradiance, vec3( 0, 0, 8 ) ), 0 ) );
				output.element( 1 ).assign( vec4( getPanelOutgoingRadiance( vec3( 1 ), vec3( 0 ), vec3( 2, 4, 8 ) ), 0 ) );

			} );

			for ( const [ i, expected ] of [ 2, 1.5, 8, 0, 2, 4, 8, 0 ].entries() ) {

				assert.ok( Math.abs( data[ i ] - expected ) < 1e-6, `component ${ i } radiance ${ data[ i ] }` );

			}

		} );


		rawComputeTest( 'a constant-radiance hemisphere delivers pi times radiance to its aligned receiver', {}, async ( { assert, renderer } ) => {

			const output = instancedArray( 1, 'vec4' );
			const data = await readCompute( renderer, output, () => {

				const coefficients = vec4( 0 ).toVar();
				Loop( sampleCount, ( { i } ) => {

					const direction = getPanelProbeDirection( normal, tangent, bitangent, i, float( 0.5 ), float( 0.5 ), strata );
					coefficients.addAssign( getPanelProbeBasis( direction ) );

				} );

				const irradiance = dot( coefficients.mul( 2 * Math.PI / sampleCount ), getPanelIrradianceBasis( normal ) );
				output.element( 0 ).assign( vec4( irradiance.mul( vec3( 0.25, 2, 4 ) ), 0 ) );

			} );

			// Integral of cos(theta) over the hemisphere is 2 pi * integral_0^1 z dz = pi.
			for ( const [ i, radiance ] of [ 0.25, 2, 4 ].entries() ) {

				assert.ok( Math.abs( data[ i ] - Math.PI * radiance ) < 2e-5, `channel ${ i } irradiance ${ data[ i ] }` );

			}

		} );

		rawComputeTest( 'cosine convolution reproduces a constant plus linear radiance field', {}, async ( { assert, renderer } ) => {

			const output = instancedArray( 1, 'vec4' );
			const data = await readCompute( renderer, output, () => {

				const coefficients = vec4( 0 ).toVar();

				// Six octahedral directions integrate every spherical polynomial of degree
				// at most two exactly, including radiance times each first-band basis.
				for ( const [ x, y, z ] of [[ 1, 0, 0 ], [ - 1, 0, 0 ], [ 0, 1, 0 ], [ 0, - 1, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ]] ) {

					coefficients.addAssign( getPanelProbeBasis( vec3( x, y, z ) ).mul( ( 1 + 0.75 * z ) * 4 * Math.PI / 6 ) );

				}

				output.element( 0 ).assign( vec4(
					dot( coefficients, getPanelIrradianceBasis( normal ) ),
					dot( coefficients, getPanelIrradianceBasis( normal.negate() ) ),
					dot( coefficients, getPanelIrradianceBasis( tangent ) ), 0
				) );

			} );

			// At either pole the linear term integrates to +/- 2 pi * 0.75 * integral_0^1 z^2 dz.
			for ( const [ i, expected ] of [ 1.5 * Math.PI, 0.5 * Math.PI, Math.PI ].entries() ) {

				assert.ok( Math.abs( data[ i ] - expected ) < 2e-5, `receiver ${ i } irradiance ${ data[ i ] }` );

			}

		} );

		for ( const [ name, mean, short, sample, revised, expectedMean, expectedShort ] of [
			[ 'first observation replaces an empty history', [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 2, 4, 6 ], false, [ 2, 4, 6, 1 ], [ 2, 4, 6, 0 ]],
			[ 'early observations use an arithmetic mean and population variance', [ 1, 2, 3, 1 ], [ 1, 2, 3, 0 ], [ 3, 6, 9 ], false, [ 2, 4, 6, 2 ], [ 2, 4, 6, 14 ]],
			[ 'stationary history stops growing at its configured limit', [ 2, 4, 6, 256 ], [ 2, 4, 6, 0 ], [ 2, 4, 6 ], false, [ 2, 4, 6, 256 ], [ 2, 4, 6, 0 ]],
			[ 'a light revision restores a mature cache to responsive weighting', [ 2, 2, 2, 200 ], [ 2, 2, 2, 0 ], [ 6, 2, 2 ], true, [ 3, 2, 2, 4 ], [ 3, 2, 2, 3 ]],
			[ 'a revision preserves the arithmetic weight of an immature cache', [ 2, 2, 2, 1 ], [ 2, 2, 2, 0 ], [ 6, 2, 2 ], true, [ 4, 2, 2, 2 ], [ 4, 2, 2, 4 ]],
			[ 'sustained low-noise disagreement makes the long mean responsive', [ 1, 0, 0, 64 ], [ 3, 0, 0, 0 ], [ 3, 0, 0 ], false, [ 1.5, 0, 0, 4 ], [ 3, 0, 0, 0 ]],
			[ 'high sample variance masks a comparable difference between means', [ 1, 0, 0, 63 ], [ 3, 0, 0, 64 ], [ 3, 0, 0 ], false, [ 1.03125, 0, 0, 64 ], [ 3, 0, 0, 48 ]]
		] ) {

			rawComputeTest( `atlas history: ${ name }`, {}, async ( { assert, renderer } ) => {

				const output = instancedArray( 2, 'vec4' );
				const data = await readCompute( renderer, output, () => {

					const next = updatePanelHistory( vec4( ...mean ), vec4( ...short ), vec3( ...sample ), bool( revised ), 256, 4, 0.25 );
					output.element( 0 ).assign( next.mean );
					output.element( 1 ).assign( next.short );

				} );

				const expected = [ ...expectedMean, ...expectedShort ];
				for ( let i = 0; i < expected.length; i ++ ) {

					assert.ok( Math.abs( data[ i ] - expected[ i ] ) < 2e-6, `component ${ i }: ${ data[ i ] } instead of ${ expected[ i ] }` );

				}

			} );

		}

		for ( const [ name, uv, texels, expected ] of [
			[ 'constant radiance survives interpolation across four taps', [ 1.24, 0.82 ], Array( 8 ).fill( [ 2, 4, 6, 1 ] ), [ 2, 4, 6 ]],
			[ 'uninitialized texels contribute no irradiance even with stale RGB', [ 1, 1 ], [[ 100, 0, 0, 0 ], [ 0, 2, 0, 1 ]], [ 0, 2, 0 ]],
			[ 'mature texels share equal weight independent of sample count', [ 1, 1 ], [[ 2, 0, 0, 8 ], [ 0, 4, 0, 200 ]], [ 1, 2, 0 ]],
			[ 'a zero-confidence neighborhood gives finite black', [ 2, 1 ], [], [ 0, 0, 0 ]],
			[ 'outer right-edge taps never wrap into the next row', [ 3.9, 0.5 ], [ null, null, null, [ 0, 4, 0, 1 ], [ 100, 0, 0, 1 ]], [ 0, 4, 0 ]]
		] ) {

			rawComputeTest( `atlas resolve: ${ name }`, {}, async ( { assert, renderer } ) => {

				const packed = new Float32Array( 8 * 8 );
				for ( const [ i, value ] of texels.entries() ) {

					if ( value ) packed.set( value, i * 8 );

				}

				const light = instancedArray( packed, 'vec4' ).toReadOnly();
				const output = instancedArray( 1, 'vec4' );

				try {

					const data = await readCompute( renderer, output, () => {

						const gathered = gatherPanelAtlas( vec2( ...uv ), light, 4, 2 ).toVar();
						output.element( 0 ).assign( vec4( gathered.rgb.div( gathered.a.max( 1e-6 ) ), gathered.a ) );

					} );

					for ( const [ i, value ] of expected.entries() ) {

						assert.ok( Math.abs( data[ i ] - value ) < 2e-6, `channel ${ i }: ${ data[ i ] } instead of ${ value }` );

					}

				} finally {

					light.value.dispose();

				}

			} );

		}

		for ( const [ name, xyz, depth, atlasX, facing, distance, translated ] of [
			[ 'front crossing resolves atlas coordinates and world distance', [ 0, 0, - 1 ], 1.37, 7, 1, 0.37 ],
			[ 'a translated, rotated camera preserves the same hit', [ 0, 0, - 1 ], 1.37, 7, 1, 0.37, true ],
			[ 'already behind the depth surface leaves the ray to the BVH', [ 0, 0, - 1.5 ], 1.37, 7, 1, 0 ],
			[ 'stepping across a depth gap rejects a large overshoot', [ 0, 0, - 1 ], 1.102, 7, 1, 0 ],
			[ 'the normal rejects a back-facing atlas surface', [ 0, 0, - 1 ], 1.37, 7, - 1, 0 ],
			[ 'invalid atlas coordinates reject an otherwise valid depth', [ 0, 0, - 1 ], 1.37, - 1, 1, 0 ],
			[ 'a parallel ray too far from the texel center rejects the hit', [ 0.08, 0, - 1 ], 1.37, 7, 1, 0 ],
			[ 'a ray that begins outside the screen falls through', [ 2, 0, - 1 ], 1.37, 7, 1, 0 ],
			[ 'a ray behind the camera falls through', [ 0, 0, 1 ], 1.37, 7, 1, 0 ]
		] ) {

			rawComputeTest( `screen trace: ${ name }`, {}, async ( { assert, renderer } ) => {

				const camera = new PerspectiveCamera( 60, 1, 0.1, 10 );
				camera.coordinateSystem = WebGPUCoordinateSystem;
				camera.updateProjectionMatrix();
				if ( translated ) {

					camera.position.set( 3, 4, - 2 );
					camera.rotation.y = Math.PI / 2;

				}

				camera.updateMatrixWorld();

				const lookup = new DataTexture( new Float32Array( [ atlasX, 5, 0, depth ] ), 1, 1, RGBAFormat, FloatType );
				lookup.needsUpdate = true;
				const cameraPosition = uniform( camera.position );
				const cameraWorld = uniform( camera.matrixWorld );
				const projectionInverse = uniform( camera.projectionMatrixInverse );
				const output = instancedArray( 1, 'vec4' );

				try {

					const data = await readCompute( renderer, output, () => {

						const trace = createPanelScreenTrace( texture( lookup ), uniform( camera.matrixWorldInverse ), uniform( camera.projectionMatrix ), cameraPosition,
							( uv, distance ) => getPanelWorldPosition( uv, distance, cameraPosition, cameraWorld, projectionInverse ),
							() => vec3( new Vector3( 0, 0, facing ).transformDirection( camera.matrixWorld ) ) );
						const origin = new Vector3( ...xyz ).applyMatrix4( camera.matrixWorld );
						const direction = new Vector3( 0, 0, - 1 ).transformDirection( camera.matrixWorld );
						output.element( 0 ).assign( vec4( trace( vec3( origin ), vec3( direction ) ), 0 ) );

					} );

					const expected = distance > 0 ? [ atlasX, 5, distance ] : [ 0, 0, 0 ];
					for ( const [ i, value ] of expected.entries() ) {

						assert.ok( Math.abs( data[ i ] - value ) < 2e-6, `component ${ i }: ${ data[ i ] } instead of ${ value }` );

					}

				} finally {

					lookup.dispose();

				}

			} );

		}

	} );

} );
