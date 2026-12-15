import { Fn, If, Loop, Return, array, atomicAdd, bool, cos, cross, dot, float, hash, instanceIndex, int, mat3, mix, select, sin, uint, vec2, vec3, vec4 } from 'three/tsl';
import { guideSample, hasDepth, luminance, packGuide, reorientGuide, tangentOf, unpackGuide, updateDepth, weightOf } from './SurfelMath.js';
import { DEPTH_BINS, DEPTH_ROWS, LIGHT, RAY_BIAS } from './SurfelCache.js';

export const MAX_RAYS = 16;

// Preserve the smallest request, from a quiet offscreen surfel.
export const RAY_REQUEST_SCALE = 32;

const GUIDE_ROWS = 16;
export const GUIDE = GUIDE_ROWS / 2;

const OFFSCREEN_SHARE = 1 / 8;
const GUIDE_UNIFORM = 0.25, GUIDE_BLEND = 0.2, GUIDE_FRAMES = 16;

export function createSurfelTracePasses( {
	geometryRead, light, gridRead, rayRequest, coordinates, listSize, listBase,
	settings, trace, traceDepth, sampleEnvironment, gatherBounce, directIrradiance, stageHit, directionalBase = null
} ) {

	const { cellIndex, cellOf, levelOf } = coordinates;
	const {
		frame, boostFrames, boostRays, rayScale, guideSource, guideTarget, guideShare, guideResolution,
		depthSource, depthTarget, useVisibility, depthProbes, fourMoments, emissiveBounce
	} = settings;
	const random = ( salt ) => hash( instanceIndex.add( uint( frame ).mul( 7919 ) ).add( salt * 104729 ) );

	// Each vec4 holds four consecutive sectors.
	const readGuide = ( light, offset ) => {

		const rows = array( 'vec4', GUIDE_ROWS ).toVar();
		Loop( { start: uint( 0 ), end: guideResolution.mul( guideResolution ).div( 8 ), type: 'uint', condition: '<', name: 'guidePair' }, ( { guidePair } ) => {

			const packed = light.element( offset.add( guidePair ) ).toVar();
			rows.element( guidePair.mul( 2 ) ).assign( unpackGuide( packed, bool( false ) ) );
			rows.element( guidePair.mul( 2 ).add( 1 ) ).assign( unpackGuide( packed, bool( true ) ) );

		} );
		return rows;

	};

	const learnDepth = ( depth, ring, sector, distance ) => {

		const row = depth.element( ring );
		const sample = vec2( distance, distance.mul( distance ) ).toVar();
		const blend = select( hasDepth( row, sector ), 0.15, 1 ).toVar();
		row.assign( updateDepth( row, sector, sample, blend ) );

		If( fourMoments, () => {

			const higher = depth.element( ring.add( DEPTH_BINS ) );
			higher.assign( updateDepth( higher, sector, sample.mul( sample.y ), blend ) );

		} );

	};

	const createTracePass = ( useGuide ) => Fn( () => {

		const id = instanceIndex.mul( 2 ).toVar();
		const surfel = geometryRead.element( id ).toVar();

		If( surfel.w.lessThanEqual( 0 ), () => Return() );

		const state = instanceIndex.mul( LIGHT ).toVar();
		const mean = light.element( state ).toVar(), short = light.element( state.add( 1 ) ).toVar(), spread = light.element( state.add( 2 ) ).toVar();
		const count = mean.w;

		// Track demand in fixed-point units and realize each ray share by stochastic rounding.

		const noise = luminance( spread.rgb.max( 1e-5 ).sqrt() ).div( luminance( short.rgb ).add( 0.01 ) ).toVar();
		const onScreen = frame.sub( geometryRead.element( id.add( 1 ) ).w ).lessThanEqual( 2 );
		const request = select( count.lessThan( boostFrames ), boostRays, noise.mul( 2 ).clamp( 0.25, 4 ) ).mul( select( onScreen, 1, OFFSCREEN_SHARE ) ).toVar();

		atomicAdd( rayRequest, int( request.mul( RAY_REQUEST_SCALE ).round() ) );

		const rays = uint( request.mul( rayScale ).add( hash( instanceIndex.add( uint( frame ).mul( 0x2545F491 ) ) ) ) ).min( MAX_RAYS ).toVar();

		const guideIn = useGuide ? instanceIndex.mul( GUIDE ).add( guideSource ).toVar() : null;
		const guideOut = useGuide ? instanceIndex.mul( GUIDE ).add( guideTarget ).toVar() : null;
		const depthIn = instanceIndex.mul( DEPTH_ROWS ).add( depthSource );
		const depthOut = instanceIndex.mul( DEPTH_ROWS ).add( depthTarget );

		const normal = geometryRead.element( id.add( 1 ) ).xyz.toVar();
		const tangent = tangentOf( normal ).toVar();
		const bitangent = cross( normal, tangent ).toVar();
		const origin = surfel.xyz.add( normal.mul( RAY_BIAS ) ).toVar();
		const sum = vec3( 0 ).toVar();
		const shR = directionalBase !== null ? vec4( 0 ).toVar() : null;
		const shG = directionalBase !== null ? vec4( 0 ).toVar() : null;
		const shB = directionalBase !== null ? vec4( 0 ).toVar() : null;
		const depth = array( 'vec4', DEPTH_ROWS ).toVar();
		const depthLimit = surfel.w.mul( 2 );
		const writeDepth = () => {

			for ( let i = 0; i < DEPTH_BINS; i ++ ) light.element( depthOut.add( i ) ).assign( depth.element( uint( i ) ) );
			If( fourMoments, () => {

				for ( let i = DEPTH_BINS; i < DEPTH_ROWS; i ++ ) light.element( depthOut.add( i ) ).assign( depth.element( uint( i ) ) );

			} );

		};

		const probe = useVisibility.and( depthProbes ).and( rays.greaterThan( 0 ) ).and( instanceIndex.bitXor( uint( frame ) ).bitAnd( 3 ).equal( 0 ) );
		const sampleRays = rays.sub( uint( probe ) ).toVar();

		If( useVisibility, () => {

			for ( let i = 0; i < DEPTH_BINS; i ++ ) depth.element( uint( i ) ).assign( light.element( depthIn.add( i ) ) );
			If( fourMoments, () => {

				for ( let i = DEPTH_BINS; i < DEPTH_ROWS; i ++ ) depth.element( uint( i ) ).assign( light.element( depthIn.add( i ) ) );

			} );

			// Advance on probe visits, so all 16 directions receive a sample.
			If( probe, () => {

				const bin = uint( frame ).div( 4 ).add( instanceIndex.mul( 13 ) ).bitAnd( 15 ).toVar();
				const ring = bin.shiftRight( 2 ), sector = bin.bitAnd( 3 );
				const u = float( ring ).add( random( 7 ) ).mul( 0.25 );
				const angle = float( sector ).add( random( 8 ) ).mul( Math.PI / 2 );
				const direction = tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( u.sqrt() ).add( normal.mul( u.oneMinus().sqrt() ) );
				const distance = traceDepth( origin, direction, depthLimit );
				learnDepth( depth, ring, sector, distance.max( 0.001 ) );

			} );

		} );

		If( sampleRays.equal( 0 ), () => {

			if ( useGuide ) {

				If( guideSource.notEqual( guideTarget ), () => {

					for ( let i = 0; i < GUIDE; i ++ ) light.element( guideOut.add( i ) ).assign( light.element( guideIn.add( i ) ) );

				} );

			}

			If( useVisibility, () => {

				writeDepth();

			} );

			light.element( state.add( 3 ) ).assign( vec4( 0 ) );
			Return();

		} );

		const guide = useGuide ? readGuide( light, guideIn ) : null;
		const proposal = useGuide ? array( Array.from( { length: GUIDE_ROWS }, ( _, i ) => guide.element( uint( i ) ) ) ).toVar() : null;
		const guided = useGuide ? count.div( GUIDE_FRAMES ).min( 1 ).mul( 1 - GUIDE_UNIFORM ).toVar() : null;

		if ( useGuide ) {

			// Sharing changes the sampling proposal. The local guide keeps its own observations.
			// While sharing, every invocation reads the old guide bank and writes the other one.

			If( guideShare.greaterThan( 0 ), () => {

				const level = levelOf( surfel.xyz ).toVar();
				const index = cellIndex( cellOf( surfel.xyz, level ), level ).toVar();
				const start = gridRead.element( index ).toVar();
				const length = gridRead.element( index.add( 1 ) ).min( uint( listSize ).sub( start.min( uint( listSize ) ) ) ).toVar();

				If( length.greaterThan( 0 ), () => {

					const other = gridRead.element( start.add( uint( random( 3 ).mul( float( length ) ) ).min( length.sub( 1 ) ) ).add( listBase ) ).toVar();
					const neighbor = geometryRead.element( other.mul( 2 ) ).toVar();
					const offset = surfel.xyz.sub( neighbor.xyz ).toVar();
					const distance = offset.length().div( neighbor.w ).toVar();

					If( other.notEqual( instanceIndex ).and( distance.lessThan( 1 ) ), () => {

						const neighborNormal = geometryRead.element( other.mul( 2 ).add( 1 ) ).xyz.toVar();
						const weight = weightOf( offset, distance, normal, neighborNormal, neighbor.w ).toVar();

						If( weight.greaterThan( 0 ), () => {

							const neighborGuide = readGuide( light, other.mul( GUIDE ).add( guideSource ).toVar() );
							const neighborTangent = tangentOf( neighborNormal ).toVar();
							const share = guideShare.mul( weight ).toVar();
							const aligned = dot( tangent, neighborTangent ).min( dot( normal, neighborNormal ) ).greaterThan( 0.9999 );
							const basis = mat3( tangent, bitangent, normal );
							const neighborBasis = mat3( neighborTangent, cross( neighborNormal, neighborTangent ), neighborNormal );
							const rotation = neighborBasis.transpose().mul( basis ).toVar();

							Loop( { start: uint( 0 ), end: guideResolution.mul( guideResolution ).div( 4 ), type: 'uint', condition: '<' }, ( { i } ) => {

								const local = guide.element( i );
								const sample = neighborGuide.element( i ).toVar();
								If( aligned.not(), () => sample.assign( reorientGuide( i, local, neighborGuide, guideResolution, rotation ) ) );
								proposal.element( i ).assign( mix( local, sample, share ) );

							} );

						} );

					} );

				} );

			} );

		}

		Loop( { start: uint( 0 ), end: sampleRays, type: 'uint', condition: '<' }, ( { i } ) => {

			const seed = instanceIndex.mul( MAX_RAYS ).add( i ).add( uint( frame ).mul( 0x9E3779B1 ) ).toVar();
			const xi = hash( seed ).toVar();
			const resolution = useGuide ? guideResolution : uint( 4 );
			const pick = useGuide ? guideSample( proposal, resolution, guided, xi ).toVar() : vec3( xi.mul( 16 ).floor(), 1, xi.mul( 16 ).fract() ).toVar();
			const bin = uint( pick.x ).toVar();
			const ring = float( bin.div( resolution ) );
			const sector = float( bin.mod( resolution ) );
			const u = ring.add( pick.z ).div( float( resolution ) ).toVar();
			const azimuth = sector.add( hash( seed.bitXor( uint( 0xA511E9B3 ) ) ) ).div( float( resolution ) ).toVar();
			const angle = azimuth.mul( 2 * Math.PI );
			if ( directionalBase !== null ) {

				// Uniform hemisphere sampling bounds the inverse PDF for the SH projection.
				const z = hash( seed.bitXor( uint( 0x4C957F2D ) ) );
				u.assign( float( 1 ).sub( z.mul( z ) ) );

			}

			const direction = tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( u.sqrt() ).add( normal.mul( u.oneMinus().sqrt() ) ).normalize().toVar();
			const hit = trace( origin, direction ).toVar();
			const normalAndDistance = hit.element( uint( 0 ) );
			const albedoAndSide = hit.element( uint( 1 ) );
			const distance = normalAndDistance.w;
			const didHit = albedoAndSide.w.notEqual( 0 );
			const radiance = vec3( 0 ).toVar();

			If( useVisibility, () => {

				const depthSample = select( didHit, distance.clamp( 0.001, depthLimit ), depthLimit );
				learnDepth( depth, uint( u.mul( 4 ).min( 3 ) ), uint( azimuth.mul( 4 ).min( 3 ) ), depthSample );

			} );

			If( didHit.not(), () => {

				radiance.assign( sampleEnvironment( direction ) );

			} ).Else( () => {

				const shadingNormal = normalAndDistance.xyz;
				const hitNormal = select( dot( shadingNormal, direction ).greaterThan( 0 ), shadingNormal.negate(), shadingNormal ).toVar();
				const point = origin.add( direction.mul( distance ) ).add( hitNormal.mul( 0.02 ) ).toVar();
				const bounce = gatherBounce( point, hitNormal ).toVar();
				const incoming = bounce.rgb.toVar();

				stageHit( seed, bounce.a, point, hitNormal );

				incoming.addAssign( directIrradiance( point, hitNormal ) );

				const emission = hit.element( uint( 2 ) );
				const emits = emission.w.greaterThan( 1.5 ).or( emission.w.lessThan( 0.5 ).equal( albedoAndSide.w.greaterThan( 0 ) ) );
				const emitted = select( emits, emission.rgb.mul( emissiveBounce ), vec3( 0 ) );
				radiance.assign( albedoAndSide.rgb.mul( incoming ).div( Math.PI ).add( emitted ) );

			} );

			if ( directionalBase !== null ) {

				const basis = vec4( 1, direction.mul( Math.sqrt( 3 ) ) ).mul( 0.28209479177387814 * 2 * Math.PI );
				shR.addAssign( basis.mul( radiance.r ) );
				shG.addAssign( basis.mul( radiance.g ) );
				shB.addAssign( basis.mul( radiance.b ) );
				sum.addAssign( radiance.mul( dot( normal, direction ).max( 0 ).mul( 2 ) ) );

			} else {

				sum.addAssign( radiance.div( pick.y ) );

			}

			if ( useGuide ) {

				const cells = guide.element( bin.shiftRight( 2 ) );
				const column = vec4( 0, 1, 2, 3 ).sub( float( bin.bitAnd( 3 ) ) ).abs().oneMinus().max( 0 );
				const blend = column.mul( select( cells.greaterThan( 0 ), vec4( GUIDE_BLEND ), vec4( 1 ) ) );
				cells.assign( mix( cells, vec4( luminance( radiance ) ), blend ) );

			}

		} );

		if ( useGuide ) {

			Loop( { start: uint( 0 ), end: guideResolution.mul( guideResolution ).div( 8 ), type: 'uint', condition: '<' }, ( { i } ) => {

				const row = i.mul( 2 );
				light.element( guideOut.add( i ) ).assign( packGuide( guide.element( row ), guide.element( row.add( 1 ) ) ) );

			} );

		}

		If( useVisibility, () => {

			writeDepth();

		} );

		light.element( state.add( 3 ) ).assign( vec4( sum.mul( Math.PI ).div( float( sampleRays ) ), sampleRays ) );
		if ( directionalBase !== null ) {

			const sh = instanceIndex.mul( 6 ).add( directionalBase );
			light.element( sh.add( 3 ) ).assign( shR.div( float( sampleRays ) ) );
			light.element( sh.add( 4 ) ).assign( shG.div( float( sampleRays ) ) );
			light.element( sh.add( 5 ) ).assign( shB.div( float( sampleRays ) ) );

		}

	} )().computeKernel().setName( useGuide ? 'Surfel Trace Guided' : 'Surfel Trace Cosine' );

	return { traceCosine: createTracePass( false ), traceGuided: createTracePass( true ) };

}
