import { Break, Fn, If, Loop, bool, cos, dot, float, getViewPosition, int, ivec2, mix, select, sin, textureLoad, textureSize, uint, vec2, vec3, vec4 } from 'three/tsl';

const SH_CONSTANT = 1 / Math.sqrt( 4 * Math.PI );
const SH_LINEAR = Math.sqrt( 3 / ( 4 * Math.PI ) );

// A uniform hemisphere uses z = cos(theta) as its polar coordinate.
export function getPanelProbeDirection( normal, tangent, bitangent, index, polarJitter, azimuthJitter, strata ) {

	const z = polarJitter.add( index.mod( strata ) ).div( strata );
	const angle = azimuthJitter.add( index.div( strata ) ).mul( Math.PI * 2 / strata );
	const radius = z.mul( z ).oneMinus().sqrt();
	return tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( radius ).add( normal.mul( z ) ).normalize();

}

export function getPanelCosineDirection( normal, tangent, bitangent, u, angle ) {

	return tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( u.sqrt() ).add( normal.mul( u.oneMinus().sqrt() ) ).normalize();

}

export function getPanelOutgoingRadiance( albedo, irradiance, emission ) {

	return albedo.mul( irradiance ).div( Math.PI ).add( emission );

}

export function getPanelProbeBasis( direction ) {

	return vec4( SH_CONSTANT, direction.mul( SH_LINEAR ) );

}

export function getPanelIrradianceBasis( normal ) {

	// The zeroth and first cosine-kernel eigenvalues are pi and 2 pi / 3.
	return vec4( Math.PI * SH_CONSTANT, normal.mul( Math.PI * 2 / 3 * SH_LINEAR ) );

}

export function getPanelAtlasNeighbor( texel, x, y, width, height ) {

	const index = int( texel );
	const coordinate = x !== 0 ? index.mod( width ).add( x ) : index.div( width ).add( y );
	const limit = x !== 0 ? width : height;
	const inBounds = coordinate.greaterThanEqual( 0 ).and( coordinate.lessThan( limit ) );
	return select( inBounds, index.add( x + y * width ), int( - 1 ) );

}

export function getPanelSpotAttenuation( cosine, outer, inner ) {

	// A hard cone has no transition band. Equal f32 edges are invalid for smoothstep.
	return Math.fround( outer ) === Math.fround( inner )
		? float( cosine.greaterThanEqual( outer ) )
		: cosine.smoothstep( outer, inner );

}

export function getPanelWorldPosition( coordinate, distance, cameraPosition, cameraWorld, projectionInverse ) {

	return cameraPosition.add( cameraWorld.mul( vec4( getViewPosition( coordinate, 0.5, projectionInverse ).normalize(), 0 ) ).xyz.mul( distance ) );

}

export function isPanelPlaceValid( place ) {

	return place.w.greaterThan( 0 ).and( place.x.greaterThanEqual( 0 ) );

}

