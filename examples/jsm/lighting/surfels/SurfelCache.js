import { Break, Fn, If, Loop, Return, all, array, atomicAdd, atomicExchange, atomicLoad, atomicStore, bool, float, instanceIndex, int, ivec3, mix, select, uint, vec3, vec4 } from 'three/tsl';
import { depthCoordinates, depthWeight, luminance, overlapsSurfelCell, tangentOf, weightOf } from './SurfelMath.js';

const FADE_START = 4, FADE_END = 32;
export const LIGHT = 5, DEPTH_BINS = 4, DEPTH_ROWS = DEPTH_BINS * 2, RAY_BIAS = 0.02;

export function createSurfelGridPasses( { grid, gridCenter, cascades, tightGrid, geometryRead, hitCount, coordinates, size, levels, listSize } ) {

	const { maxAxis, widthAt, cellOf, cellIndex } = coordinates;
	const cells = size ** 3 * levels;
	const listBase = cells * 2;
	const cursor = listBase + listSize;

	// Rebuild cell lists from the surfels whose spheres meet each cascade's shell.
	// The inner cascade spans eight units on each side. Adjacent lists overlap
	// wherever a surfel straddles a boundary, so either lookup can find it.

	const eachCell = ( callback ) => {

		const surfel = geometryRead.element( instanceIndex.mul( 2 ) ).toVar();

		If( surfel.w.greaterThan( 0 ), () => {

			const relative = surfel.xyz.sub( gridCenter ).abs().toVar();
			const normal = geometryRead.element( instanceIndex.mul( 2 ).add( 1 ) ).xyz;
			const near = maxAxis( relative.sub( surfel.w ) ), far = maxAxis( relative.add( surfel.w ) );
			Loop( { start: uint( 0 ), end: uint( levels ), type: 'uint', name: 'level', condition: '<' }, ( { level } ) => {

				const width = widthAt( level );
				const extent = width.mul( size / 2 );
				// With cascades disabled the middle grid provides uniform coverage.
				If( select( cascades, near.lessThanEqual( extent ).and( level.equal( 0 ).or( far.greaterThanEqual( extent.mul( 0.5 ) ) ) ), level.equal( 2 ) ), () => {

					const low = cellOf( surfel.xyz.sub( surfel.w ), level ).max( ivec3( 0 ) ).toVar();
					const high = cellOf( surfel.xyz.add( surfel.w ), level ).min( ivec3( size - 1 ) ).toVar();

					Loop( { start: low.z, end: high.z, type: 'int', condition: '<=' }, { start: low.y, end: high.y, type: 'int', condition: '<=' }, { start: low.x, end: high.x, type: 'int', condition: '<=' }, ( { i, j, k } ) => {

						const cell = ivec3( k, j, i ).toVar();
						const center = vec3( cell ).sub( size / 2 - 0.5 ).mul( width ).add( gridCenter );
						// Reject by sphere distance or by separation from the gather's normal slab.
						const overlap = overlapsSurfelCell( surfel.xyz, normal, surfel.w, center, width );

						If( tightGrid.not().or( overlap ), () => callback( cellIndex( cell, level ).toVar() ) );

					} );

				} );

			} );

		} );

	};

	const clearGrid = Fn( () => {

		atomicStore( grid.element( instanceIndex.mul( 2 ).add( 1 ) ), uint( 0 ) );

		If( instanceIndex.equal( uint( 0 ) ), () => {

			atomicStore( grid.element( uint( cursor ) ), uint( 0 ) );
			atomicStore( hitCount, int( 0 ) );

		} );

	} )().compute( cells ).setName( 'Surfel Grid Clear' );

	const countGrid = Fn( () => {

		eachCell( ( cell ) => atomicAdd( grid.element( cell.add( 1 ) ), uint( 1 ) ) );

	} )().computeKernel().setName( 'Surfel Grid Count' );

	// The lists are handed out in any order, which needs no prefix sum. The count is zeroed and
	// counted up again as the cursor of the scatter

	const allocateGrid = Fn( () => {

		const cell = instanceIndex.mul( 2 );
		const count = atomicExchange( grid.element( cell.add( 1 ) ), uint( 0 ) );

		atomicStore( grid.element( cell ), atomicAdd( grid.element( uint( cursor ) ), count ) );

	} )().compute( cells ).setName( 'Surfel Grid Allocate' );

	const scatterGrid = Fn( () => {

		eachCell( ( cell ) => {

			const slot = atomicLoad( grid.element( cell ) ).add( atomicAdd( grid.element( cell.add( 1 ) ), uint( 1 ) ) ).toVar();

			If( slot.lessThan( uint( listSize ) ), () => {

				atomicStore( grid.element( slot.add( listBase ) ), instanceIndex );

			} );

		} );

	} )().computeKernel().setName( 'Surfel Grid Scatter' );

	return { clearGrid, countGrid, allocateGrid, scatterGrid };

}

