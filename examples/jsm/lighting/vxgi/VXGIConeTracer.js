import { float, int, bool, vec2, vec3, vec4, cubeTexture, texture, If, Loop, Break, max, min, abs, dot, cross, normalize, mix, log2, exp2, fract, floor, ceil, sqrt, cos, sin, step, select, EPSILON, PI } from 'three/tsl';

// width of the blend towards the next coarser level at the border of a level, in levels

const LEVEL_FADE = 0.25;

/**
 * Emits the finest clipmap level that holds the given position.
 *
 * @param {VXGIVolume} volume - The volume.
 * @param {Node<vec3>} position - The world position.
 * @return {{level: Node<float>, lod: Node<float>, exponent: Node<float>}} The level, the level blended towards the next one at its border and the continuous value the level is rounded up from. The position is outside the clipmap if `exponent` exceeds the coarsest level.
 */
export function clipmapLevel( volume, position ) {

	// levels are snapped to two voxels and sampled trilinearly, which leaves `resolution / 2 - 3` voxels around the center

	const offset = abs( position.sub( volume.centerNode ) ).toConst();
	const halfExtent = volume.resolutionNode.mul( 0.5 ).sub( 3 ).mul( volume.voxelSizeNode );

	const exponent = log2( max( max( offset.x, offset.y ), max( offset.z, EPSILON ) ).div( halfExtent ) ).toConst();
	const level = max( ceil( exponent ), 0 ).toConst();
	const lod = level.add( exponent.sub( level ).add( LEVEL_FADE ).div( LEVEL_FADE ).saturate() );

	return { level, lod, exponent };

}

/**
 * Emits the texture coordinates of a world position in a clipmap level. The levels are addressed
 * toroidally and stacked along z, each with a guard slice on both sides.
 *
 * @param {VXGIVolume} volume - The volume.
 * @param {Node<vec3>} position - The world position.
 * @param {Node<float>} level - The clipmap level.
 * @return {Node<vec3>} The texture coordinates.
 */
export function clipmapUVW( volume, position, level ) {

	const resolution = volume.resolutionNode;
	const slices = resolution.add( 2 );

	const uvw = position.div( volume.voxelSizeNode.mul( exp2( level ) ).mul( resolution ) ).toConst();
	const w = fract( uvw.z ).mul( resolution ).add( level.mul( slices ) ).add( 1 ).div( volume.levelCountNode.mul( slices ) );

	return vec3( uvw.xy, w );

}

// The directional atlases store X/Y/Z across x and the two signs across y.
function sampleDirectionalRadiance( volume, radianceNode, position, level, uvw, signs, weights ) {

	const iso = () => {

		const radiance = radianceNode.sample( uvw ).level( 0 ).toConst();
		const opacity = dot( volume.opacityNode.sample( uvw ).level( 0 ).xyz, weights ).toConst();

		return vec4( radiance.rgb.mul( opacity.div( max( radiance.a, 1e-4 ) ) ), opacity );

	};

	const result = vec4( 0 ).toVar();

	If( level.equal( 0 ), () => {

		result.assign( iso() );

	} ).Else( () => {

		const size = volume.resolutionNode.mul( 0.5 ).toConst();
		const usableSize = size.mul( 0.5 ).floor().mul( 2 );
		const local = position.div( volume.voxelSizeNode.mul( exp2( level ) ) )
			.sub( volume.directionalOriginsNode.element( int( level ) ) ).toConst();
		const edge = min( local, usableSize.sub( local ) ).toConst();
		const weight = min( edge.x, min( edge.y, edge.z ) ).sub( 0.5 ).saturate().toConst();

		If( weight.lessThan( 1 ), () => {

			result.assign( iso().mul( weight.oneMinus() ) );

		} );

		If( weight.greaterThan( 0 ), () => {

			const slot = level.sub( 1 ).mul( 0.5 ).floor().toConst();
			const sample = ( bank ) => {

				const atlas = volume.directionalNodes[ bank ];
				const bankLevels = volume.levelCountNode.sub( bank ).mul( 0.5 ).floor().max( 1 );
				const atlasSize = vec3( 3, 2, bankLevels ).mul( size ).toConst();
				const origin = local.add( vec3( 0, 0, slot.mul( size ) ) ).toConst();

				for ( let axis = 0; axis < 3; axis ++ ) {

					const component = 'xyz'[ axis ];
					const coords = origin.add( vec3( size.mul( axis ), signs[ component ].mul( size ), 0 ) );
					const tap = atlas.sample( coords.div( atlasSize ) ).level( 0 );
					result.addAssign( tap.mul( weights[ component ].mul( weight ) ) );

				}

			};

			If( level.mod( 2 ).equal( 1 ), () => sample( 0 ) ).Else( () => sample( 1 ) );

		} );

	} );

	return result;

}

