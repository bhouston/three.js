import { float, vec3, vec4, If, Loop, Break, max, min, abs, dot, cross, normalize, mix, log2, fract, floor, ceil, sqrt, cos, sin, select, EPSILON, PI } from 'three/tsl';
import { rSequence } from '../../tsl/utils/RNoise.js';

// width of the blend towards the next coarser level at the border of a level, in levels

const LEVEL_FADE = 0.25;

/**
 * Emits the finest clipmap level that holds the given position.
 *
 * @param {VoxelClipmap} clipmap - The clipmap.
 * @param {Node<vec3>} position - The world position.
 * @return {{lod: Node<float>, exponent: Node<float>}} The level blended towards the next one at its border and the continuous value the level is rounded up from. The position is outside the clipmap if `exponent` exceeds the coarsest level.
 */
export function clipmapLevel( clipmap, position ) {

	// trilinear sampling needs one more voxel at the border of a level

	const exponent = clipmap.getLevelExponent( position, 3 ).toConst();
	const level = max( ceil( exponent ), 0 ).toConst();
	const lod = level.add( exponent.sub( level ).add( LEVEL_FADE ).div( LEVEL_FADE ).saturate() );

	return { lod, exponent };

}

/**
 * Emits a lookup in the levels of a {@link VXGIVolume}, which blends the two levels around the given one.
 * A level is addressed toroidally. Even and odd levels are stacked along z in a texture of their own,
 * each with a guard slice on both sides.
 *
 * @param {VoxelClipmap} clipmap - The clipmap.
 * @param {Array<Texture3DNode>} nodes - The texture nodes of the even and the odd levels.
 * @param {Node<vec3>} position - The world position.
 * @param {Node<float>} lod - The clipmap level.
 * @param {?UniformNode<bool>} [directional=null] - Whether radiance is stored in direction blocks.
 * @param {?Node<vec3>} [direction=null] - Ray direction, or null for the isotropic block.
 * @return {Node<vec4>} The filtered value.
 */
export function sampleClipmap( clipmap, nodes, position, lod, directional = null, direction = null ) {

	const { resolution, levelCount } = clipmap;

	const fine = floor( lod ).toConst();
	const coarse = min( fine.add( 1 ), levelCount - 1 );
	const isEven = fine.mod( 2 ).equal( 0 ).toConst();

	const sampleLevel = ( node, level ) => {

		const uvw = position.div( clipmap.getVoxelSize( level ).mul( resolution ) ).toConst();
		const w = fract( uvw.z ).mul( resolution ).add( floor( level.div( 2 ) ).mul( resolution + 2 ) ).add( 1 ).div( Math.ceil( levelCount / 2 ) * ( resolution + 2 ) );

		const sample = node.sample( vec3( uvw.xy, w ) ).level( 0 );

		if ( directional === null ) return sample;

		const result = vec4( 0 ).toVar();

		If( directional, () => {

			const u = fract( uvw.x ).mul( resolution ).add( 1 ).div( resolution + 2 ).toConst();
			const block = index => node.sample( vec3( u.add( index ).div( 7 ), uvw.y, w ) ).level( 0 );

			if ( direction === null ) {

				result.assign( block( 0 ) );

			} else {

				If( level.equal( 0 ), () => {

					result.assign( block( 0 ) );

				} ).Else( () => {

					for ( let axis = 0; axis < 3; axis ++ ) {

						const component = direction[ 'xyz'[ axis ] ];
						const index = select( component.greaterThanEqual( 0 ), 2 * axis + 1, 2 * axis + 2 );
						result.addAssign( block( index ).mul( component.mul( component ) ) );

					}

				} );

			}

		} ).Else( () => {

			result.assign( sample );

		} );

		return result;

	};

	const even = sampleLevel( nodes[ 0 ], select( isEven, fine, coarse ) );
	const odd = sampleLevel( nodes[ 1 ], select( isEven, coarse, fine ) );

	return mix( even, odd, select( isEven, lod.sub( fine ), fine.add( 1 ).sub( lod ) ) );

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
 * Cones leaving the clipmap or the bounds of the scene gather nothing.
 *
 * @param {VXGIVolume} volume - The volume to trace.
 * @param {Object} [options={}] - Options.
 * @param {?Array<Texture3DNode>} [options.radianceNodes=null] - The radiance texture nodes to gather from. If `null`, only occlusion is computed.
 * @param {number} [options.maxSteps=128] - Upper bound of steps per cone.
 * @return {Function} A function `( origin, direction, tanHalfAngle, maxDistance, aoDistance = null, minLevel = 0 ) => { color, alpha, ao }`. AO is only computed if `aoDistance` is given.
 */
export function createConeTracer( volume, options = {} ) {

	const { radianceNodes = null, maxSteps = 128 } = options;

	const clipmap = volume.clipmap;
	const voxelSize = clipmap.voxelSize;
	const maxLevel = clipmap.levelCount - 1;
	const stepScale = volume.stepScale;

	return ( origin, direction, tanHalfAngle, maxDistance, aoDistance = null, minLevel = 0 ) => {

		const color = vec3( 0 ).toVar();
		const alpha = float( 0 ).toVar();
		const ao = float( 0 ).toVar();

		// cones start one voxel away from their origin so the voxels the origin lies in are not sampled

		const t = clipmap.getVoxelSize( max( clipmapLevel( clipmap, origin ).lod, minLevel ) ).toVar();
		const limit = min( clipmap.getExitDistance( origin, direction ), maxDistance ).toConst();

		// interpolation weights of the three directional opacity values (sum to one)

		const directionWeights = direction.mul( direction ).toConst();

		// AO falloff 1 / ( 1 + r / aoDistance )

		const aoFalloff = aoDistance !== null ? select( aoDistance.greaterThan( 0 ), float( 1 ).div( max( aoDistance, EPSILON ) ), float( 0 ) ).toConst() : null;

		Loop( { start: 0, end: maxSteps, type: 'int', condition: '<', name: 's' }, () => {

			const position = origin.add( direction.mul( t ) ).toConst();
			const { lod: levelLod, exponent } = clipmapLevel( clipmap, position );

			If( t.greaterThanEqual( limit ).or( alpha.greaterThanEqual( 0.98 ) ).or( exponent.greaterThan( maxLevel ) ), () => {

				Break();

			} );

			// the level follows the cone diameter

			const diameter = max( t.mul( 2 ).mul( tanHalfAngle ), voxelSize );
			const lod = max( log2( diameter.div( voxelSize ) ), levelLod, minLevel ).min( maxLevel ).toConst();

			const opacity = sampleClipmap( clipmap, volume.opacityNodes, position, lod ).toConst();

			// directional opacity, corrected for a step that is a fraction of the voxel size

			const a = dot( opacity.xyz, directionWeights ).saturate().oneMinus().pow( stepScale ).oneMinus().toConst();
			const weight = a.mul( alpha.oneMinus() ).toConst();

			if ( radianceNodes !== null ) {

				const radiance = sampleClipmap( clipmap, radianceNodes, position, lod, volume._directional, direction ).toConst();

				color.addAssign( radiance.rgb.div( max( radiance.a, 1e-4 ) ).mul( weight ) );

			}

			alpha.addAssign( weight );

			if ( aoFalloff !== null ) {

				ao.addAssign( a.mul( ao.oneMinus() ).div( t.mul( aoFalloff ).add( 1 ) ) );

			}

			t.addAssign( clipmap.getVoxelSize( lod ).mul( stepScale ) );

		} );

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
		const u2 = fract( rSequence( c, 1 ).add( rotation ) ).toConst();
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
