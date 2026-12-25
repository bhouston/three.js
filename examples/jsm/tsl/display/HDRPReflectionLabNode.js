import { If, Loop, atan, bool, cos, cross, dot, exp, exp2, float, int, ivec2, max, min, mix, normalize, reflect, sin, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import DenoiseLabNode from './DenoiseLabNode.js';
import { ENV_RAY_LENGTH_THRESHOLD, getSpecularDominantFactor } from '../utils/SpecularHelpers.js';

// The filters follow Unity HDRP (Unity Companion License): ScreenSpaceReflections.compute, ReflectionDenoiser.compute,
// BilateralFilter.hlsl, TemporalFilter.compute and the ReBlur_*.compute kernels of ReblurDenoiser.cs. For research in
// the SSR denoiser lab only, not for distribution with three.js.

const CLAMP_MAX = 65472;

// HDRP's FastTonemap, the coverage follows the color
const tonemap = ( color ) => color.div( max( color.r, color.g, color.b ).add( 1 ) );
const tonemapInvert = ( color ) => color.div( max( color.r, color.g, color.b ).oneMinus() );
const luma = ( color ) => dot( color.rgb, vec3( 0.2126729, 0.7151522, 0.0721750 ) );

/**
 * The two reflection filters of Unity HDRP for the SSR denoiser lab.
 *
 * `mode: 'ssr'` is the accumulation of the "PBR Accumulation" screen space reflections: an exponential blend at the
 * same pixel that speeds up with the motion of the surface and of what it reflects. Options: `accumulationFactor`
 * (0.75), `speedRejection` (0.5), `speedSurface` (true), `speedTarget` (true) and `missMotion` (true, a miss moves
 * like the environment it shows).
 *
 * `mode: 'raytraced'` is the denoiser of the ray traced reflections (`HDReflectionDenoiser`): a temporal pass that
 * accumulates rough surfaces and clips the history of glossy ones, then a separable bilateral blur. Options: `radius`
 * (8), `roughnessBasedRadius` (true), `affectSmoothSurfaces` (false) and `minSmoothness` (0, HDRP ships 0.9).
 *
 * @augments DenoiseLabNode
 */
class HDRPReflectionLabNode extends DenoiseLabNode {

	static get type() {

		return 'HDRPReflectionLabNode';

	}

	/**
	 * @param {Object} inputs - The texture nodes of the frame.
	 * @param {Object} [options={}] - `mode` and the options of that mode.
	 */
	constructor( inputs, options = {} ) {

		super( inputs, options );

		this.setOutput( options.mode === 'raytraced' ? this._rayTraced( options ) : this._ssr( options ) );

	}

	// ScreenSpaceReflections.compute, MAIN_ACC without world speed rejection

	_ssr( { accumulationFactor = 0.75, speedRejection = 0.5, speedSurface = true, speedTarget = true, missMotion = true } ) {

		const inputs = this.inputs;
		const amount = Math.pow( 2, - 7 * accumulationFactor );

		// HDRP stores motion in UV units
		const speedAt = ( texel ) => inputs.velocity.load( texel ).xy.mul( 0.5 ).length();

		const accumulate = this.pass( 'accumulate', () => {

			const texel = this.texel.toVar();
			const guide = this.loadGuide( texel );
			const result = inputs.color.load( texel ).toVar();

			If( guide.depth.greaterThan( 0 ), () => {

				const speed = float( 0 ).toVar();

				if ( speedSurface === true ) speed.addAssign( speedAt( texel ) );

				if ( speedTarget === true ) {

					// HDRP reads the motion at the pixel the ray hit, here that pixel is estimated along the mirror direction

					const hitDistance = inputs.hitDistance.load( texel ).r.toVar();
					const position = this.worldPosition( this.uv, guide.depth ).toVar();
					const view = normalize( position.sub( this.cameraPosition ) ).toVar();
					const direction = reflect( view, guide.normal ).toVar();

					If( hitDistance.greaterThan( 0 ).and( hitDistance.lessThan( ENV_RAY_LENGTH_THRESHOLD ) ), () => {

						const rayLength = hitDistance.div( getSpecularDominantFactor( guide.normal.dot( view.negate() ).max( 0 ), guide.roughness ).max( 1e-3 ) );
						const hitUV = this.project( position.add( direction.mul( rayLength ) ), false ).xy;

						speed.addAssign( speedAt( this.clampTexel( ivec2( hitUV.mul( this.resolution ) ) ) ) );

					} ).ElseIf( missMotion === true, () => {

						// a miss shows the environment, which moves on screen with the rotation of the camera

						const now = this.project( this.cameraPosition.add( direction.mul( this.cameraFar ) ), false ).toVar();
						const before = this.project( this.previousCameraPosition.add( direction.mul( this.cameraFar ) ), true ).toVar();

						speed.addAssign( now.z.greaterThan( 0 ).and( before.z.greaterThan( 0 ) ).select( now.xy.sub( before.xy ).length(), 0 ) );

					} );

				}

				// 128 / ( 0.5 * 0.2 ) is HDRP's constant, the history is not used in the first frames of a camera

				const rejection = speed.mul( 128 / ( 0.5 * 0.2 ) * Math.min( Math.max( speedRejection, 0 ), 1 ) ).saturate();
				const blend = this.frame.lessThan( 4 ).select( 1, mix( amount, 1, rejection ) );

				result.assign( mix( accumulate.previous().load( texel ), result, blend ) );

			} );

			return result;

		}, { history: true } );

		return accumulate.texture();

	}

	// ReflectionDenoiser.compute: TemporalAccumulation, then BilateralFilter vertically and horizontally

	_rayTraced( { radius = 8, roughnessBasedRadius = true, affectSmoothSurfaces = false, minSmoothness = 0 } ) {

		const inputs = this.inputs;

		// the history is the result of this pass, before the blur, with the sample count next to it

		const temporal = this.pass( 'temporal', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const guide = this.loadGuide( texel );
			const current = inputs.color.load( texel ).toVar();

			const result = current.toVar();
			const count = float( 0 ).toVar();

			const filter = () => {

				const velocity = inputs.velocity.load( texel ).xy.mul( vec2( 0.5, - 0.5 ) ).toVar();
				const historyUV = uv.sub( velocity ).toVar();

				const history = this.bilinear( ( tap ) => temporal.previous( 0 ).load( tap ), historyUV ).toVar();
				const historyCount = this.bilinear( ( tap ) => temporal.previous( 1 ).load( tap ).r, historyUV ).toVar();
				const historyDepth = this.bilinear( ( tap ) => this.loadGuide( tap, true ).depth, historyUV ).toVar();

				// the history has to be on screen, not the background and within a few pixels of the surface in the world

				const position = this.worldPosition( uv, guide.depth ).toVar();
				const offset = position.sub( this.cameraPosition ).toVar();
				const pixelSpread = float( 2 ).div( this.cameraProjectionMatrix.element( 1 ).element( 1 ).mul( min( this.resolution.x, this.resolution.y ) ) );
				const footprint = pixelSpread.mul( offset.length() ).div( guide.normal.dot( normalize( offset ) ).abs().max( 1e-6 ) );
				const maxRadius = max( 0.1, footprint.mul( 4 ) );

				const valid = historyUV.x.greaterThanEqual( 0 ).and( historyUV.y.greaterThanEqual( 0 ) ).and( historyUV.x.lessThan( 1 ) ).and( historyUV.y.lessThan( 1 ) )
					.and( historyDepth.greaterThan( 0 ) )
					.and( this.worldPosition( historyUV, historyDepth, true ).sub( position ).length().lessThanEqual( maxRadius ) ).toVar();

				If( guide.roughness.greaterThan( 0.5 ), () => {

					// rough: a running average, the count jumps to 8 after the second frame as in the source

					If( valid.and( historyCount.notEqual( 0 ) ), () => {

						const factor = historyCount.greaterThanEqual( 8 ).select( 0.93, historyCount.div( historyCount.add( 1 ) ) );

						result.assign( mix( current, history, factor ) );
						count.assign( max( historyCount.add( 1 ), 8 ) );

					} ).Else( () => {

						count.assign( 1 );

					} );

				} ).Else( () => {

					// glossy: the history is clipped to the two diagonal neighbors in tonemapped space

					const topLeft = inputs.color.load( this.clampTexel( texel.sub( ivec2( 1, 1 ) ) ) ).toVar();
					const bottomRight = inputs.color.load( this.clampTexel( texel.add( ivec2( 1, 1 ) ) ) ).toVar();
					const clamped = current.clamp( 0, CLAMP_MAX ).toVar();
					const average = tonemap( topLeft.add( bottomRight ).mul( 4 ).sub( current.mul( 2 ) ).add( clamped ).div( 7 ) ).toVar();
					const color = tonemap( clamped ).toVar();

					topLeft.assign( tonemap( topLeft ) );
					bottomRight.assign( tonemap( bottomRight ) );

					const colorLuma = luma( color ).toVar();
					const nudge = mix( 4, 0.25, velocity.length().mul( 100 ).saturate() ).mul( luma( average ).sub( colorLuma ).abs() ).toVar();
					const minimum = min( bottomRight, topLeft ).sub( nudge ).toVar();
					const maximum = max( topLeft, bottomRight ).add( nudge ).toVar();

					// DirectClipToAABB

					const center = maximum.add( minimum ).mul( 0.5 ).toVar();
					const extents = maximum.sub( minimum ).mul( 0.5 ).add( 1e-6 );
					const delta = tonemap( history ).sub( center ).toVar();
					const unit = delta.div( extents ).abs().toVar();
					const clipped = center.add( delta.div( max( unit.x, unit.y, unit.z, unit.w ).max( 1 ) ) ).toVar();

					// feedback from the luminance difference

					const clippedLuma = luma( clipped ).toVar();
					const weight = colorLuma.sub( clippedLuma ).abs().div( max( colorLuma, clippedLuma, 0.2 ) ).oneMinus().toVar();
					const feedback = mix( 0.96, 0.91, weight.mul( weight ) );

					result.assign( valid.select( tonemapInvert( mix( color, clipped, feedback ) ).clamp( 0, CLAMP_MAX ), current ) );

				} );

			};

			If( guide.depth.greaterThan( 0 ), () => {

				if ( affectSmoothSurfaces === true ) {

					filter();

				} else {

					// mirrors are left as they are

					If( guide.roughness.oneMinus().greaterThan( 0.99 ), () => {

						count.assign( 1 );

					} ).Else( filter );

				}

			} );

			return [ result, vec4( count, 0, 0, 1 ) ];

		}, { count: 2, history: true } );

		const bilateral = ( name, source, axis ) => this.pass( name, () => {

			const texel = this.texel.toVar();
			const center = this.loadGuide( texel );
			const result = source.load( texel ).toVar();

			If( center.depth.greaterThan( 0 ).and( center.roughness.oneMinus().greaterThanEqual( minSmoothness ) ), () => {

				const position = this.worldPosition( this.uv, center.depth ).toVar();
				const NoV = center.normal.dot( normalize( this.cameraPosition.sub( position ) ) ).saturate();

				// ponytail: fit of HDRP's ReflectionKernelMapping texture (RMS error 0.04, its two channels agree), embed the texture if its 1/8 steps matter
				const scale = roughnessBasedRadius ? center.roughness.sub( NoV.mul( 0.025 ) ).div( NoV.mul( 0.03 ).add( 0.145 ) ).saturate() : float( 1 );
				const filterRadius = scale.mul( radius ).toVar();
				const sigma = filterRadius.mul( 0.9 ).max( 1e-3 ).toVar();
				const effectiveRadius = int( min( sigma.mul( 2 ), filterRadius ) ).toVar();

				const sum = vec4( 0 ).toVar();
				const weightSum = float( 0 ).toVar();

				Loop( 2 * radius + 1, ( { i } ) => {

					const offset = int( i ).sub( radius ).toVar();
					const tap = texel.add( ivec2( axis[ 0 ], axis[ 1 ] ).mul( offset ) ).toVar();

					If( offset.abs().lessThanEqual( effectiveRadius ).and( this.inside( tap ) ), () => {

						const guide = this.loadGuide( tap );

						If( guide.depth.greaterThan( 0 ).and( guide.roughness.oneMinus().greaterThanEqual( minSmoothness ) ), () => {

							// ComputeBilateralWeight: depth, normal, plane and roughness

							const delta = position.sub( this.worldPosition( vec2( tap ).add( 0.5 ).div( this.resolution ), guide.depth ) ).toVar();
							const distance = delta.length().toVar();
							const planeError = max( delta.dot( guide.normal ).abs(), delta.dot( center.normal ).abs() );

							const depthWeight = guide.depth.sub( center.depth ).abs().div( this.cameraFar ).oneMinus().max( 0 );
							const normalWeight = guide.normal.dot( center.normal ).max( 0 ).pow( 4 );
							const planeWeight = distance.lessThan( 0.01 ).select( 1, planeError.mul( 2 ).div( distance.max( 1e-6 ) ).oneMinus().max( 0 ).pow2() );
							const roughnessWeight = guide.roughness.sub( center.roughness ).abs().oneMinus().max( 0 );
							const gaussian = exp( float( offset ).div( sigma ).pow2().negate() );

							const weight = offset.equal( 0 ).select( 1, gaussian.mul( depthWeight ).mul( normalWeight ).mul( planeWeight ).mul( roughnessWeight ) ).toVar();

							sum.addAssign( source.load( tap ).mul( weight ) );
							weightSum.addAssign( weight );

						} );

					} );

				} );

				result.assign( sum.div( weightSum ) );

			} );

			return result;

		} );

		const vertical = bilateral( 'bilateralV', temporal.texture( 0 ), [ 0, 1 ] );

		return bilateral( 'bilateralH', vertical.texture(), [ 1, 0 ] ).texture();

	}

}

