import { LinearFilter } from 'three/webgpu';
import { If, Loop, dot, exp, float, int, ivec2, max, mix, normalize, vec2, vec3, vec4 } from 'three/tsl';
import DenoiseLabNode, { roundHalf } from './DenoiseLabNode.js';
import { ENV_RAY_LENGTH_THRESHOLD, getSpecularDominantFactor } from '../utils/SpecularHelpers.js';

// Follows the reflection denoiser of AMD FidelityFX 1.1.4 (MIT), for research in the SSR denoiser lab.

const PREFILTER_OFFSETS = [[ 0, 1 ], [ - 2, 1 ], [ 2, - 3 ], [ - 3, 0 ], [ 1, 2 ], [ - 1, - 2 ], [ 3, 0 ], [ - 3, 3 ], [ 0, - 3 ], [ - 1, - 1 ], [ 2, 1 ], [ - 2, - 2 ], [ 1, 0 ], [ 0, 2 ], [ 3, - 1 ]];

const DISOCCLUSION_THRESHOLD = 0.9;
const TILE_SIZE = 8;

// each rung adds one feature of the denoiser to the shared base

const BASE = { pick: false, search: false, tileAverage: false, variance: false, prefilter: false, clip: false, pull: false };

const RUNGS = {
	B5: { ...BASE },
	A1: { ...BASE, pick: true },
	A2: { ...BASE, pick: true, search: true },
	A3: { ...BASE, pick: true, search: true, tileAverage: true },
	A4: { ...BASE, pick: true, search: true, tileAverage: true, variance: true },
	A5: { ...BASE, pick: true, search: true, tileAverage: true, variance: true, prefilter: true },
	A6: { ...BASE, pick: true, search: true, tileAverage: true, variance: true, prefilter: true, clip: true },
	A7: { ...BASE, pick: true, search: true, tileAverage: true, variance: true, prefilter: true, clip: true, pull: true }
};

// as published: statistics of the previous frame in the prefilter and the resolve, and black samples drop the history

RUNGS.published = { ...RUNGS.A7, lateStatistics: true, dropBlack: true };

