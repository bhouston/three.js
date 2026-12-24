import { Fn, If, Loop, Return, atomicAdd, atomicLoad, atomicMax, atomicStore, atomicSub, float, getViewPosition, instanceIndex, int, ivec2, max, mix, select, storage, textureLoad, uint, unpackRGBToNormal, vec2, vec3, vec4 } from 'three/tsl';
import { DEPTH_ROWS, LIGHT } from './SurfelCache.js';
import { surfelRadius } from './SurfelMath.js';

export function createSurfelDispatchArgs( attribute, count ) {

	const args = storage( attribute, 'uint' );
	return Fn( () => args.element( 0 ).assign( count().add( 63 ).div( 64 ) ) )().compute( 1 ).setName( 'Surfel Dispatch Size' );

}

export function createSurfelRecycle( { geometry, lightRead, freeTop, capacity, release,
	frame, previousView, previousProjection, previousProjectionInverse, lowDepthTexture, coverageTexture, lowSize,
	surfelSize, cameraPosition, widthAt, levelOf, inMovedRegion, inCache, random, maxCoverage, maxAge = Infinity, onSeen = () => {} } ) {

	return Fn( () => {

		const surfel = geometry.element( instanceIndex.mul( 2 ) ).toVar();

		If( surfel.w.lessThanEqual( 0 ), () => Return() );

		const lastSeen = geometry.element( instanceIndex.mul( 2 ).add( 1 ) ).w.toVar();
		const view = previousView.mul( vec4( surfel.xyz, 1 ) ).toVar();
		const clip = previousProjection.mul( view ).toVar();
		const coordinate = vec2( clip.x, clip.y.negate() ).div( clip.w ).mul( 0.5 ).add( 0.5 ).toVar();
		const chance = float( 0 ).toVar();

		If( clip.w.greaterThan( 0 ).and( max( coordinate.x.sub( 0.5 ).abs(), coordinate.y.sub( 0.5 ).abs() ).lessThan( 0.5 ) ), () => {

			const texel = ivec2( coordinate.mul( lowSize ) ).toVar();
			const sceneZ = getViewPosition( coordinate, textureLoad( lowDepthTexture, texel ).r, previousProjectionInverse ).z;

			If( sceneZ.sub( view.z ).abs().lessThan( surfel.w.add( view.z.abs().mul( 0.02 ) ) ), () => {

				const young = lightRead.element( instanceIndex.mul( LIGHT ) ).w.lessThan( 64 );

				lastSeen.assign( frame );
				onSeen( instanceIndex );
				surfel.w.assign( mix( surfel.w, surfelRadius( surfel.xyz, cameraPosition, surfelSize, widthAt( levelOf( surfel.xyz ) ) ), 0.05 ) );
				chance.assign( select( textureLoad( coverageTexture, texel ).a.greaterThan( maxCoverage ), select( young, 0.1, 0.005 ), 0 ) );

			} );

		} );

		const used = float( atomicLoad( freeTop ) ).div( capacity ).oneMinus();

		chance.addAssign( select( frame.sub( lastSeen ).greaterThan( 120 ), used.smoothstep( 0.75, 1 ).mul( 0.02 ), 0 ) );

		const expired = maxAge === Infinity ? false : frame.sub( lastSeen ).greaterThan( maxAge );

		If( inMovedRegion( surfel.xyz, surfel.w ).or( inCache( surfel.xyz ).not() ).or( expired ).or( random( 1 ).lessThan( chance ) ), () => {

			release( instanceIndex );

		} ).Else( () => {

			geometry.element( instanceIndex.mul( 2 ) ).w.assign( surfel.w );
			geometry.element( instanceIndex.mul( 2 ).add( 1 ) ).w.assign( lastSeen );

		} );

	} )().computeKernel().setName( 'Surfel Recycle' );

}