// k_PreBlurRands, k_BlurRands and k_PostBlurRands of ReblurDenoiser.cs, the angle of the kernel per frame
const ROTATIONS = {
	pre: [ 0.840188, 0.394383, 0.783099, 0.79844, 0.911647, 0.197551, 0.335223, 0.76823, 0.277775, 0.55397, 0.477397, 0.628871, 0.364784, 0.513401, 0.95223, 0.916195, 0.635712, 0.717297, 0.141603, 0.606969, 0.0163006, 0.242887, 0.137232, 0.804177, 0.156679, 0.400944, 0.12979, 0.108809, 0.998924, 0.218257, 0.512932, 0.839112 ],
	blur: [ 0.61264, 0.296032, 0.637552, 0.524287, 0.493583, 0.972775, 0.292517, 0.771358, 0.526745, 0.769914, 0.400229, 0.891529, 0.283315, 0.352458, 0.807725, 0.919026, 0.0697553, 0.949327, 0.525995, 0.0860558, 0.192214, 0.663227, 0.890233, 0.348893, 0.0641713, 0.020023, 0.457702, 0.0630958, 0.23828, 0.970634, 0.902208, 0.85092 ],
	post: [ 0.266666, 0.53976, 0.375207, 0.760249, 0.512535, 0.667724, 0.531606, 0.0392803, 0.437638, 0.931835, 0.93081, 0.720952, 0.284293, 0.738534, 0.639979, 0.354049, 0.687861, 0.165974, 0.440105, 0.880075, 0.829201, 0.330337, 0.228968, 0.893372, 0.35036, 0.68667, 0.956468, 0.58864, 0.657304, 0.858676, 0.43956, 0.92397 ]
};