/**
 * Creates a cone tracing function for a {@link VXGIVolume}. The returned function emits
 * TSL code that marches a cone through the volume's clipmap and returns the gathered radiance,
 * the accumulated occlusion and a distance-weighted occlusion for AO.
 *
 * Implements the approximate voxel cone tracing of Crassin et al. 2011 on a clipmap: the cone
 * is sampled at the level matching its current diameter and blended with the next coarser level,
 * samples are composited front-to-back with the emission-absorption model, the opacity of a
 * sample is corrected for the step size and the anisotropic opacity is interpolated from the
 * three directional values closest to the cone direction.
 * Cones that leave the clipmap gather environment radiance through the remaining transmittance.
 *
 * @param {VXGIVolume} volume - The volume to trace.
 * @param {Object} [options={}] - Options.
 * @param {?TextureNode} [options.radianceNode=null] - The radiance texture node to gather from. If `null`, only occlusion is computed.
 * @param {number} [options.maxSteps=128] - Upper bound of steps per cone.
 * @param {?Function} [options.onStep=null] - Debug hook, emits code after each sample from `{ position, lod, radiance, alpha }`.
 * @param {?Function} [options.onEnd=null] - Debug hook, emits code after each cone from `{ direction, escaped, color, alpha }`.
 * @return {Function} A function `( origin, direction, tanHalfAngle, maxDistance, aoDistance = null, minLevel = 0 ) => { color, alpha, ao }`. AO is only computed if `aoDistance` is given.
 */
export function createConeTracer( volume, options = {} ) {

	const { radianceNode = null, maxSteps = 128, onStep = null, onEnd = null } = options;

	const opacityNode = volume.opacityNode;
	const voxelSize = volume.voxelSizeNode;
	const maxLevel = volume.levelCountNode.sub( 1 );
	const stepScale = volume.stepScale;
	const environment = radianceNode !== null ? volume.environment : null;
	const directional = radianceNode !== null && volume.directionalRadiance;

	return ( origin, direction, tanHalfAngle, maxDistance, aoDistance = null, minLevel = 0 ) => {

		const color = vec3( 0 ).toVar();
		const alpha = float( 0 ).toVar();
		const ao = float( 0 ).toVar();
		const escaped = bool( false ).toVar();

		// cones start one voxel away from their origin so the voxels the origin lies in are not sampled

		const t = voxelSize.mul( exp2( max( clipmapLevel( volume, origin ).lod, minLevel ) ) ).toVar();

		// interpolation weights of the three directional opacity values (sum to one)

		const directionWeights = direction.mul( direction ).toConst();
		const directionSigns = directional ? step( vec3( 0 ), direction ).oneMinus().toConst() : null;

		// AO falloff 1 / ( 1 + r / aoDistance )

		const aoFalloff = aoDistance !== null ? select( aoDistance.greaterThan( 0 ), float( 1 ).div( max( aoDistance, EPSILON ) ), float( 0 ) ).toConst() : null;

		Loop( { start: 0, end: maxSteps, type: 'int', condition: '<', name: 's' }, () => {

			If( t.greaterThanEqual( maxDistance ).or( alpha.greaterThanEqual( 0.98 ) ), () => {

				Break();

			} );

			const position = origin.add( direction.mul( t ) ).toConst();
			const { lod: levelLod, exponent } = clipmapLevel( volume, position );

			If( exponent.greaterThan( maxLevel ), () => {

				escaped.assign( true );
				Break();

			} );

			// the level follows the cone diameter

			const diameter = max( t.mul( 2 ).mul( tanHalfAngle ), voxelSize );
			const coneLod = max( max( log2( diameter.div( voxelSize ) ), levelLod ), minLevel ).toConst();
			const lod = coneLod.min( maxLevel ).toConst();

			// beyond the coarsest level the steps keep growing with the cone

			const stepSize = stepScale.mul( exp2( coneLod.sub( lod ) ) ).toConst();

			const fine = floor( lod ).toConst();
			const coarse = min( fine.add( 1 ), maxLevel ).toConst();
			const blend = lod.sub( fine ).toConst();
			const uvwFine = clipmapUVW( volume, position, fine ).toConst();
			const uvwCoarse = clipmapUVW( volume, position, coarse ).toConst();

			let radiance, opacity;

			if ( directional ) {

				const sample = ( uvw, level ) => sampleDirectionalRadiance( volume, radianceNode, position, level, uvw, directionSigns, directionWeights );
				radiance = sample( uvwFine, fine ).toVar();

				If( blend.greaterThan( 0 ), () => {

					radiance.assign( mix( radiance, sample( uvwCoarse, coarse ), blend ) );

				} );

				opacity = radiance.a;

			} else {

				const coverage = mix( opacityNode.sample( uvwFine ).level( 0 ), opacityNode.sample( uvwCoarse ).level( 0 ), blend );
				opacity = dot( coverage.xyz, directionWeights );

				if ( radianceNode !== null ) radiance = mix( radianceNode.sample( uvwFine ).level( 0 ), radianceNode.sample( uvwCoarse ).level( 0 ), blend ).toConst();

			}

			// directional opacity, corrected for the step size relative to the voxel size

			const a = opacity.saturate().oneMinus().pow( stepSize ).oneMinus().toConst();
			const weight = a.mul( alpha.oneMinus() ).toConst();

			if ( radianceNode !== null ) color.addAssign( radiance.rgb.div( max( radiance.a, 1e-4 ) ).mul( weight ) );

			alpha.addAssign( weight );

			if ( onStep !== null ) onStep( { position, lod, radiance, alpha } );

			if ( aoFalloff !== null ) {

				ao.addAssign( a.mul( ao.oneMinus() ).div( t.mul( aoFalloff ).add( 1 ) ) );

			}

			t.addAssign( voxelSize.mul( exp2( lod ) ).mul( stepSize ) );

		} );

		if ( environment !== null ) {

			If( escaped.and( alpha.lessThan( 0.98 ) ), () => {

				let sky;

				if ( environment.isCubeTexture === true ) {

					sky = cubeTexture( environment, direction ).level( 0 ).rgb;

				} else {

					const u = direction.z.atan( direction.x ).div( 2 * Math.PI ).add( 0.5 );
					const v = direction.y.clamp( - 1, 1 ).asin().div( Math.PI ).add( 0.5 );
					sky = texture( environment, vec2( u, v ), 0 ).rgb;

				}

				color.addAssign( sky.mul( volume.environmentIntensity ).mul( alpha.oneMinus() ) );

			} );

		}

		if ( onEnd !== null ) onEnd( { direction, escaped, color, alpha } );

		return { color, alpha, ao };

	};

}

