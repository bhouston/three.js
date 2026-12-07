import { DataArrayTexture, DataUtils, LinearFilter } from 'three';
import { Fn, array, bool, float, instanceIndex, instancedArray, mat3, sampler, texture, uint, vec2, vec3, vec4 } from 'three/tsl';
import { createSurfelGrid, depthCoordinates, depthWeight, getSurfelSpawnCount, guideSample, hasDepth, momentVisibility, overlapsSurfelCell, packGuide, reorientGuide, sampleHitMap, spotAttenuation, surfelRadius, tangentOf, unpackGuide, updateDepth, weightOf, wrapHitUV } from '../../../../examples/jsm/lighting/surfels/SurfelGIMath.js';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

async function runCases( renderer, count, outputOf ) {

	const output = instancedArray( count, 'vec4' );
	const kernel = Fn( () => {

		output.element( instanceIndex ).assign( outputOf( instanceIndex ) );

	} )().compute( count );

	try {

		await renderer.computeAsync( kernel );
		return new Float32Array( await renderer.getArrayBufferAsync( output.value ) );

	} finally {

		kernel.dispose();

	}

}

function cases( name, inputs, outputOf, expected, tolerance = 1e-5 ) {

	rawComputeTest( name, {}, async ( { assert, renderer } ) => {

		const values = array( inputs.map( entry => vec4( ...entry ) ) );
		const actual = await runCases( renderer, inputs.length, index => outputOf( values.element( index ).toVar() ) );

		for ( let i = 0; i < inputs.length; i ++ ) {

			const output = Array.from( actual.subarray( i * 4, i * 4 + 4 ) );
			const close = expected[ i ].every( ( value, channel ) => Math.abs( value - output[ channel ] ) <= tolerance );
			assert.ok( close, `case ${ i + 1 }: expected [${ expected[ i ] }], got [${ output }]` );

		}

	} );

}

const rowsOf = ( values ) => array( Array.from( { length: values.length / 4 }, ( _, i ) => vec4( ...values.slice( i * 4, i * 4 + 4 ) ) ) );