// k_PoissonDiskSamples of ReBlur_BlurUtilities.hlsl: x, y and the normalized radius
const DIAGONAL = 0.25 * Math.SQRT2;
const POISSON_DISK = [[ - 1, 0, 1 ], [ 0, 1, 1 ], [ 1, 0, 1 ], [ 0, - 1, 1 ], [ - DIAGONAL, DIAGONAL, 0.5 ], [ DIAGONAL, DIAGONAL, 0.5 ], [ DIAGONAL, - DIAGONAL, 0.5 ], [ - DIAGONAL, - DIAGONAL, 0.5 ]];

const toYCoCg = ( color ) => vec4( dot( color.rgb, vec3( 0.25, 0.5, 0.25 ) ), dot( color.rgb, vec3( 0.5, 0, - 0.5 ) ), dot( color.rgb, vec3( - 0.25, 0.5, - 0.25 ) ), color.a );
const fromYCoCg = ( color ) => vec4( color.x.add( color.y ).sub( color.z ), color.x.add( color.z ), color.x.sub( color.y ).sub( color.z ), color.a );

// Metal rounds a half float write down, a quarter of a step more makes it round to nearest as on the platforms of HDRP
const toHalf = ( color ) => color.mul( 1 + 2 ** - 12 );

// GetSpecMagicCurve2 of ReBlur_Utilities.hlsl
const specMagicCurve = ( roughness ) => atan( roughness.pow2().mul( 0.987 / 0.013 ) ).div( Math.atan( 0.987 / 0.013 ) ).saturate();