export function createSurfelGather( { gridRead, coordinates, listSize, listBase, useVisibility, filterDepth, fourMoments } ) {

	const { levelOf, cellOf, inGrid, cellIndex } = coordinates;

	// Gather: the weighted mean of the light of the surfels of the cell of a point, with the sum of the
	// weights, the coverage, in alpha. A surfel fades out towards its radius, away from its plane
	// and with the angle between the normals

	// The irradiance is normalized, and a surfel counts for less until it has averaged 32 frames. The
	// samples of a frame are gathered the same way, by their rays

	return ( geometry, light, depthBank, slot = 0, confidenceOf = ( frames ) => frames.div( 32 ).clamp( 0.02, 1 ) ) => Fn( ( [ position, normal, shown ] ) => {

		const result = vec4( 0 ).toVar(), coverage = float( 0 ).toVar();
		const level = levelOf( position ).toVar(), cell = cellOf( position, level ).toVar();

		If( inGrid( cell ), () => {

			const index = cellIndex( cell, level ).toVar();
			const start = gridRead.element( index ).toVar();
			const end = start.add( gridRead.element( index.add( 1 ) ) ).min( uint( listSize ) );

			Loop( { start, end, type: 'uint', condition: '<' }, ( { i } ) => {

				const index = gridRead.element( i.add( listBase ) ).toVar(), id = index.mul( 2 ).toVar();
				const surfel = geometry.element( id ).toVar();
				const offset = position.sub( surfel.xyz ).toVar();
				const distance = offset.length().div( surfel.w ).toVar();

				If( distance.lessThan( 1 ), () => {

					const surfelNormal = geometry.element( id.add( 1 ) ).xyz.toVar();
					const weight = weightOf( offset, distance, normal, surfelNormal, surfel.w ).toVar();

					If( useVisibility.and( weight.greaterThan( 0 ) ), () => {

						const fromOrigin = offset.sub( surfelNormal.mul( RAY_BIAS ) ).toVar();
						const range = fromOrigin.length().max( 1e-5 ).toVar();
						const coordinate = depthCoordinates( fromOrigin.div( range ), surfelNormal, tangentOf( surfelNormal ) ).toVar();
						const start = index.mul( DEPTH_ROWS ).add( depthBank ).toVar();
						const rows = array( Array.from( { length: DEPTH_BINS }, ( _, row ) => light.element( start.add( row ) ) ) );
						const higher = array( 'vec4', DEPTH_BINS ).toVar();
						If( fourMoments, () => {

							for ( let i = 0; i < DEPTH_BINS; i ++ ) higher.element( uint( i ) ).assign( light.element( start.add( DEPTH_BINS + i ) ) );

						} );
						weight.mulAssign( depthWeight( rows, higher, coordinate, range.sub( 0.01 ), filterDepth, fourMoments ) );

					} );

					const irradiance = light.element( index.mul( LIGHT ).add( slot ) );
					const confidence = weight.mul( confidenceOf( irradiance.w ) );

					result.addAssign( vec4( irradiance.rgb.mul( confidence ), confidence ) );
					coverage.addAssign( weight );

					// what is shown fades a surfel in over its first frames, the simulation does not

					if ( shown !== undefined ) shown.addAssign( vec4( irradiance.rgb, 1 ).mul( weight.mul( irradiance.w.smoothstep( FADE_START, FADE_END ) ) ) );

				} );

			} );

		} );

		return vec4( result.rgb.div( result.a.max( 1e-4 ) ), coverage );

	} );

}

export function createSurfelRegionTest( movedBounds, regionCount ) {

	return Fn( ( [ point, radius ] ) => {

		const hit = bool( false ).toVar();

		Loop( { start: uint( 0 ), end: regionCount, type: 'uint', condition: '<' }, ( { i } ) => {

			const low = movedBounds.element( i.mul( 2 ) ).xyz.sub( radius );
			const high = movedBounds.element( i.mul( 2 ).add( 1 ) ).xyz.add( radius );

			If( all( point.greaterThanEqual( low ) ).and( all( point.lessThanEqual( high ) ) ), () => {

				hit.assign( true );
				Break();

			} );

		} );

		return hit;

	} );

}