export function createSurfelPool( { geometry, light, pool, freeTop, highWater, capacity, frame, guideRows, guideBase, guideSize, depthBase, depthBankSize, directionalBase = null } ) {

	// Pop and push happen in separate dispatches, so a reserved stack slot cannot be overwritten.
	const allocate = ( position, normal, radius, irradiance, rank = 0 ) => {

		const top = atomicSub( freeTop, int( 1 ) ).toVar();

		If( top.greaterThan( 0 ), () => {

			const index = uint( atomicLoad( pool.element( top.sub( 1 ) ) ) ).toVar();
			const id = index.mul( 2 ).toVar(), state = index.mul( LIGHT ).toVar();
			atomicMax( highWater, index.add( 1 ) );

			geometry.element( id ).assign( vec4( position, radius ) );
			geometry.element( id.add( 1 ) ).assign( vec4( normal, frame ) );
			light.element( state ).assign( irradiance );
			light.element( state.add( 1 ) ).assign( vec4( irradiance.rgb, 1 ) );

			light.element( state.add( 2 ) ).assign( vec4( 0 ) );
			light.element( state.add( 3 ) ).assign( vec4( 0 ) );
			light.element( state.add( 4 ) ).assign( vec4( irradiance.w, rank, 0, 0 ) );

			if ( directionalBase !== null ) {

				const sh = index.mul( 6 ).add( directionalBase );
				for ( let i = 0; i < 6; i ++ ) light.element( sh.add( i ) ).assign( vec4( 0 ) );

			}

			const guide = index.mul( guideRows ).add( guideBase ).toVar();

			for ( let i = 0; i < guideRows; i ++ ) {

				light.element( guide.add( i ) ).assign( vec4( 0 ) );
				light.element( guide.add( guideSize + i ) ).assign( vec4( 0 ) );

			}

			for ( let i = 0; i < DEPTH_ROWS; i ++ ) {

				const row = index.mul( DEPTH_ROWS ).add( depthBase + i );
				light.element( row ).assign( vec4( 0 ) );
				light.element( row.add( depthBankSize ) ).assign( vec4( 0 ) );

			}

		} ).Else( () => {

			atomicAdd( freeTop, int( 1 ) );

		} );

	};

	const release = ( index ) => {

		geometry.element( index.mul( 2 ) ).assign( vec4( 0 ) );
		atomicStore( pool.element( atomicAdd( freeTop, int( 1 ) ) ), int( index ) );

	};

	const reset = Fn( () => {

		geometry.element( instanceIndex.mul( 2 ) ).assign( vec4( 0 ) );
		atomicStore( pool.element( instanceIndex ), int( instanceIndex ) );
		If( instanceIndex.equal( 0 ), () => {

			atomicStore( freeTop, int( capacity ) );
			atomicStore( highWater, uint( 0 ) );

		} );

	} )().compute( capacity ).setName( 'Surfel Reset' );

	return { allocate, release, reset };

}

export function createSurfelScreenSpawn( { tileSize, lowSize, lowDepthTexture, lowNormalTexture, coverageTexture, previousWorld,
	previousProjectionInverse, inCache, inMovedRegion, random, allocate, cameraPosition, surfelSize, widthAt, levelOf,
	spawnCoverage, spawnChance } ) {

	return Fn( () => {

		const tiles = ivec2( lowSize ).add( tileSize ).sub( 1 ).div( tileSize ).toVar();
		const tile = ivec2( int( instanceIndex ).mod( tiles.x ), int( instanceIndex ).div( tiles.x ) ).toVar();

		If( tile.y.greaterThanEqual( tiles.y ).or( random( 2 ).greaterThan( spawnChance ) ), () => Return() );

		const best = ivec2( - 1 ).toVar(), coverage = float( spawnCoverage ).toVar();
		const position = vec3( 0 ).toVar();

		Loop( { start: int( 0 ), end: tileSize.mul( tileSize ), type: 'int', condition: '<' }, ( { i } ) => {

			const texel = tile.mul( tileSize ).add( ivec2( i.mod( tileSize ), i.div( tileSize ) ) ).toVar();

			If( texel.x.lessThan( int( lowSize.x ) ).and( texel.y.lessThan( int( lowSize.y ) ) ), () => {

				const depth = textureLoad( lowDepthTexture, texel ).r.toVar();
				const texelCoverage = textureLoad( coverageTexture, texel ).a.toVar();

				If( depth.lessThan( 1 ).and( texelCoverage.lessThan( coverage ) ), () => {

					const coordinate = vec2( texel ).add( 0.5 ).div( lowSize );
					const candidate = previousWorld.mul( vec4( getViewPosition( coordinate, depth, previousProjectionInverse ), 1 ) ).xyz.toVar();

					// The previous frame can still cover a moved surface or a position outside the current grid.
					If( inCache( candidate ).and( inMovedRegion( candidate, float( 0 ) ).not() ), () => {

						best.assign( texel );
						coverage.assign( texelCoverage );
						position.assign( candidate );

					} );

				} );

			} );

		} );

		If( best.x.lessThan( 0 ), () => Return() );

		const normal = unpackRGBToNormal( textureLoad( lowNormalTexture, best ).rgb ).normalize();
		const gathered = textureLoad( coverageTexture, best ).toVar();

		allocate( position, normal, surfelRadius( position, cameraPosition, surfelSize, widthAt( levelOf( position ) ) ), vec4( gathered.rgb, select( gathered.a.greaterThan( 0.25 ), 4, 0 ) ) );

	} )().compute( 1 ).setName( 'Surfel Spawn' );

}

export function createSurfelHitSpawn( { hitCount, hitBase, light, allocate, widthAt, levelOf, rank = 0 } ) {

	return Fn( () => {

		If( instanceIndex.greaterThanEqual( uint( atomicLoad( hitCount ) ) ), () => Return() );

		const hit = instanceIndex.mul( 2 ).add( hitBase ).toVar();

		const position = light.element( hit ).xyz.toVar();
		allocate( position, light.element( hit.add( 1 ) ).xyz, widthAt( levelOf( position ) ), vec4( 0 ), rank );

	} )().computeKernel().setName( 'Surfel Spawn Hits' );

}