// HitDistanceAttenuation of ReBlur_Utilities.hlsl
const hitDistanceAttenuation = ( roughness, cameraDistance, hitDistance ) => mix( roughness.mul( 0.5 ), 1, hitDistance.div( hitDistance.add( cameraDistance ) ) );

// ValidateHistory of TemporalFilter.compute, the same test as in the temporal pass of 'raytraced'
const validateHistory = ( lab, texel, uv, guide ) => {

	const velocity = lab.inputs.velocity.load( texel ).xy.mul( vec2( 0.5, - 0.5 ) ).toVar();
	const historyUV = uv.sub( velocity ).toVar();
	const historyDepth = lab.bilinear( ( tap ) => lab.loadGuide( tap, true ).depth, historyUV ).toVar();

	const position = lab.worldPosition( uv, guide.depth ).toVar();
	const offset = position.sub( lab.cameraPosition ).toVar();
	const pixelSpread = float( 2 ).div( lab.cameraProjectionMatrix.element( 1 ).element( 1 ).mul( min( lab.resolution.x, lab.resolution.y ) ) );
	const footprint = pixelSpread.mul( offset.length() ).div( guide.normal.dot( normalize( offset ) ).abs().max( 1e-6 ) );
	const maxRadius = max( 0.1, footprint.mul( 4 ) );

	const valid = historyUV.x.greaterThanEqual( 0 ).and( historyUV.y.greaterThanEqual( 0 ) ).and( historyUV.x.lessThan( 1 ) ).and( historyUV.y.lessThan( 1 ) )
		.and( historyDepth.greaterThan( 0 ) )
		.and( lab.worldPosition( historyUV, historyDepth, true ).sub( position ).length().lessThanEqual( maxRadius ) ).toVar();

	return { valid, velocity, uv: historyUV, position };

};

/**
 * The ReBlur denoiser of the ray traced reflections of Unity HDRP (`ReblurDenoiser.cs`), `mode: 'reblur'` of the lab.
 *
 * The passes run in the order of the source: PreBlur, TemporalAccumulation, MipGeneration, HistoryFix, Blur (its
 * result is the history of the accumulation), TemporalStabilization and PostBlur. Options, with the defaults of the
 * reflection volume and of the shaders: `denoiserRadius` (0.75), `antiFlickeringStrength` (1), `historyValidity` (1),
 * `maxAccumulatedFrames` (32), `historyFixFrames` (4), `mipCount` (4), `preBlurRadius` (20 pixels), `blurRadius`
 * (0.04 world units), `postBlurRadius` (15 pixels), `minSmoothness` (0, HDRP ships 0.9) and `missDistance` (50, the
 * ray length HDRP stores for a miss).
 *
 * @augments DenoiseLabNode
 */
class HDRPReblurLabNode extends DenoiseLabNode {

	static get type() {

		return 'HDRPReblurLabNode';

	}

