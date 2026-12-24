import { Fn, If, Loop, atomicAdd, atomicExchange, atomicLoad, atomicStore, dot, float, instanceIndex, int, ivec3, mix, select, uint, vec2, vec3, vec4 } from 'three/tsl';

// Rotate before octahedral encoding so the common axis-aligned surface normals do
// not sit on bin boundaries. The basis is orthonormal and fixed in world space.
export const normalBin = ( normal ) => {

	const rotated = vec3(
		normal.x.mul( 0.788675 ).sub( normal.y.mul( 0.211325 ) ).add( normal.z.mul( 0.57735 ) ),
		normal.x.mul( 0.211325 ).sub( normal.y.mul( 0.788675 ) ).sub( normal.z.mul( 0.57735 ) ),
		normal.x.mul( 0.57735 ).add( normal.y.mul( 0.57735 ) ).sub( normal.z.mul( 0.57735 ) )
	).toVar();
	const oct = rotated.xy.div( rotated.abs().x.add( rotated.abs().y ).add( rotated.abs().z ).max( 1e-6 ) ).toVar();
	If( rotated.z.lessThan( 0 ), () => {

		const folded = vec2( float( 1 ).sub( oct.y.abs() ), float( 1 ).sub( oct.x.abs() ) );
		oct.assign( folded.mul( select( oct.greaterThanEqual( vec2( 0 ) ), vec2( 1 ), vec2( - 1 ) ) ) );

	} );
	const bin = oct.mul( 0.5 ).add( 0.5 ).mul( 4 ).floor().clamp( 0, 3 );
	return uint( bin.x ).add( uint( bin.y ).mul( 4 ) );

};

// A compact list per spatial cell keeps the existing tracer's grid layout. Unlike
// a surfel grid, each patch is indexed only at its position, not over its radius.
export function createSurfaceGridPasses( { grid, geometryRead, hitCount, coordinates, size, levels, listSize } ) {

	const { cellOf, cellIndex, inGrid, levelOf } = coordinates;
	const cells = size ** 3 * levels, listBase = cells * 2, cursor = listBase + listSize;
	const eachCell = ( callback ) => {

		const patch = geometryRead.element( instanceIndex.mul( 2 ) ).toVar();
		If( patch.w.greaterThan( 0 ), () => {

			const level = levelOf( patch.xyz ).toVar(), cell = cellOf( patch.xyz, level ).toVar();
			If( inGrid( cell ), () => callback( cellIndex( cell, level ).toVar() ) );

		} );

	};

	const clearGrid = Fn( () => {

		atomicStore( grid.element( instanceIndex.mul( 2 ).add( 1 ) ), uint( 0 ) );
		If( instanceIndex.equal( 0 ), () => {

			atomicStore( grid.element( uint( cursor ) ), uint( 0 ) );
			atomicStore( hitCount, int( 0 ) );

		} );

	} )().compute( cells ).setName( 'Surface Grid Clear' );
	const countGrid = Fn( () => eachCell( ( cell ) => atomicAdd( grid.element( cell.add( 1 ) ), uint( 1 ) ) ) )().computeKernel().setName( 'Surface Grid Count' );
	const allocateGrid = Fn( () => {

		const cell = instanceIndex.mul( 2 );
		const count = atomicExchange( grid.element( cell.add( 1 ) ), uint( 0 ) );
		atomicStore( grid.element( cell ), atomicAdd( grid.element( uint( cursor ) ), count ) );

	} )().compute( cells ).setName( 'Surface Grid Allocate' );
	const scatterGrid = Fn( () => eachCell( ( cell ) => {

		const slot = atomicLoad( grid.element( cell ) ).add( atomicAdd( grid.element( cell.add( 1 ) ), uint( 1 ) ) ).toVar();
		If( slot.lessThan( uint( listSize ) ), () => {

			atomicStore( grid.element( slot.add( listBase ) ), instanceIndex );

		} );

	} ) )().computeKernel().setName( 'Surface Grid Scatter' );
	return { clearGrid, countGrid, allocateGrid, scatterGrid };

}