export function createSurfelAccumulation( { light, geometryRead, gatherSamples, boostFrames, boostShare, averageFrames, maxFrames, maxHistoryRays, rayWeightedHistory, motionRecovery, clampSamples, directionalBase = null } ) {

	return Fn( () => {

		const state = instanceIndex.mul( LIGHT ).toVar();
		const own = light.element( state.add( 3 ) ).toVar();
		const surfel = geometryRead.element( instanceIndex.mul( 2 ) ).toVar();

		If( surfel.w.lessThanEqual( 0 ).or( own.w.lessThanEqual( 0 ) ), () => Return() );

		const mean = light.element( state ).toVar(), short = light.element( state.add( 1 ) ).toVar(), spread = light.element( state.add( 2 ) ).toVar();
		const count = mean.w;
		const history = light.element( state.add( 4 ) ).toVar();
		const historyRays = history.x.add( own.w ).toVar();
		const warmBlend = select( rayWeightedHistory, own.w.div( historyRays ), count.add( 1 ).reciprocal() );
		const warmingUp = count.lessThan( averageFrames );
		const warmUp = select( warmingUp, warmBlend, 0 ).toVar();
		const shortBlend = select( rayWeightedHistory, own.w.div( - 12.5 ).exp().oneMinus().clamp( 0.01, 0.10 ), 0.08 );
		light.element( state.add( 4 ) ).assign( vec4( historyRays.min( maxHistoryRays ), history.y, directionalBase !== null ? history.z.add( 1 ) : history.z, 0 ) );
		const normal = geometryRead.element( instanceIndex.mul( 2 ).add( 1 ) ).xyz.toVar();
		const sample = own.rgb.toVar();

		If( count.lessThan( boostFrames ), () => {

			sample.assign( mix( sample, gatherSamples( surfel.xyz, normal ).rgb, boostShare ) );

		} );

		If( clampSamples.and( count.greaterThanEqual( 16 ) ).and( motionRecovery.not() ), () => {

			sample.assign( sample.min( short.rgb.add( spread.rgb.max( 1e-5 ).sqrt().mul( 8 ) ).add( 0.1 ) ) );

		} );

		const delta = sample.sub( short.rgb ).toVar();
		const shortMean = mix( short.rgb, sample, warmUp.max( shortBlend ) ).toVar();
		const variance = mix( spread.rgb, delta.mul( sample.sub( shortMean ) ), warmUp.max( shortBlend.mul( 0.5 ) ) ).toVar();
		const deviation = variance.max( 1e-5 ).sqrt().toVar();
		const difference = luminance( mean.rgb.sub( shortMean ).abs().div( deviation ) ).toVar();
		const inconsistency = mix( spread.w, difference, 0.08 ).toVar();
		const reduction = luminance( shortMean.div( deviation ) ).mul( 0.5 ).clamp( 1 / 32, 1 );
		const catchUp = difference.mul( inconsistency.sub( 0.2 ).max( 0.02 ) ).smoothstep( 0, 1 ).clamp( 1 / 256, 1 ).mul( short.w );

		// Preserve the warm-up average unless explicit motion recovery needs a faster response.
		const meanBlend = select( warmingUp, warmBlend, catchUp ).max( select( motionRecovery, 1 / 16, 0 ) ).saturate();
		if ( directionalBase !== null ) {

			const sh = instanceIndex.mul( 6 ).add( directionalBase );
			const blend = select( history.z.lessThan( 1 ), 1, meanBlend );
			for ( let i = 0; i < 3; i ++ ) {

				light.element( sh.add( i ) ).assign( mix( light.element( sh.add( i ) ), light.element( sh.add( i + 3 ) ), blend ) );

			}

		}

		light.element( state ).assign( vec4( mix( mean.rgb, sample, meanBlend ), count.add( 1 ).min( maxFrames ) ) );
		light.element( state.add( 1 ) ).assign( vec4( shortMean, mix( short.w, reduction, 0.1 ) ) );
		light.element( state.add( 2 ) ).assign( vec4( variance, inconsistency ) );

	} )().computeKernel().setName( 'Surfel Accumulate' );

}