	/**
	 * @param {Object} inputs - The texture nodes of the frame.
	 * @param {Object} [options={}] - The options of the denoiser.
	 */
	constructor( inputs, options = {} ) {

		super( inputs, options );

		const {
			denoiserRadius = 0.75, antiFlickeringStrength = 1, historyValidity = 1, maxAccumulatedFrames = 32, historyFixFrames = 4, mipCount = 4,
			preBlurRadius = 20, blurRadius = 0.04, postBlurRadius = 15, minSmoothness = 0, missDistance = 50
		} = options;

		// the scales ReblurDenoiser.cs gives to the two sliders of the volume
		const radiusScale = 0.5 + 0.5 * denoiserRadius;
		const antiFlicker = 3.5 * antiFlickeringStrength;

		this._rotations = { pre: uniform( 0 ), blur: uniform( 0 ), post: uniform( 0 ) };

		// RotateVector with the rotator of EvaluateRotator
		const rotate = ( angle, x, y ) => vec2( cos( angle ).mul( x ).add( sin( angle ).mul( y ) ), cos( angle ).mul( y ).sub( sin( angle ).mul( x ) ) );

		// TapBilateralData: hasReflection is "not the background, not unlit and traced"
		const surface = ( texel ) => {

			const guide = this.loadGuide( texel );
			const position = this.worldPosition( vec2( texel ).add( 0.5 ).div( this.resolution ), guide.depth ).toVar();
			const hasReflection = guide.depth.greaterThan( 0 ).and( guide.roughness.oneMinus().greaterThanEqual( minSmoothness ) );

			return { normal: guide.normal.toVar(), depth: guide.depth, roughness: guide.roughness, position, hasReflection };

		};

		// ComputeBilateralWeight of BilateralFilter.hlsl: depth, normal, plane and roughness
		const bilateralWeight = ( center, tap ) => {

			const delta = center.position.sub( tap.position ).toVar();
			const distance = delta.length().toVar();
			const planeError = max( delta.dot( tap.normal ).abs(), delta.dot( center.normal ).abs() );

			const depthWeight = tap.depth.sub( center.depth ).abs().div( this.cameraFar ).oneMinus().max( 0 );
			const normalWeight = tap.normal.dot( center.normal ).max( 0 ).pow( 4 );
			const planeWeight = distance.lessThan( 0.01 ).select( 1, planeError.mul( 2 ).div( distance.max( 1e-6 ) ).oneMinus().max( 0 ).pow2() );
			const roughnessWeight = tap.roughness.sub( center.roughness ).abs().oneMinus().max( 0 );

			return depthWeight.mul( normalWeight ).mul( planeWeight ).mul( roughnessWeight );

		};

		// HDRP stores the length of the ray, the lab its length times the specular dominant factor and a sentinel for a miss
		const rayLength = ( texel, tap ) => {

			const hitDistance = inputs.hitDistance.load( texel ).r.toVar();
			const NoV = tap.normal.dot( normalize( this.cameraPosition.sub( tap.position ) ) ).saturate();

			return hitDistance.greaterThanEqual( ENV_RAY_LENGTH_THRESHOLD ).select( missDistance, hitDistance.div( getSpecularDominantFactor( NoV, tap.roughness ).max( 1e-3 ) ) );

		};

		// the loop of PreBlur, Blur and PostBlur: eight taps on a disk, the center is not one of them
		const diskBlur = ( center, tapUV, load, color, distance ) => {

			const sum = vec4( 0 ).toVar();
			const distanceSum = float( 0 ).toVar();
			const weightSum = float( 0 ).toVar();

			for ( const [ x, y, radius ] of POISSON_DISK ) {

				const uv = tapUV( x, y ).toVar();

				If( uv.x.greaterThanEqual( 0 ).and( uv.y.greaterThanEqual( 0 ) ).and( uv.x.lessThanEqual( 1 ) ).and( uv.y.lessThanEqual( 1 ) ), () => {

					const tapTexel = this.clampTexel( ivec2( uv.mul( this.resolution ) ) ).toVar();
					const tap = surface( tapTexel );

					If( tap.hasReflection, () => {

						const weight = bilateralWeight( center, tap ).mul( Math.exp( - 0.66 * radius * radius ) ).toVar();
						const signal = load( tapTexel, tap );

						sum.addAssign( signal.color.mul( weight ) );
						distanceSum.addAssign( signal.distance.mul( weight ) );
						weightSum.addAssign( weight );

					} );

				} );

			}

			If( weightSum.greaterThan( 0 ), () => {

				color.assign( sum.div( weightSum ) );
				distance.assign( distanceSum.div( weightSum ) );

			} );

		};

		const fromPass = ( pass ) => ( texel ) => ( { color: pass.texture( 0 ).load( texel ), distance: pass.texture( 1 ).load( texel ).r } );

		// ReBlur_PreBlur.compute: a wide blur of the input in screen space

		const preBlur = this.pass( 'preBlur', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const center = surface( texel );
			const color = vec4( 0 ).toVar();
			const distance = float( - 1 ).toVar();

			If( center.hasReflection, () => {

				color.assign( inputs.color.load( texel ) );
				distance.assign( rayLength( texel, center ) );

				const radius = specMagicCurve( center.roughness ).mul( preBlurRadius * radiusScale )
					.mul( hitDistanceAttenuation( center.roughness, center.position.sub( this.cameraPosition ).length(), distance ) ).toVar();

				diskBlur( center, ( x, y ) => uv.add( rotate( this._rotations.pre, x, y ).mul( radius ).div( this.resolution ) ),
					( tapTexel, tap ) => ( { color: inputs.color.load( tapTexel ), distance: rayLength( tapTexel, tap ) } ), color, distance );

			} );

			return [ toHalf( color ), vec4( distance, 0, 0, 1 ) ];

		}, { count: 2 } );

		// ReBlur_TemporalAccumulation.compute: the history is read at one texel by the motion of the surface, the
		// number of frames follows GetSpecAccumSpeed and is stored as an integer. Its virtual motion branch has no effect.