export function createPanelScreenTrace( screenLookupTexture, cameraView, projection, cameraPosition, worldPosition, surfaceNormal ) {

	return Fn( ( [ origin, direction ] ) => {

		const dimensions = textureSize( screenLookupTexture ).toVar();
		const hit = vec3( 0 ).toVar();
		const inFront = bool( false ).toVar();

		Loop( 9, ( { i } ) => {

			const distance = float( i.add( 1 ) ).pow2().mul( 0.025 ).toVar();
			const point = origin.add( direction.mul( distance ) ).toVar();
			const clip = projection.mul( cameraView.mul( vec4( point, 1 ) ) ).toVar();

			If( clip.w.lessThanEqual( 0 ), () => Break() );

			const coordinate = clip.xy.div( clip.w ).mul( vec2( 0.5, - 0.5 ) ).add( 0.5 ).toVar();

			If( coordinate.x.lessThan( 0 ).or( coordinate.y.lessThan( 0 ) ).or( coordinate.x.greaterThanEqual( 1 ) ).or( coordinate.y.greaterThanEqual( 1 ) ), () => Break() );

			const pixel = ivec2( coordinate.mul( vec2( dimensions ) ) ).toVar();
			const place = textureLoad( screenLookupTexture, pixel ).toVar();

			If( isPanelPlaceValid( place ), () => {

				const depthDelta = point.distance( cameraPosition ).sub( place.w ).toVar();

				If( inFront.and( depthDelta.greaterThanEqual( 0 ) ), () => {

					const surfacePoint = worldPosition( vec2( pixel ).add( 0.5 ).div( vec2( dimensions ) ), place.w ).toVar();
					const offset = surfacePoint.sub( origin ).toVar();
					const along = dot( offset, direction ).toVar();
					const tolerance = place.w.mul( 0.001 ).add( 0.02 ).toVar();

					If( depthDelta.lessThan( tolerance.add( 0.05 ) ).and( along.greaterThan( 0.05 ) )
						.and( offset.sub( direction.mul( along ) ).length().lessThan( tolerance ) )
						.and( dot( surfaceNormal( place ), direction ).lessThan( - 0.1 ) ), () => {

						hit.assign( vec3( place.xy, along ) );

					} );

					Break();

				} );

				inFront.assign( depthDelta.lessThan( 0 ) );

			} ).Else( () => {

				inFront.assign( false );

			} );

		} );

		return hit;

	} );

}

export function gatherPanelAtlas( coordinate, lightRead, width, height ) {

	const cache = vec4( 0 ).toVar( 'cache' );
	const corner = coordinate.sub( 0.5 ).floor().toVar(), fraction = coordinate.sub( 0.5 ).fract().toVar();

	for ( let i = 0; i < 4; i ++ ) {

		const x = i & 1, y = i >> 1;
		const tap = corner.add( vec2( x, y ) ).clamp( vec2( 0 ), vec2( width - 1, height - 1 ) );
		const texel = uint( tap.y ).mul( width ).add( uint( tap.x ) );
		const irradiance = lightRead.element( texel.mul( 2 ) ).toVar();
		const weight = ( x === 1 ? fraction.x : fraction.x.oneMinus() ).mul( y === 1 ? fraction.y : fraction.y.oneMinus() ).add( 1e-3 ).mul( irradiance.w.min( 1 ) );

		cache.addAssign( vec4( irradiance.rgb.mul( weight ), weight ) );

	}

	return cache;

}

export function updatePanelHistory( mean, short, sample, revised, maxUpdates, responsiveUpdates, shortBlendMinimum ) {

	const count = select( revised, mean.w.min( responsiveUpdates - 1 ), mean.w ).toVar();
	const shortBlend = count.add( 1 ).reciprocal().max( shortBlendMinimum ).toVar();
	const delta = sample.sub( short.rgb ).toVar();
	const shortMean = short.rgb.add( delta.mul( shortBlend ) ).toVar();
	const residual = dot( delta, sample.sub( shortMean ) ).max( 0 );
	const variance = mix( short.w, residual, shortBlend ).toVar();

	// The variance of an exponential mean is the sample variance times a / ( 2 - a ).
	// Maintain a small relative tolerance for low-noise texels near the end of convergence.
	const noise = short.w.max( 0 ).mul( shortBlendMinimum / ( 2 - shortBlendMinimum ) ).sqrt();
	const tolerance = noise.max( mean.rgb.length().max( short.rgb.length() ).mul( 0.025 ) ).max( 1e-4 );
	const change = short.rgb.sub( mean.rgb ).length().div( tolerance ).smoothstep( 1.5, 3 ).toVar();
	const limit = mix( float( 1 / maxUpdates ), float( 1 / responsiveUpdates ), change ).reciprocal();
	const historyLength = count.add( 1 ).min( limit ).toVar();
	const irradiance = mix( mean.rgb, sample, historyLength.reciprocal() ).toVar();

	return { mean: vec4( irradiance, historyLength ), short: vec4( shortMean, variance ) };

}
