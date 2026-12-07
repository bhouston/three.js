import { Fn, Loop, dot, float, instancedArray, uint, vec3, vec4 } from 'three/tsl';
import { getPanelProbeDirection, getPanelProbeBasis, getPanelIrradianceBasis, getPanelAtlasNeighbor, getPanelSpotAttenuation, getPanelCosineDirection, getPanelOutgoingRadiance } from '../../../../examples/jsm/lighting/PanelGILighting.js';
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

	} );

} );