/**
 * Emits a diffuse gather: Traces stratified cosine-weighted cones around the normal and averages them.
 *
 * @param {Function} trace - The cone tracing function, see {@link createConeTracer}.
 * @param {Node<vec3>} origin - The origin of the cones.
 * @param {Node<vec3>} normal - The normalized surface normal.
 * @param {Node<uint>|number} coneCount - The number of cones.
 * @param {Node<float>} tanHalfAngle - The tangent of half the cone angle.
 * @param {Node<float>} maxDistance - The maximum trace distance.
 * @param {Node<float>|number} rotation - Rotation of the cones around the normal in `[0, 1)`.
 * @param {Node<float>|number} elevation - Offset of the cones within their elevation strata in `[0, 1)`.
 * @param {?Node<float>} [aoDistance=null] - The AO falloff distance. AO is only computed if given.
 * @param {Node<float>|number} [minLevel=0] - The finest clipmap level the cones sample.
 * @return {{color: Node<vec3>, ao: Node<float>}} The mean radiance and the mean AO of the cones.
 */
export function gather( trace, origin, normal, coneCount, tanHalfAngle, maxDistance, rotation, elevation, aoDistance = null, minLevel = 0 ) {

	// tangent frame

	const up = select( abs( normal.y ).lessThan( 0.99 ), vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) );
	const tangent = normalize( cross( normal, up ) ).toConst();
	const bitangent = cross( normal, tangent ).toConst();

	const color = vec3( 0 ).toVar();
	const ao = float( 0 ).toVar();

	Loop( { start: 0, end: coneCount, type: 'uint', condition: '<', name: 'c' }, ( { c } ) => {

		// stratified cosine-weighted directions

		const u1 = float( c ).add( elevation ).div( float( coneCount ) ).toConst();
		const u2 = fract( float( c ).mul( 0.618034 ).add( rotation ) ).toConst();
		const sinTheta = sqrt( u1 ).toConst();
		const cosTheta = sqrt( u1.oneMinus() ).toConst();
		const phi = u2.mul( PI.mul( 2 ) ).toConst();

		const direction = normalize( tangent.mul( cos( phi ).mul( sinTheta ) ).add( bitangent.mul( sin( phi ).mul( sinTheta ) ) ).add( normal.mul( cosTheta ) ) ).toConst();

		const cone = trace( origin, direction, tanHalfAngle, maxDistance, aoDistance, minLevel );

		color.addAssign( cone.color );

		if ( aoDistance !== null ) ao.addAssign( cone.ao );

	} );

	return { color: color.div( float( coneCount ) ), ao: ao.div( float( coneCount ) ) };

}