		const accumulation = this.pass( 'temporalAccumulation', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const center = surface( texel );
			const color = preBlur.texture( 0 ).load( texel ).toVar();
			const distance = preBlur.texture( 1 ).load( texel ).r.toVar();
			const frames = float( 0 ).toVar();

			If( center.depth.greaterThan( 0 ), () => {

				const history = validateHistory( this, texel, uv, center );

				If( history.valid.and( bool( historyValidity !== 0 ) ), () => {

					const historyTexel = ivec2( history.uv.mul( this.resolution ) ).toVar();
					const view = normalize( this.cameraPosition.sub( center.position ) ).toVar();
					const NoV = center.normal.dot( view ).abs();

					// ComputeParallax: the tangent of the angle between the two view directions
					const previousPosition = this.worldPosition( history.uv, this.loadGuide( historyTexel, true ).depth, true );
					const cosine = view.dot( normalize( this.previousCameraPosition.sub( previousPosition ) ) ).saturate().toVar();
					const parallax = cosine.pow2().oneMinus().sqrt().div( cosine.max( 1e-6 ) );

					// GetSpecAccumSpeed
					const a = NoV.oneMinus().saturate().sqrt();
					const b = center.roughness.pow2().add( 1.1 );
					const powerScale = parallax.mul( b.add( a ).div( b.sub( a ) ) ).add( 1 );
					const speed = exp2( center.roughness.pow2().mul( - 200 ) ).oneMinus().mul( center.roughness.saturate().pow( powerScale ) ).mul( maxAccumulatedFrames );

					const count = min( speed, accumulation.previous( 1 ).load( historyTexel ).g.add( 1 ), maxAccumulatedFrames ).toVar();
					const blend = count.add( 1 ).reciprocal().toVar();

					color.assign( mix( blur.previous( 0 ).load( historyTexel ), color, blend ) );
					distance.assign( mix( blur.previous( 1 ).load( historyTexel ).r, distance, blend ) );
					frames.assign( count.floor() );

				} );

			} );

			return [ toHalf( color ), vec4( distance, frames, 0, 1 ) ];

		}, { count: 2, history: true } );

		// ReBlur_MipGeneration.compute: each level averages the texels of the level above that are close to its
		// depth, the farthest of the four as in the depth pyramid of HDRP. The first level is the accumulation.

		const levels = [ {
			color: ( texel ) => accumulation.texture( 0 ).load( texel ),
			distance: ( texel ) => accumulation.texture( 1 ).load( texel ).r,
			depth: ( texel ) => this.loadGuide( texel ).depth.equal( 0 ).select( this.cameraFar, this.loadGuide( texel ).depth ),
			size: () => ivec2( this.resolution )
		} ];

		for ( let level = 1; level < mipCount; level ++ ) {

			const upper = levels[ level - 1 ];
			const scale = 1 / 2 ** level;

			const mip = this.pass( `mip${ level }`, () => {

				const origin = this.texel.mul( 2 ).toVar();

				const taps = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]].map( ( [ x, y ] ) => {

					const texel = origin.add( ivec2( x, y ) ).min( upper.size().sub( 1 ) ).toVar();

					return { color: upper.color( texel ).toVar(), distance: upper.distance( texel ).toVar(), depth: upper.depth( texel ).toVar() };

				} );

				const depth = max( taps[ 0 ].depth, taps[ 1 ].depth, max( taps[ 2 ].depth, taps[ 3 ].depth ) ).toVar();
				const sum = vec4( 0 ).toVar();
				const distanceSum = float( 0 ).toVar();
				const weightSum = float( 0 ).toVar();

				for ( const tap of taps ) {

					const weight = tap.depth.sub( depth ).abs().lessThan( depth.mul( 0.1 ) ).and( tap.distance.greaterThanEqual( 0 ) ).select( 1, 0 ).toVar();

					sum.addAssign( tap.color.mul( weight ) );
					distanceSum.addAssign( tap.distance.mul( weight ) );
					weightSum.addAssign( weight );

				}

				const color = taps[ 0 ].color.add( taps[ 1 ].color ).add( taps[ 2 ].color ).add( taps[ 3 ].color ).mul( 0.25 ).toVar();
				const distance = taps[ 0 ].distance.add( taps[ 1 ].distance ).add( taps[ 2 ].distance ).add( taps[ 3 ].distance ).mul( 0.25 ).toVar();

				If( weightSum.greaterThan( 0 ), () => {

					color.assign( sum.div( weightSum ) );
					distance.assign( distanceSum.div( weightSum ) );

				} );

				return [ toHalf( color ), vec4( distance, depth, 0, 1 ) ];

			}, { count: 2, scale } );

			levels.push( {
				color: ( texel ) => mip.texture( 0 ).load( texel ),
				distance: ( texel ) => mip.texture( 1 ).load( texel ).r,
				depth: ( texel ) => mip.texture( 1 ).load( texel ).g,
				size: () => ivec2( this.resolution.mul( scale ).ceil() )
			} );

		}

		// ReBlur_HistoryFix.compute: a short history is replaced by 3x3 texels of a level chosen by its length and the roughness

		const historyFix = this.pass( 'historyFix', () => {

			const texel = this.texel.toVar();
			const guide = this.loadGuide( texel );
			const color = accumulation.texture( 0 ).load( texel ).toVar();
			const data = accumulation.texture( 1 ).load( texel ).toVar();
			const distance = data.r.toVar();
			const normalized = data.g.div( historyFixFrames ).saturate().toVar();

			If( guide.depth.greaterThan( 0 ).and( normalized.lessThan( 1 ) ), () => {

				const mipLevel = int( min( mipCount - 1, normalized.oneMinus().mul( guide.roughness ).mul( mipCount ) ) ).toVar();
				const sum = vec4( 0 ).toVar();
				const distanceSum = float( 0 ).toVar();
				const weightSum = float( 0 ).toVar();

				levels.forEach( ( level, index ) => {

					If( mipLevel.equal( index ), () => {

						const origin = texel.div( ivec2( 2 ** index, 2 ** index ) ).toVar();
						const size = level.size().toVar();

						for ( let y = - 1; y <= 1; y ++ ) {

							for ( let x = - 1; x <= 1; x ++ ) {

								const tap = origin.add( ivec2( x, y ) ).toVar();

								If( tap.x.greaterThanEqual( 0 ).and( tap.y.greaterThanEqual( 0 ) ).and( tap.x.lessThan( size.x ) ).and( tap.y.lessThan( size.y ) ), () => {

									const tapDistance = level.distance( tap ).toVar();
									const valid = level.depth( tap ).sub( guide.depth ).abs().lessThan( guide.depth.mul( 0.1 ) ).and( tapDistance.greaterThanEqual( 0 ) );
									const weight = valid.select( Math.exp( - ( x * x + y * y ) ), 0 ).toVar();

									sum.addAssign( level.color( tap ).mul( weight ) );
									distanceSum.addAssign( tapDistance.mul( weight ) );
									weightSum.addAssign( weight );

								} );

							}

						}

					} );

				} );

				If( weightSum.greaterThan( 0 ), () => {

					color.assign( sum.div( weightSum ) );
					distance.assign( distanceSum.div( weightSum ) );

				} );

			} );

			return [ toHalf( color ), vec4( distance, 0, 0, 1 ) ];

		}, { count: 2 } );

		// ReBlur_Blur.compute: a blur in the world around the specular dominant direction, smaller with a longer
		// history. Its result is the history of the accumulation.

		const blur = this.pass( 'blur', () => {

			const texel = this.texel.toVar();
			const center = surface( texel );
			const color = vec4( 0 ).toVar();
			const distance = float( 1 ).toVar();

			If( center.depth.greaterThan( 0 ), () => {

				color.assign( historyFix.texture( 0 ).load( texel ) );
				distance.assign( historyFix.texture( 1 ).load( texel ).r );

				const toCamera = this.cameraPosition.sub( center.position ).toVar();
				const cameraDistance = toCamera.length().toVar();
				const normal = center.normal;
				const roughness = center.roughness;

				// GetSpecularDominantDirection
				const view = toCamera.div( cameraDistance ).toVar();
				const dominant = normalize( mix( normal, reflect( view.negate(), normal ), getSpecularDominantFactor( normal.dot( view ).abs(), roughness ) ) ).toVar();

				const radius = specMagicCurve( roughness ).mul( blurRadius * radiusScale )
					.mul( mix( 1, 0.1, accumulation.texture( 1 ).load( texel ).g.div( maxAccumulatedFrames ) ) )
					.mul( hitDistanceAttenuation( roughness, cameraDistance, distance ) )
					.mul( cameraDistance.sub( 0.03 ).div( 0.05 ).saturate() ).toVar();

				// GetKernelBasis, called with the dominant direction as the view direction. The frame is GetLocalFrame.
				const sign = normal.z.greaterThanEqual( 0 ).select( 1, - 1 ).toVar();
				const k = sign.add( normal.z ).reciprocal().toVar();
				const tangent = vec3( normal.x.mul( normal.x ).mul( sign ).mul( k ).sub( 1 ), sign.mul( normal.x ).mul( normal.y ).mul( k ), normal.x.mul( sign ) ).toVar();
				const bitangent = vec3( normal.x.mul( normal.y ).mul( k ), normal.y.mul( normal.y ).mul( k ).sub( sign ), normal.y ).toVar();

				const NoV = normal.dot( dominant ).abs().toVar();
				const direction = normalize( mix( normal, reflect( dominant.negate(), normal ), getSpecularDominantFactor( NoV, roughness ) ) ).toVar();

				If( normal.dot( direction ).abs().lessThan( 0.999 ).and( roughness.notEqual( 1 ) ), () => {

					const reflected = reflect( direction.negate(), normal ).toVar();
					const across = normalize( cross( normal, reflected ) ).toVar();

					bitangent.assign( cross( reflected, across ) );
					tangent.assign( across.mul( mix( 1, roughness, NoV.oneMinus().saturate().sqrt() ) ) );

				} );

				// GetKernelSampleCoordinates
				const tapUV = ( x, y ) => {

					const offset = rotate( this._rotations.blur, x, y ).mul( radius ).toVar();

					return this.project( center.position.add( tangent.mul( offset.x ) ).add( bitangent.mul( offset.y ) ), false ).xy;

				};

				diskBlur( center, tapUV, fromPass( historyFix ), color, distance );

			} );

			return [ toHalf( color ), vec4( distance, 0, 0, 1 ) ];

		}, { count: 2, history: true } );

		// ReBlur_TemporalStabilization.compute: the result is its own history, clipped to the variance of the 3x3
		// texels of the blur in YCoCg (VarianceNeighbourhood and DirectClipToAABB of TemporalAntialiasing.hlsl)

		const stabilization = this.pass( 'temporalStabilization', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const center = surface( texel );
			const color = vec4( 0 ).toVar();
			const distance = float( - 1 ).toVar();

			If( center.hasReflection, () => {

				color.assign( blur.texture( 0 ).load( texel ) );
				distance.assign( blur.texture( 1 ).load( texel ).r );

				const history = validateHistory( this, texel, uv, center );

				If( history.valid.and( bool( historyValidity !== 0 ) ), () => {

					const historyTexel = ivec2( history.uv.mul( this.resolution ) ).toVar();
					const central = toYCoCg( color ).toVar();
					const centralDistance = distance.toVar();

					// the neighbors of another depth or without a reflection count as the center

					const moment1 = central.toVar();
					const moment2 = central.mul( central ).toVar();
					const distanceMoment1 = centralDistance.toVar();

					for ( let y = - 1; y <= 1; y ++ ) {

						for ( let x = - 1; x <= 1; x ++ ) {

							if ( x === 0 && y === 0 ) continue;

							const tapTexel = this.clampTexel( texel.add( ivec2( x, y ) ) ).toVar();
							const tap = this.loadGuide( tapTexel );
							const valid = tap.depth.greaterThan( 0 ).and( tap.roughness.oneMinus().greaterThanEqual( minSmoothness ) )
								.and( tap.depth.sub( center.depth ).abs().lessThanEqual( center.depth.mul( 0.2 ) ) ).toVar();

							const value = valid.select( toYCoCg( blur.texture( 0 ).load( tapTexel ) ), central ).toVar();
							const valueDistance = valid.select( blur.texture( 1 ).load( tapTexel ).r, centralDistance ).toVar();

							moment1.addAssign( value );
							moment2.addAssign( value.mul( value ) );
							distanceMoment1.addAssign( valueDistance );

						}

					}

					moment1.divAssign( 9 );
					moment2.divAssign( 9 );
					distanceMoment1.divAssign( 9 );

					// the box grows with the anti flickering when still and shrinks under motion

					const motion = history.velocity.mul( this.resolution ).length().toVar();
					const attenuation = hitDistanceAttenuation( center.roughness, center.position.sub( this.cameraPosition ).length(), centralDistance );
					const localAntiFlicker = attenuation.mul( antiFlicker ).mul( mix( 0.8, 2.25, motion.mul( 2 ).oneMinus().saturate() ) );
					const deviations = mix( localAntiFlicker.add( 1.5 ), 0.75, motion.div( 50 ).saturate() ).toVar();

					const extents = moment2.sub( moment1.mul( moment1 ) ).abs().sqrt().mul( deviations ).toVar();

					// the color decides the clip, the coverage and the distance follow it

					const previous = toYCoCg( stabilization.previous( 0 ).load( historyTexel ) ).toVar();
					const previousDistance = stabilization.previous( 1 ).load( historyTexel ).r.toVar();
					const unit = previous.xyz.sub( moment1.xyz ).div( extents.xyz.max( 1e-7 ) ).abs().toVar();
					const scale = max( unit.x, unit.y, unit.z ).max( 1 ).reciprocal().toVar();

					previous.assign( moment1.add( previous.sub( moment1 ).mul( scale ) ) );
					previousDistance.assign( distanceMoment1.add( previousDistance.sub( distanceMoment1 ).mul( scale ) ) );

					// a mirror follows the input, its box is too large to clip anything

					const keep = smoothstep( 0, 0.06, center.roughness ).toVar();

					color.assign( fromYCoCg( mix( central, previous, keep ) ) );
					distance.assign( mix( centralDistance, previousDistance, keep ) );

				} );

			} );

			return [ toHalf( color ), vec4( distance, 0, 0, 1 ) ];

		}, { count: 2, history: true } );

		// ReBlur_PostBlur.compute: a blur in screen space of the stabilized signal, smaller with a longer history

		const postBlur = this.pass( 'postBlur', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const center = surface( texel );
			const color = vec4( 0 ).toVar();

			If( center.depth.greaterThan( 0 ), () => {

				const distance = stabilization.texture( 1 ).load( texel ).r.toVar();

				color.assign( stabilization.texture( 0 ).load( texel ) );

				const radius = specMagicCurve( center.roughness ).mul( postBlurRadius * radiusScale )
					.mul( accumulation.texture( 1 ).load( texel ).g.div( maxAccumulatedFrames ).saturate().oneMinus() )
					.mul( hitDistanceAttenuation( center.roughness, center.position.sub( this.cameraPosition ).length(), distance ) ).toVar();

				diskBlur( center, ( x, y ) => uv.add( rotate( this._rotations.post, x, y ).mul( radius ).div( this.resolution ) ), fromPass( stabilization ), color, distance );

			} );

			return toHalf( color );

		} );

		this.setOutput( postBlur.texture() );

	}

	beforePasses() {

		const index = this.frame.value % 32;

		this._rotations.pre.value = ROTATIONS.pre[ index ];
		this._rotations.blur.value = ROTATIONS.blur[ index ];
		this._rotations.post.value = ROTATIONS.post[ index ];

	}

}

export default HDRPReflectionLabNode;

/**
 * TSL function for the Unity HDRP reflection filters of the lab.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame.
 * @param {Object} [options] - `mode` ('ssr', 'raytraced' or 'reblur') and the options of that mode.
 * @return {HDRPReflectionLabNode|HDRPReblurLabNode}
 */
export const hdrpReflectionLab = ( inputs, options = {} ) => options.mode === 'reblur' ? new HDRPReblurLabNode( inputs, options ) : new HDRPReflectionLabNode( inputs, options );