// The list can contain concurrent candidates for the same cell. Average them,
// but only when their geometric normals quantize to the same direction bin and
// their positions lie near the same plane. This avoids sharing light across parallel walls.
export function createSurfaceGather( { gridRead, coordinates, listSize, listBase, directionalBase = null } ) {

	const { levelOf, cellOf, inGrid, cellIndex, widthAt } = coordinates;
	return ( geometry, light, depthBank, slot = 0, confidenceOf = ( frames ) => frames.div( 32 ).clamp( 0.02, 1 ) ) => Fn( ( [ position, normal, shown, shadingNormal ] ) => {

		const result = vec4( 0 ).toVar(), coverage = float( 0 ).toVar();
		const level = levelOf( position ).toVar(), cell = cellOf( position, level ).toVar();
		const bin = normalBin( normal ).toVar();
		If( inGrid( cell ), () => {

			const index = cellIndex( cell, level ).toVar(), start = gridRead.element( index ).toVar();
			const end = start.add( gridRead.element( index.add( 1 ) ) ).min( uint( listSize ) );
			Loop( { start, end, type: 'uint', condition: '<' }, ( { i } ) => {

				const patch = gridRead.element( i.add( listBase ) ).toVar();
				const patchPosition = geometry.element( patch.mul( 2 ) ).toVar();
				const patchNormal = geometry.element( patch.mul( 2 ).add( 1 ) ).xyz;
				const planeDistance = dot( patchPosition.xyz.sub( position ), normal ).abs();
				If( patchPosition.w.greaterThan( 0 ).and( normalBin( patchNormal ).equal( bin ) ).and( planeDistance.lessThan( widthAt( level ).mul( 0.1 ) ) ), () => {

					const irradiance = light.element( patch.mul( 5 ).add( slot ) ).toVar();
					const confidence = confidenceOf( irradiance.w );
					result.addAssign( vec4( irradiance.rgb.mul( confidence ), confidence ) );
					coverage.addAssign( 1 );

				} );

			} );

		} );
		// Reconstruct only the displayed image across cell boundaries. Keep coverage
		// cell-local so interpolation does not suppress new patch allocation.
		if ( shown !== undefined ) {

			const width = widthAt( level ).toVar();
			Loop( { start: int( - 1 ), end: int( 2 ), type: 'int', condition: '<', name: 'z' }, ( { z } ) => {

				Loop( { start: int( - 1 ), end: int( 2 ), type: 'int', condition: '<', name: 'y' }, ( { y } ) => {

					Loop( { start: int( - 1 ), end: int( 2 ), type: 'int', condition: '<', name: 'x' }, ( { x } ) => {

						const neighbor = cell.add( ivec3( x, y, z ) ).toVar();
						If( inGrid( neighbor ), () => {

							const index = cellIndex( neighbor, level ).toVar(), start = gridRead.element( index ).toVar();
							const end = start.add( gridRead.element( index.add( 1 ) ) ).min( uint( listSize ) );
							Loop( { start, end, type: 'uint', condition: '<' }, ( { i } ) => {

								const patch = gridRead.element( i.add( listBase ) ).toVar();
								const patchPosition = geometry.element( patch.mul( 2 ) ).toVar();
								const patchNormal = geometry.element( patch.mul( 2 ).add( 1 ) ).xyz;
								const offset = patchPosition.xyz.sub( position ).toVar();
								const planeDistance = dot( offset, normal ).abs();
								const distanceWeight = float( 1 ).sub( offset.length().div( width.mul( 2 ) ) ).max( 0 ).toVar();
								const normalWeight = dot( normal, patchNormal ).smoothstep( 0.9, 1 );
								If( patchPosition.w.greaterThan( 0 ).and( planeDistance.lessThan( width.mul( 0.1 ) ) ).and( distanceWeight.greaterThan( 0 ) ), () => {

									const irradiance = light.element( patch.mul( 5 ).add( slot ) ).toVar();
									const weight = distanceWeight.mul( distanceWeight ).mul( normalWeight ).mul( irradiance.w.smoothstep( 4, 32 ) );
									if ( directionalBase !== null && shadingNormal !== undefined ) {

										const sh = patch.mul( 6 ).add( directionalBase );
										const basis = vec4( Math.PI * 0.28209479177387814, shadingNormal.mul( 2 * Math.PI / 3 * 0.4886025119029199 ) );
										const reference = vec4( Math.PI * 0.28209479177387814, patchNormal.mul( 2 * Math.PI / 3 * 0.4886025119029199 ) );
										const directional = vec3( dot( light.element( sh ), basis ), dot( light.element( sh.add( 1 ) ), basis ), dot( light.element( sh.add( 2 ) ), basis ) ).max( 0 );
										const anchor = vec3( dot( light.element( sh ), reference ), dot( light.element( sh.add( 1 ) ), reference ), dot( light.element( sh.add( 2 ) ), reference ) ).max( 1e-4 );
										// Anchor to the robust scalar history; bound the noisy first-order correction.
										const confidence = light.element( patch.mul( 5 ).add( 4 ) ).z.smoothstep( 0, 8 );
										const ratio = mix( vec3( 1 ), directional.div( anchor ).clamp( 0.5, 2 ), confidence );
										shown.addAssign( vec4( irradiance.rgb.mul( ratio ), 1 ).mul( weight ) );

									} else {

										shown.addAssign( vec4( irradiance.rgb, 1 ).mul( weight ) );

									}

								} );

							} );

						} );

					} );

				} );

			} );

		}

		return vec4( result.rgb.div( result.a.max( 1e-4 ) ), coverage );

	} );

}