const luma = ( color ) => max( dot( color.rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.001 );

const temporalVariance = ( a, b ) => {

	const la = luma( a ).toVar();
	const lb = luma( b ).toVar();
	const difference = la.sub( lb ).abs().div( max( la, lb, 0.5 ) );

	return difference.mul( difference );

};

const clipToBox = ( low, high, value ) => {

	const center = high.add( low ).mul( 0.5 ).toVar();
	const extent = high.sub( low ).mul( 0.5 ).add( 0.001 );
	const offset = value.sub( center ).toVar();
	const unit = offset.div( extent ).abs().toVar();
	const scale = max( unit.x, unit.y, unit.z, unit.w ).toVar();

	return scale.greaterThan( 1 ).select( center.add( offset.div( scale ) ), value );

};

/**
 * The reflection denoiser of AMD FidelityFX, feature by feature on the shared temporal base.
 *
 * Options: `rung` (`'B5'`, `'A1'` to `'A7'`, `'published'`) or the features one by one: `pick` (hit or surface history by normal and
 * roughness, surface history far from the local mean dropped), `search` (3x3 search and 2x2 rebuild of rejected history),
 * `tileAverage` (8x8 average), `variance` (variance guides the prefilter, a constant 1 without it), `prefilter` (15
 * samples), `clip` (history clipped to local statistics) and `pull` (new samples pulled to the tile average).
 *
 * Variants of the published behavior: `lateStatistics` (tile average and sample count of the previous frame, as the
 * published host binds them), `varianceBlend` (`'published'` or `'swapped'`), `radianceWeights` (the luminance weight of
 * the tile average and the radiance weight of the prefilter), `stabilityFactor`, `dropBlack` (black samples drop the
 * history), `maxFrames`, `minFrames` and `roughnessFrames` (shorter history on glossy surfaces).
 *
 * `historyFix` is a transplant from ReBLUR: history younger than 3 frames is rebuilt from a wide, sparse neighborhood.
 *
 * @augments DenoiseLabNode
 */
class FFXReflectionLabNode extends DenoiseLabNode {

	static get type() {

		return 'FFXReflectionLabNode';

	}

	constructor( inputs, options = {} ) {

		super( inputs, {
			motion: true, rejection: true, virtualPoint: true,
			maxFrames: 32, minFrames: 8, roughnessFrames: true,
			lateStatistics: false, varianceBlend: 'published', radianceWeights: true, stabilityFactor: 0.7, dropBlack: false, historyFix: false,
			...RUNGS[ options.rung ?? 'A7' ], ...options
		} );

		options = this.options;

		const signal = inputs.color;

		// 8x8 tiles do not cover the last pixels of a size that is not a multiple of 8

		const tileUV = () => vec2( this.texel ).add( 0.5 ).div( this.resolution.div( TILE_SIZE ).ceil().mul( TILE_SIZE ) );

		const moments = options.pick ? this.moments( 'signalMoments', () => signal ) : null;

		let fix = null;

		// history of the pixel with its variance, sample count and whether it can be used

		const reproject = this.pass( 'reproject', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const guide = this.loadGuide( texel );
			const radiance = signal.load( texel ).toVar();

			const reprojected = vec4( 0 ).toVar();
			const variance = float( 1 ).toVar();
			const count = float( 1 ).toVar();
			const valid = float( 0 ).toVar();

			If( guide.depth.greaterThan( 0 ), () => {

				const history = ( fix ?? resolve ).previous( 0 );
				const data = resolve.previous( 1 );
				const previousCount = reproject.previous( 1 );

				const previousVariance = float( 0 ).toVar();
				const previousSamples = float( 0 ).toVar();
				const factor = float( 0 ).toVar();

				if ( options.pick === false ) {

					const base = this.reproject( [ history, data, previousCount ], texel, uv, guide, options );

					reprojected.assign( base.values[ 0 ] );
					previousVariance.assign( base.values[ 1 ].r );
					previousSamples.assign( base.values[ 2 ].g );
					factor.assign( base.valid );

				} else {

					const disocclusion = ( normal, depth ) => exp( normal.dot( guide.normal ).max( 0 ).oneMinus().abs().mul( - 1.4 ) )
						.mul( exp( depth.sub( guide.depth ).abs().div( guide.depth ).negate() ) );

					// the hit distance of three.js is scaled by the dominant factor, this denoiser expects the length of the ray

					const position = this.worldPosition( uv, guide.depth ).toVar();
					const viewDirection = normalize( position.sub( this.cameraPosition ) ).toVar();
					const hitDistance = this.inputs.hitDistance.load( texel ).r.toVar();
					const dominantFactor = getSpecularDominantFactor( guide.normal.dot( viewDirection.negate() ).max( 0 ), guide.roughness ).max( 1e-3 );
					const rayLength = hitDistance.lessThan( ENV_RAY_LENGTH_THRESHOLD ).select( hitDistance.div( dominantFactor ), hitDistance );

					const surfaceUV = this.surfaceMotion( texel, uv, guide.depth ).uv;
					const hitUV = this.project( position.add( viewDirection.mul( rayLength ) ) ).xy.toVar();

					const loadHistory = ( tap ) => history.load( tap );
					const surface = this.sampleGuide( surfaceUV );
					const hit = this.sampleGuide( hitUV );
					const surfaceHistory = this.bilinear( loadHistory, surfaceUV ).toVar();
					const hitHistory = this.bilinear( loadHistory, hitUV ).toVar();
					const surfaceSimilarity = normalize( surface.normal ).dot( guide.normal ).toVar();
					const hitSimilarity = normalize( hit.normal ).dot( guide.normal ).toVar();

					const alpha = ( roughness ) => roughness.mul( roughness );
					const useHit = hitSimilarity.greaterThan( 0.9999 )
						.and( hitSimilarity.add( 1e-3 ).greaterThan( surfaceSimilarity ) )
						.and( alpha( hit.roughness ).sub( alpha( guide.roughness ) ).abs().lessThan( alpha( surface.roughness ).sub( alpha( guide.roughness ) ).abs().add( 1e-3 ) ) );

					const historyUV = surfaceUV.toVar();
					const kept = float( 1 ).toVar();

					If( useHit, () => {

						historyUV.assign( hitUV );
						reprojected.assign( hitHistory );
						factor.assign( disocclusion( hit.normal, hit.depth ) );

					} ).Else( () => {

						const mean = moments.texture( 0 ).load( texel );
						const spread = moments.texture( 1 ).load( texel ).rgb.length();
						const difference = surfaceHistory.rgb.sub( mean.rgb );

						If( difference.dot( difference ).lessThan( spread.mul( 1.5 ) ), () => {

							reprojected.assign( surfaceHistory );
							factor.assign( disocclusion( surface.normal, surface.depth ) );

						} ).Else( () => {

							kept.assign( 0 );

						} );

					} );

					if ( options.search === true ) {

						// the neighbor that fits the surface best

						If( kept.greaterThan( 0 ).and( factor.lessThan( DISOCCLUSION_THRESHOLD ) ), () => {

							const center = historyUV.toVar();

							for ( let y = - 1; y <= 1; y ++ ) {

								for ( let x = - 1; x <= 1; x ++ ) {

									const neighborUV = center.add( vec2( x, y ).div( this.resolution ) ).toVar();
									const neighbor = this.sampleGuide( neighborUV );
									const weight = disocclusion( neighbor.normal, neighbor.depth ).toVar();

									If( weight.greaterThan( factor ), () => {

										factor.assign( weight );
										historyUV.assign( neighborUV );

									} );

								}

							}

							reprojected.assign( this.bilinear( loadHistory, historyUV ) );

							// or the texels of its footprint that fit half as well

							If( factor.lessThan( DISOCCLUSION_THRESHOLD ), () => {

								const color = vec4( 0 ).toVar();
								const surfaceSum = vec4( 0 ).toVar();
								const weightSum = float( 0 ).toVar();

								for ( const tap of this.bilinearTaps( historyUV ) ) {

									const tapTexel = this.clampTexel( tap.texel ).toVar();
									const tapGuide = this.loadGuide( tapTexel, true );
									const weight = disocclusion( tapGuide.normal, tapGuide.depth ).greaterThan( DISOCCLUSION_THRESHOLD / 2 ).select( tap.weight, 0 ).toVar();

									color.addAssign( history.load( tapTexel ).mul( weight ) );
									surfaceSum.addAssign( vec4( tapGuide.normal, tapGuide.depth ).mul( weight ) );
									weightSum.addAssign( weight );

								}

								weightSum.assign( weightSum.max( 1e-3 ) );
								reprojected.assign( color.div( weightSum ) );
								factor.assign( disocclusion( surfaceSum.xyz.div( weightSum ), surfaceSum.w.div( weightSum ) ) );

							} );

						} );

					}

					const inside = historyUV.x.greaterThan( 0 ).and( historyUV.y.greaterThan( 0 ) ).and( historyUV.x.lessThan( 1 ) ).and( historyUV.y.lessThan( 1 ) );

					factor.assign( factor.lessThan( DISOCCLUSION_THRESHOLD ).or( inside.not() ).select( 0, factor ).mul( kept ) );
					previousVariance.assign( this.bilinear( ( tap ) => data.load( tap ).r, historyUV ) );
					previousSamples.assign( this.bilinear( ( tap ) => previousCount.load( tap ).g, historyUV ) );

				}

				If( factor.greaterThan( 0 ), () => {

					const limit = options.roughnessFrames
						? max( options.minFrames, exp( guide.roughness.mul( guide.roughness ).mul( - 100 ) ).oneMinus().mul( options.maxFrames ) )
						: float( options.maxFrames );

					count.assign( previousSamples.mul( factor ).add( 1 ).min( limit ) );
					valid.assign( 1 );

					if ( options.variance === true ) {

						const instant = temporalVariance( radiance, reprojected );

						variance.assign( options.varianceBlend === 'swapped' ? mix( previousVariance, instant, count.reciprocal() ) : mix( instant, previousVariance, count.reciprocal() ) );

					}

				} ).Else( () => {

					reprojected.assign( vec4( 0 ) );

				} );

			} );

			return [ reprojected, vec4( variance, count, valid, 1 ) ];

		}, { count: 2, history: true } );

		// average of the tile, the bright samples count less

		const tile = options.tileAverage ? this.pass( 'tile', () => {

			const origin = this.texel.mul( TILE_SIZE ).toVar();
			const sum = vec4( 0 ).toVar();
			const weightSum = float( 0 ).toVar();

			Loop( TILE_SIZE * TILE_SIZE, ( { i } ) => {

				const texel = origin.add( ivec2( int( i ).mod( TILE_SIZE ), int( i ).div( TILE_SIZE ) ) ).toVar();
				const valid = reproject.texture( 1 ).load( texel ).b;
				const radiance = mix( signal.load( texel ), reproject.texture( 0 ).load( texel ), valid.mul( 0.3 ) ).toVar();
				const weight = ( options.radianceWeights ? max( exp( luma( radiance ).mul( - 0.3 ) ), 1e-2 ) : float( 1 ) ).mul( this.inside( texel ).select( 1, 0 ) );

				sum.addAssign( radiance.mul( weight ) );
				weightSum.addAssign( weight );

			} );

			return sum.div( weightSum.max( 1e-3 ) );

		}, { scale: 1 / TILE_SIZE, filter: LinearFilter, history: true } ) : null;

		const tileAverage = () => ( options.lateStatistics ? tile.previous() : tile.texture() ).sample( tileUV() );

		// blur of the new samples, wider where the variance is high

		const prefilter = options.prefilter ? this.pass( 'prefilter', () => {

			const texel = this.texel.toVar();
			const guide = this.loadGuide( texel );
			const center = signal.load( texel ).toVar();
			const variance = reproject.texture( 1 ).load( texel ).r.toVar();

			const color = center.toVar();
			const filtered = variance.toVar();

			If( variance.greaterThan( 0 ).and( guide.depth.greaterThan( 0 ) ).and( guide.roughness.mul( guide.roughness ).greaterThanEqual( 1e-4 ) ), () => {

				const average = tile !== null ? tileAverage().toVar() : null;
				const radianceWeight = ( radiance ) => average !== null && options.radianceWeights
					? max( exp( variance.mul( 0.1 ).add( 0.6 ).negate().mul( average.rgb.sub( radiance.rgb ).length() ) ), 1e-2 )
					: float( 1 );

				const weightSum = radianceWeight( center ).toVar();
				const colorSum = center.mul( weightSum ).toVar();
				const varianceSum = variance.mul( weightSum ).mul( weightSum ).toVar();
				const varianceWeight = max( 0.1, exp( variance.mul( - 4.4 ) ).oneMinus() ).toVar();

				for ( const [ x, y ] of PREFILTER_OFFSETS ) {

					const tap = this.clampTexel( texel.add( ivec2( x, y ) ) ).toVar();
					const tapGuide = this.loadGuide( tap );
					const radiance = signal.load( tap ).toVar();

					const weight = guide.normal.dot( tapGuide.normal ).max( 0 ).pow( 512 )
						.mul( exp( guide.depth.sub( tapGuide.depth ).abs().mul( guide.depth ).mul( - 4 ) ) )
						.mul( radianceWeight( radiance ) )
						.mul( varianceWeight )
						.mul( tapGuide.depth.greaterThan( 0 ).select( 1, 0 ) ).toVar();

					weightSum.addAssign( weight );
					colorSum.addAssign( radiance.mul( weight ) );
					varianceSum.addAssign( reproject.texture( 1 ).load( tap ).r.mul( weight ).mul( weight ) );

				}

				color.assign( colorSum.div( weightSum ) );
				filtered.assign( varianceSum.div( weightSum.mul( weightSum ) ) );

			} );

			return [ color, vec4( filtered, 0, 0, 1 ) ];

		}, { count: 2 } ) : null;

		const filtered = prefilter !== null ? prefilter.texture( 0 ) : signal;
		const filteredMoments = options.clip || options.pull ? this.moments( 'filteredMoments', () => filtered ) : null;

		// blend of the new samples with the history

		const resolve = this.pass( 'resolve', () => {

			const texel = this.texel.toVar();
			const guide = this.loadGuide( texel );
			const radiance = filtered.load( texel ).toVar();
			const variance = ( prefilter !== null ? prefilter.texture( 1 ) : reproject.texture( 1 ) ).load( texel ).r.toVar();

			const color = vec4( 0 ).toVar();
			const resolved = float( 0 ).toVar();

			const black = options.dropBlack ? radiance.r.add( radiance.g ).add( radiance.b ).lessThan( 1e-4 ) : guide.depth.lessThanEqual( 0 );

			If( black.not().and( guide.depth.greaterThan( 0 ) ), () => {

				const samples = ( options.lateStatistics ? reproject.previous( 1 ) : reproject.texture( 1 ) ).load( texel ).g.toVar();
				const history = reproject.texture( 0 ).load( texel ).toVar();
				const weight = samples.max( 1 ).reciprocal().oneMinus().toVar();

				color.assign( radiance );

				if ( filteredMoments !== null ) {

					const mean = filteredMoments.texture( 0 ).load( texel ).toVar();
					const deviation = filteredMoments.texture( 1 ).load( texel ).sqrt();
					const average = tile !== null ? tileAverage().toVar() : mean;
					const range = deviation.add( mean.rgb.sub( average.rgb ).length() ).mul( options.stabilityFactor * 1.4 ).toVar();

					mean.assign( mix( mean, average, 0.2 ) );

					if ( options.clip === true ) history.assign( clipToBox( mean.sub( range ), mean.add( range ), history ) );

					if ( options.pull === true ) {

						color.assign( mix( color, average, samples.add( 1 ).max( 1 ).reciprocal() ) );
						color.assign( clipToBox( average.sub( range ), average.add( range ), color ) );

					}

				}

				color.assign( mix( color, history, weight ) );
				resolved.assign( mix( temporalVariance( color, history ), variance, weight ) );

			} );

			return [ roundHalf( color ), vec4( resolved, 0, 0, 1 ) ];

		}, { count: 2, history: true } );

		if ( options.historyFix ) {

			fix = this.pass( 'historyFix', () => {

				const texel = this.texel.toVar();
				const guide = this.loadGuide( texel );
				const color = resolve.texture( 0 ).load( texel ).toVar();
				const young = reproject.texture( 1 ).load( texel ).g.div( 3 ).saturate().oneMinus().toVar();

				If( guide.depth.greaterThan( 0 ).and( young.greaterThan( 0 ) ), () => {

					const position = this.worldPosition( this.uv, guide.depth ).toVar();
					const stride = young.mul( 14 ).max( 1 ).toVar();
					const sum = color.toVar();
					const total = float( 1 ).toVar();

					for ( let j = - 2; j <= 2; j ++ ) {

						for ( let i = - 2; i <= 2; i ++ ) {

							if ( ( i === 0 && j === 0 ) || ( Math.abs( i ) === 2 && Math.abs( j ) === 2 ) ) continue;

							const tap = this.clampTexel( texel.add( ivec2( vec2( i, j ).mul( stride ).round() ) ) ).toVar();
							const tapGuide = this.loadGuide( tap );
							const tapPosition = this.worldPosition( vec2( tap ).add( 0.5 ).div( this.resolution ), tapGuide.depth );

							// taps on the plane of the pixel with its normal and roughness, the settled ones count more
							const plane = tapPosition.sub( position ).dot( guide.normal ).abs().div( guide.depth ).lessThan( 0.02 );
							const weight = plane.and( tapGuide.depth.greaterThan( 0 ) ).select( 1, 0 )
								.mul( dot( guide.normal, tapGuide.normal ).max( 0 ).pow( 16 ) )
								.mul( exp( tapGuide.roughness.sub( guide.roughness ).abs().mul( - 20 ) ) )
								.mul( reproject.texture( 1 ).load( tap ).g.add( 1 ) ).toVar();

							sum.addAssign( resolve.texture( 0 ).load( tap ).mul( weight ) );
							total.addAssign( weight );

						}

					}

					color.assign( mix( color, sum.div( total ), young ) );

				} );

				return roundHalf( color );

			}, { history: true } );

		}

		this.setOutput( ( fix ?? resolve ).texture( 0 ) );

	}

}

export default FFXReflectionLabNode;

/**
 * TSL function for the AMD FidelityFX style reflection denoiser of the lab.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame.
 * @param {Object} [options] - The options.
 * @return {FFXReflectionLabNode}
 */
export const ffxReflectionLab = ( inputs, options ) => new FFXReflectionLabNode( inputs, options );