function packedDepth( first, second ) {

	const bits = new Uint32Array( [ DataUtils.toHalfFloat( first ) | DataUtils.toHalfFloat( second ) << 16 ] );
	return new Float32Array( bits.buffer )[ 0 ];

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'SurfelGI', () => {

			const normal = vec3( 0, 0, 1 );

			cases( 'coverage is the product of radial, angular, and plane support', [
				[ 0, 0, 0, 1 ], [ 0.5, 0, 0, 1 ], [ 0, 0, 0.25, 1 ], [ 0, 0, - 0.25, 1 ],
				[ 0, 0, 0.5, 1 ], [ 1, 0, 0, 1 ], [ 0, 0, 0, - 1 ], [ 0, 0, 0, 0.5 ],
				[ 0, 0, 0, 0 ], [ 0.5, 0, 0.25, 0.5 ]
			], ( value ) => {

				const offset = value.xyz;
				const direction = vec3( value.w.mul( value.w ).oneMinus().sqrt(), 0, value.w );
				return vec4( weightOf( offset, offset.length(), direction, normal, float( 1 ) ), 0, 0, 0 );

			}, [[ 1 ], [ 9 / 16 ], [ 225 / 512 ], [ 225 / 512 ], [ 0 ], [ 0 ], [ 0 ], [ 1 / 16 ], [ 0 ], [ 121 / 8192 ]] );

			cases( 'spawn and recycle radius uses world distance even off-axis', [
				[ 0, 0, - 2, 1 ], [ 0, 0, - 6, 1 ], [ 3.6, 0, - 4.8, 1 ], [ 0, 0, - 100, 2 ], [ 0, 0, - 100, 0.25 ]
			], ( value ) => {

				const size = float( 0.04 );
				const camera = vec3( 7, - 11, 2 );
				return vec4(
					surfelRadius( value.xyz, vec3( 0 ), size, value.w ),
					surfelRadius( value.xyz.add( camera ), camera, size, value.w ), 0, 0
				);

			}, [[ 0.2, 0.2 ], [ 0.24, 0.24 ], [ 0.24, 0.24 ], [ 2, 2 ], [ 0.25, 0.25 ]] );

			cases( 'grid cells are half-open in each axis and cascades use cubic shells', [
				[ 1, - 2, 3, 1 ], [ 0.99, - 2, 3, 1 ], [ 8.99, - 2, 3, 1 ], [ 9, - 2, 3, 1 ],
				[ - 7, - 2, 3, 1 ], [ 1, 14, 3, 1 ], [ 1, - 2, - 29, 1 ], [ 65, - 2, 3, 1 ],
				[ - 63, - 2, 3, 1 ], [ 33, - 2, 3, 0 ], [ - 31, - 2, 3, 0 ], [ 8, 5, 10, 1 ]
			], ( value ) => {

				const grid = createSurfelGrid( 64, float( 0.25 ), vec3( 1, - 2, 3 ), bool( value.w ) );
				const level = grid.levelOf( value.xyz ).toVar();
				const cell = grid.cellOf( value.xyz, level ).toVar();
				return vec4( float( level ), float( cell.x ), float( cell.y.add( cell.z.mul( 64 ) ) ), float( grid.inGrid( cell ) ) );

			}, [
				[ 0, 32, 2080, 1 ], [ 0, 31, 2080, 1 ], [ 0, 63, 2080, 1 ], [ 1, 48, 2080, 1 ],
				[ 1, 16, 2080, 1 ], [ 2, 32, 2096, 1 ], [ 3, 32, 1056, 1 ], [ 3, 64, 2080, 0 ],
				[ 3, 0, 2080, 1 ], [ 2, 64, 2080, 0 ], [ 2, 0, 2080, 1 ], [ 0, 60, 3900, 1 ]
			] );

			cases( 'tight grid culling retains exact sphere and normal-slab boundaries', [
				[ 0, 0, 0, 1 ], [ 1.5, 0, 0, 1 ], [ 1.501, 0, 0, 1 ],
				[ 1.1, 1.1, 0, 1 ], [ 1.25, 1.25, 0, 1 ], [ 0, 0, 1, 1 ], [ 0, 0, 1.001, 1 ],
				[ - 1.1, - 1.1, - 0.65, 1 ], [ - 1.1, - 1.1, - 0.76, 1 ]
			], ( value ) => vec4(
				float( overlapsSurfelCell( value.xyz, normal, value.w, vec3( 0 ), float( 1 ) ) ),
				float( overlapsSurfelCell( value.xyz, normal, value.w, value.xyz, float( 1 ) ) ), 0, 0
			), [[ 1, 1 ], [ 1, 1 ], [ 0, 1 ], [ 1, 1 ], [ 0, 1 ], [ 1, 1 ], [ 0, 1 ], [ 1, 1 ], [ 1, 1 ]] );

			QUnit.test( 'screen spawn dispatch includes partial tiles in both dimensions', ( assert ) => {

				assert.strictEqual( getSurfelSpawnCount( 4095, 4097, 16 ), 65792, 'the last row adds 256 tiles despite the pixel area appearing to fit the old limit' );
				assert.strictEqual( getSurfelSpawnCount( 4096, 4096, 16 ), 65536, 'an exact 256 by 256 grid' );
				assert.strictEqual( getSurfelSpawnCount( 1920, 1080, 16 ), 8160, 'one partial row at a common viewport size' );
				assert.strictEqual( getSurfelSpawnCount( 13, 9, 4 ), 12, 'downsampled partial rows and columns' );
				assert.strictEqual( getSurfelSpawnCount( 1, 1, 16 ), 1, 'a sub-tile image still spawns once' );
				assert.strictEqual( getSurfelSpawnCount( 0, 0, 16 ), 0, 'an empty image spawns no work' );

			} );

			cases( 'spot cone is fully bright on-axis even for narrow hard cones', [
				[ Math.cos( 0.001 ), Math.cos( 0.001 ), 1, 0 ],
				[ 0.8, 0.8, 0.79, 0 ], [ 0.8, 0.8, 0.81, 0 ],
				[ 0.5, 0.75, 0.49, 0 ], [ 0.5, 0.75, 0.625, 0 ], [ 0.5, 0.75, 0.8, 0 ]
			], value => vec4( spotAttenuation( value.x, value.y, value.z ), 0, 0, 0 ), [[ 1 ], [ 0 ], [ 1 ], [ 0 ], [ 0.5 ], [ 1 ]] );

			cases( 'surfel tangent is unit length and perpendicular through axis changes', [
				[ 0, 1, 0, 0 ], [ 0, - 1, 0, 0 ], [ 1, 0, 0, 0 ], [ 0, 0, 1, 0 ],
				[ 0, 0.89, Math.sqrt( 1 - 0.89 ** 2 ), 0 ], [ 0, 0.91, Math.sqrt( 1 - 0.91 ** 2 ), 0 ]
			], ( value ) => {

				const tangent = tangentOf( value.xyz ).toVar();
				return vec4( tangent.dot( value.xyz ), tangent.length(), tangent.cross( value.xyz ).length(), 0 );

			}, Array.from( { length: 6 }, () => [ 0, 1, 1 ] ) );

			cases( 'depth bins represent equal cosine-weighted mass with a periodic azimuth', [
				[ 1, 0, 0, 0 ], [ Math.sqrt( 0.375 ), 0, Math.sqrt( 0.625 ), 0 ],
				[ 0, Math.sqrt( 0.625 ), Math.sqrt( 0.375 ), 0 ], [ - Math.sqrt( 0.875 ), 0, Math.sqrt( 0.125 ), 0 ],
				[ 0, - Math.sqrt( 0.125 ), Math.sqrt( 0.875 ), 0 ], [ Math.cos( - Math.PI / 8 ), Math.sin( - Math.PI / 8 ), 0, 0 ]
			], value => vec4( depthCoordinates( value.xyz, normal, vec3( 1, 0, 0 ) ), 0, 0 ),
			[[ 3.99999, 0 ], [ 1.5, 0 ], [ 2.5, 1 ], [ 3.5, 2 ], [ 0.5, 3 ], [ 3.99999, 3.75 ]] );

			rawComputeTest( 'guide packing preserves paired half floats and saturates bright bins', {}, async ( { assert, renderer } ) => {

				const actual = await runCases( renderer, 2, index => {

					const packed = packGuide( vec4( 0, 0.125, 1, 65504 ), vec4( 3, 13, 0.00390625, 100000 ) );
					return unpackGuide( packed, index.equal( 1 ) );

				} );
				assert.deepEqual( Array.from( actual ), [ 0, 0.125, 1, 65504, 3, 13, 0.00390625, 65504 ] );

			} );

			for ( const resolution of [ 4, 8 ] ) {

				for ( const mode of [ 'zero-guide fallback', 'uniform mixture', 'single bright bin' ] ) {

					rawComputeTest( `${ resolution }×${ resolution } guide: ${ mode } CDF, PDF and importance weights`, {}, async ( { assert, renderer } ) => {

						const bins = resolution ** 2, count = bins * 64;
						const rg = Array.from( { length: 64 }, ( _, i ) => mode === 'zero-guide fallback' ? 0 : mode === 'uniform mixture' ? 1 : Number( i === bins - 2 ) * 22 );
						const guide = rowsOf( rg );
						const actual = await runCases( renderer, count, index => vec4(
							guideSample( guide, uint( resolution ), float( 0.75 ), float( index ).add( 0.5 ).div( count ) ), 0
						) );

						const histogram = new Array( bins ).fill( 0 );
						let integral = 0, pdfError = 0, rangeError = 0;
						for ( let i = 0; i < count; i ++ ) {

							const bin = actual[ i * 4 ];
							const pdf = actual[ i * 4 + 1 ];
							const within = actual[ i * 4 + 2 ];
							histogram[ bin ] ++;
							const expectedPdf = mode === 'single bright bin' ? 0.25 + 0.75 * bins * ( bin === bins - 2 ? 1 : 0 ) : 1;
							pdfError = Math.max( pdfError, Math.abs( pdf - expectedPdf ) );
							rangeError += ! ( Number.isInteger( bin ) && bin >= 0 && bin < bins && within >= 0 && within < 1 );
							integral += ( bin + 1 ) / pdf;

						}

						const expectedCounts = rg.slice( 0, bins ).map( ( _, bin ) => mode === 'single bright bin' ? 16 + 0.75 * count * ( bin === bins - 2 ? 1 : 0 ) : 64 );
						assert.deepEqual( histogram, expectedCounts, 'stratified uniform samples invert the mixture CDF exactly' );
						assert.ok( pdfError < 1e-6, `density relative to the cosine distribution (error ${ pdfError })` );
						assert.strictEqual( rangeError, 0, 'every sample is within its bin' );
						assert.ok( Math.abs( integral / count - ( bins + 1 ) / 2 ) < 1e-5, 'importance weighting recovers the reference cosine average' );

					} );

				}

				rawComputeTest( `${ resolution }×${ resolution } guide reorientation rotates sectors and retains the back hemisphere`, {}, async ( { assert, renderer } ) => {

					const bins = resolution ** 2;
					const guide = rowsOf( Array.from( { length: 64 }, ( _, i ) => i + 1 ) );
					const quarterTurn = mat3( vec3( 0, 1, 0 ), vec3( - 1, 0, 0 ), vec3( 0, 0, 1 ) );
					const negateZ = mat3( vec3( - 1, 0, 0 ), vec3( 0, 1, 0 ), vec3( 0, 0, - 1 ) );
					const local = vec4( 101, 102, 103, 104 );
					const turn = await runCases( renderer, bins / 4, index => reorientGuide( index, local, guide, uint( resolution ), quarterTurn ) );
					const back = await runCases( renderer, bins / 4, index => reorientGuide( index, local, guide, uint( resolution ), negateZ ) );
					const expected = Array.from( { length: bins }, ( _, i ) => Math.floor( i / resolution ) * resolution + ( i + resolution / 4 ) % resolution + 1 );
					assert.deepEqual( Array.from( turn ), expected, 'rotation about the normal moves each bin by a quarter revolution' );
					assert.deepEqual( Array.from( back ), Array.from( { length: bins }, ( _, i ) => 101 + i % 4 ), 'no neighbor entry covers the receiving hemisphere when the normals oppose' );

				} );

			}

			cases( 'four depth moments recover known survival at three support depths', [
				[ 1, 1, 0.42, 1 ], [ 2, 1, 0.42, 1 ], [ 4, 1, 0.42, 1 ],
				[ 0.25, 0.25, 0.42, 1 ], [ 1, 0.25, 0.42, 1 ], [ 8, 4, 0.42, 1 ], [ 3, 1, 0.42, 0 ]
			], ( value ) => {

				// A discrete distribution with masses 0.2, 0.3, and 0.5 at depths 1, 2, and 4.
				const scale = value.y;
				const moments = vec4( 2.8, 9.4, 34.6, 133 ).mul( vec4( scale, scale.pow2(), scale.pow( 3 ), scale.pow( 4 ) ) );
				const singleDepth = vec4( 2, 4, 8, 16 );
				return vec4( momentVisibility( value.w.greaterThan( 0 ).select( moments, singleDepth ), value.x, value.z ), 0, 0, 0 );

			}, [[ 1 ], [ 0.8 ], [ 0.5 ], [ 1 ], [ 0.5 ], [ 0.8 ], [ 0.42 ]], 2e-4 );

			rawComputeTest( 'depth update learns a first observation, blends moments, and isolates one sector', {}, async ( { assert, renderer } ) => {

				const initial = vec4( packedDepth( 1, 1 ), 0, packedDepth( 2, 4 ), packedDepth( 3, 9 ) );
				const actual = await runCases( renderer, 2, index => {

					const learned = updateDepth( initial, uint( 1 ), vec2( 2, 4 ), float( 1 ) ).toVar();
					const blended = updateDepth( learned, uint( 1 ), vec2( 4, 16 ), float( 0.25 ) );
					const flags = vec4( float( hasDepth( initial, uint( 1 ) ) ), float( hasDepth( learned, uint( 1 ) ) ), 0, 0 );
					return index.equal( 0 ).select( blended, flags );

				} );

				assert.deepEqual( Array.from( actual ), [ packedDepth( 1, 1 ), packedDepth( 2.5, 7 ), packedDepth( 2, 4 ), packedDepth( 3, 9 ), 0, 1, 0, 0 ] );

			} );

			cases( 'depth filtering crosses the azimuth seam and ignores unobserved bins', [
				[ 0.5, 0, 2, 0 ], [ 0.5, 0, 2, 1 ], [ 0.5, 3.999999, 2, 1 ],
				[ 1.5, 0.5, 2.5, 1 ], [ 4 - 1e-5, 1.5, 100, 1 ], [ 0.5, 3.5, 2, 1 ],
				[ 0.5, 0.5, 0.98, 0 ], [ 0.5, 0.5, 2, 0 ]
			], ( value ) => {

				const depths = rowsOf( [
					packedDepth( 1, 1 ), 0, 0, packedDepth( 3, 9 ),
					packedDepth( 2, 4 ), 0, 0, 0,
					0, 0, 0, 0,
					0, 0, 0, 0
				] );
				const higher = rowsOf( new Array( 16 ).fill( 0 ) );
				return vec4( depthWeight( depths, higher, value.xy, value.z, bool( value.w ), bool( false ) ), 0, 0, 0 );

			}, [[ 0 ], [ 1 ], [ 1 ], [ 0 ], [ 1 ], [ 1 ], [ 1 ], [ 0 ]] );

			rawComputeTest( 'texture array hit sampling selects layers, flips Y, and blends across a padded repeat seam', {}, async ( { assert, renderer } ) => {

				// Logical rows are red/green then blue/yellow. The border wraps in X and clamps in Y.
				const colors = [[ 255, 0, 0 ], [ 0, 255, 0 ], [ 0, 0, 255 ], [ 255, 255, 0 ]];
				const edge = [ 1, 0, 1, 0 ];
				const bytes = new Uint8Array( 3 * 4 * 4 * 4 );

				for ( let y = 0; y < 4; y ++ ) {

					for ( let x = 0; x < 4; x ++ ) {

						const i = x + y * 4;
						const color = colors[ edge[ x ] + 2 * Number( y >= 2 ) ];
						bytes.set( [ ...color, 255 ], ( 16 + i ) * 4 );
						bytes.set( [ 255, 0, 255, 255 ], ( 32 + i ) * 4 );

					}

				}

				const maps = new DataArrayTexture( bytes, 4, 4, 3 );
				maps.minFilter = maps.magFilter = LinearFilter;
				maps.needsUpdate = true;
				const node = texture( maps );
				const coordinates = rowsOf( [
					0.25, 0.25, 0, 0, 0.25, 0.25, 19, 0, 0.75, 0.25, 19, 0,
					0.25, 0.25, 28, 0, 0, 0.25, 19, 0, 1, 0.25, 19, 0, 0.4, 0.4, 37, 0
				] );

				try {

					const actual = await runCases( renderer, 7, index => {

						const value = coordinates.element( index ).toVar();
						return vec4( sampleHitMap( node, sampler( node ), value.xy, value.z ), 0 );

					} );
					const expected = [
						1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0,
						0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0, 1, 0, 1, 0
					];
					assert.ok( actual.every( ( v, i ) => Math.abs( v - expected[ i ] ) <= 1 / 255 ), `actual: ${ Array.from( actual ) }` );

				} finally {

					maps.dispose();

				}

			} );

			cases( 'texture UV wrap agrees with clamp, repeat, and reflected tiles', [
				[ - 2.25, 0, 0, 0 ], [ - 1.25, 0, 0, 0 ], [ - 0.25, 0, 0, 0 ],
				[ 0, 0, 0, 0 ], [ 0.75, 0, 0, 0 ], [ 1, 0, 0, 0 ], [ 1.25, 0, 0, 0 ], [ 2.25, 0, 0, 0 ]
			], value => vec4( wrapHitUV( value.x, uint( 0 ) ), wrapHitUV( value.x, uint( 1 ) ), wrapHitUV( value.x, uint( 2 ) ), 0 ),
			[[ 0, 0.75, 0.25 ], [ 0, 0.75, 0.75 ], [ 0, 0.75, 0.25 ], [ 0, 0, 0 ], [ 0.75, 0.75, 0.75 ], [ 1, 0, 1 ], [ 1, 0.25, 0.75 ], [ 1, 0.25, 0.25 ]] );

		} );

	} );

} );