// Resolve simultaneous screen allocations before tracing. All candidates in a
// cell/bin and plane select the lowest compatible index; releasing losers returns slots to
// the pool. The grid is rebuilt next frame and gather ignores released slots.
export function createSurfaceDeduplicate( { gridRead, geometry, coordinates, listSize, listBase, release, losers } ) {

	const { levelOf, cellOf, inGrid, cellIndex, widthAt } = coordinates;
	const selectLosers = Fn( () => {

		losers.element( instanceIndex ).assign( uint( 0 ) );
		const patch = geometry.element( instanceIndex.mul( 2 ) ).toVar();
		If( patch.w.greaterThan( 0 ), () => {

			const normal = geometry.element( instanceIndex.mul( 2 ).add( 1 ) ).xyz;
			const bin = normalBin( normal ).toVar();
			const level = levelOf( patch.xyz ).toVar(), cell = cellOf( patch.xyz, level ).toVar();
			If( inGrid( cell ), () => {

				const index = cellIndex( cell, level ).toVar(), start = gridRead.element( index ).toVar();
				const end = start.add( gridRead.element( index.add( 1 ) ) ).min( uint( listSize ) );
				const winner = instanceIndex.toVar();
				Loop( { start, end, type: 'uint', condition: '<' }, ( { i } ) => {

					const other = gridRead.element( i.add( listBase ) ).toVar();
					const otherPosition = geometry.element( other.mul( 2 ) ).xyz;
					const otherNormal = geometry.element( other.mul( 2 ).add( 1 ) ).xyz;
					const planeDistance = dot( otherPosition.sub( patch.xyz ), normal ).abs();
					If( normalBin( otherNormal ).equal( bin ).and( planeDistance.lessThan( widthAt( level ).mul( 0.1 ) ) ), () => winner.assign( winner.min( other ) ) );

				} );
				If( winner.notEqual( instanceIndex ), () => losers.element( instanceIndex ).assign( uint( 1 ) ) );

			} );

		} );

	} )().computeKernel().setName( 'Surface Select Duplicates' );

	const releaseLosers = Fn( () => {

		If( losers.element( instanceIndex ).equal( 1 ), () => release( instanceIndex ) );

	} )().computeKernel().setName( 'Surface Release Duplicates' );

	return { selectLosers, releaseLosers };

}

