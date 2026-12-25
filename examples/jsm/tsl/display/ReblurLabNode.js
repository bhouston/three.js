// Research port of REBLUR specular from NVIDIA Real-Time Denoisers (NRD) 4.18.1, for the SSR denoiser lab only.
// Derived from NRD, which is under the NVIDIA RTX SDKs License: not for upstream, do not redistribute.
// This software contains source code provided by NVIDIA Corporation.

import { LinearFilter, Vector2 } from 'three/webgpu';
import { If, atan, bool, cross, dot, float, hash, ivec2, max, min, mix, normalize, reflect, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import DenoiseLabNode from './DenoiseLabNode.js';
import { ENV_RAY_LENGTH_THRESHOLD, getSpecularDominantFactor, getSpecularMagicCurve } from '../utils/SpecularHelpers.js';

const INF = 1e6;
const EPS = 1e-6;
const ENCODING_ERROR = 0.4 / 255;
const FRAME_RATE_COMPENSATION = 0.75;
const QUAD = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]];

// g_Special8: offset and normalized radius
const S = 0.25 * Math.SQRT2;
const KERNEL = [[ - 1, 0, 1 ], [ 0, 1, 1 ], [ 1, 0, 1 ], [ 0, - 1, 1 ], [ - S, S, 0.5 ], [ S, S, 0.5 ], [ S, - S, 0.5 ], [ - S, - S, 0.5 ]];

const defaults = {

	// features, the rungs of the ladder
	temporal: 'base', blur: false, feedback: false, lobe: false, hitDistance: false, historyFix: false, prePass: false,
	postBlur: false, fastHistory: false, fireflySuppressor: false, antiFirefly: false, stabilization: false,

	// the shared temporal accumulation
	motion: true, rejection: true, virtualPoint: true,

	// ReblurSettings
	maxAccumulatedFrameNum: 30, maxFastAccumulatedFrameNum: 6, maxStabilizedFrameNum: 63,
	historyFixFrameNum: 3, historyFixStride: 14,
	prePassBlurRadius: 50, minBlurRadius: 1, maxBlurRadius: 30,
	lobeAngleFraction: 0.15, roughnessFraction: 0.15, planeDistanceSensitivity: 0.02, minHitDistanceWeight: 0.1,
	prePassOnlyForMotion: false,
	hitDistanceParameters: [ 3, 0.1, 20 ], convergence: [ 1, 0.2, 0.8 ],
	antilagSigmaScale: 2, antilagSensitivity: 3,
	fastHistoryClampingSigmaScale: 2, fireflySuppressorMinRelativeScale: 2,
	responsiveRoughnessThreshold: 0, responsiveMinAccumulatedFrameNum: 3,
	disocclusionThreshold: 0.01,

	// of the port: N1's normal angle, Catmull-Rom history, the contact weight of the pre-pass, misses in the hit distance for
	// the motion, coverage follows a change of luma
	normalAngle: 0.35, catmullRom: true, contactWeight: true, trackMisses: true, lumaScalesAlpha: true,

	// transplant from AMD in place of the fast history: the accumulated color is clipped to the 9x9 statistics of the frame.
	// `feedback: 'fix'` makes that result the history, before the blur
	frameClip: false, frameClipScale: 0.98,

	// anti-lag of the shared temporal pass
	antiLag: false, antiLagSigma: 4, antiLagGain: 1

};

// each rung adds to the one before

const LADDER = [
	[ 'B5', {} ], [ 'N1', { blur: true } ], [ 'N2', { feedback: true } ], [ 'N3', { lobe: true } ], [ 'N4', { hitDistance: true } ],
	[ 'N5', { historyFix: true } ], [ 'N6', { prePass: true } ], [ 'N7', { temporal: 'nrd' } ], [ 'N8', { postBlur: true } ],
	[ 'N9', { fastHistory: true } ], [ 'N10', { fireflySuppressor: true, antiFirefly: true } ], [ 'N11', { stabilization: true } ]
];

const rungs = {};

LADDER.forEach( ( [ name, added ], i ) => {

	rungs[ name ] = { ...( i > 0 ? rungs[ LADDER[ i - 1 ][ 0 ] ] : {} ), ...added };

} );

// MathLib and NRD helpers

const smoothstep01 = ( x ) => {

	const t = float( x ).saturate().toVar();

	return t.mul( t ).mul( t.mul( - 2 ).add( 3 ) );

};

const linearStep = ( a, b, x ) => float( x ).sub( a ).div( float( b ).sub( a ) ).saturate();
const acosApprox = ( x ) => mix( float( 1.567589 ), 1.399331, x.saturate() ).mul( x.oneMinus().saturate().sqrt() );
const magicCurve = ( roughness, power = 0.25 ) => getSpecularMagicCurve( roughness, float( power ) );
const luma = ( color ) => dot( color.rgb, vec3( 0.25, 0.5, 0.25 ) );
const mirror = ( uv ) => uv.mul( 0.5 ).fract().mul( 2 ).oneMinus().abs().oneMinus().min( 0.99999 );
const inScreen = ( uv ) => uv.x.greaterThan( 0 ).and( uv.y.greaterThan( 0 ) ).and( uv.x.lessThan( 1 ) ).and( uv.y.lessThan( 1 ) );
const safeNormalize = ( v ) => v.mul( v.dot( v ).max( 1e-9 ).inverseSqrt() );
const sum = ( values ) => values.reduce( ( a, b ) => a.add( b ) );

// Metal truncates what is written to a half float, a quarter of a step more rounds it: without it the history loses energy
const store = ( value ) => value.mul( 1 + 2 ** - 12 );

// tangent of the half angle of the cone that holds a part of the GGX lobe
const lobeTan = ( roughness, percent ) => {

	const p = float( percent ).saturate().toVar();

	return roughness.saturate().mul( p.div( p.oneMinus().add( EPS ) ).sqrt() );

};

// ComputeNonExponentialWeight and ComputeExponentialWeight, of | x * a + b |
const weight = ( x, [ a, b ] ) => smoothstep01( float( x ).mul( a ).add( b ).abs().oneMinus() );
const expWeight = ( x, [ a, b ] ) => {

	const u = float( x ).mul( a ).add( b ).abs().mul( 3 ).toVar();

	return u.mul( u ).add( u ).add( 1 ).reciprocal();

};

const roughnessParams = ( roughness, fraction, sensitivity = 0.01 ) => {

	const a = mix( float( sensitivity ), 1, roughness.mul( fraction ).saturate() ).reciprocal().toVar();

	return [ a, roughness.mul( a ).negate() ];

};

const relaxedRoughnessParams = ( m, fraction, sensitivity = 0.01 ) => {

	const a = mix( float( sensitivity ), 1, mix( m.mul( m ), m, Math.min( Math.max( fraction, 0 ), 1 ) ) ).reciprocal().toVar();

	return [ a, m.mul( a ).negate() ];

};

// GetEncodingAwareNormalWeight
const normalWeight = ( a, b, maxAngle, curvatureAngle ) => {

	const w = smoothstep01( acosApprox( a.dot( b ) ).sub( curvatureAngle ).div( maxAngle ).oneMinus() );

	return smoothstep01( w.sub( 0.05 ).div( 0.9 ) );

};

const bilinearFilter = ( uv, size ) => {

	const position = uv.mul( size ).sub( 0.5 ).toVar();
	const f = position.fract().toVar();

	return {
		origin: ivec2( position.floor() ).toVar(),
		weights: [ f.x.oneMinus().mul( f.y.oneMinus() ), f.x.mul( f.y.oneMinus() ), f.x.oneMinus().mul( f.y ), f.x.mul( f.y ) ].map( ( w ) => w.toVar() )
	};

};

const applyWeights = ( values, weights ) => sum( values.map( ( value, i ) => value.mul( weights[ i ] ) ) );

// ApplyBilinearCustomWeights
const applyCustomWeights = ( values, weights ) => {

	const total = sum( weights ).toVar();

	return total.lessThan( 1e-4 ).select( 0, applyWeights( values, weights ).div( total.max( 1e-4 ) ) );

};

/**
 * Port of the specular REBLUR denoiser of NRD, with a switch per feature so that it can be built up rung by rung.
 *
 * `rung` selects a cumulative preset from `B5` (the shared temporal accumulation) to `N11` (all of REBLUR), any
 * other option overrides it.
 *
 * @augments DenoiseLabNode
 */
class ReblurLabNode extends DenoiseLabNode {

	static get type() {

		return 'ReblurLabNode';

	}

	/**
	 * @param {Object} inputs - The texture nodes of the frame.
	 * @param {Object} [options={}] - `rung` and the options listed in `defaults`.
	 */
	constructor( inputs, options = {} ) {

		const o = { ...defaults, ...rungs[ options.rung ?? 'N11' ], ...options };

		super( inputs, o );

		// cos and sin of the kernel rotation of the pre-pass, the blur and the post-blur
		this.rotators = { pre: uniform( new Vector2( 1, 0 ) ), blur: uniform( new Vector2( 1, 0 ) ), post: uniform( new Vector2( 1, 0 ) ) };

		const nrd = o.temporal === 'nrd';
		const hasFix = o.historyFix || o.fastHistory || o.antiFirefly || o.frameClip;
		const last = o.postBlur ? 'postBlur' : o.blur ? 'blur' : hasFix ? 'historyFix' : 'temporal';

		let temporal = null, fix = null, stabilization = null;

		// what the temporal passes read of the previous frame

		const history = {
			color: () => this._passes.find( ( pass ) => pass.name === ( o.feedback === 'fix' ? 'historyFix' : o.feedback ? last : 'temporal' ) ).previous( 0 ),
			hit: ( texel ) => ( hasFix ? fix : temporal ).previous( 1 ).load( texel ).r,
			fast: ( texel ) => hasFix ? fix.previous( 1 ).load( texel ).g : temporal.previous( 1 ).load( texel ).b,
			frames: ( texel ) => ( o.stabilization ? stabilization : temporal ).previous( 1 ).load( texel ).g.add( 1 ).min( o.maxAccumulatedFrameNum ).round(),
			tracking: ( texel ) => temporal.previous( 1 ).load( texel ).a,
			stabilized: () => stabilization.previous( 1 )
		};

		// the stages hand on the signal, its compressed hit distance, its frames, its fast history and the hit distance for the motion

		let color = inputs.color;
		let hitOf = null, framesOf = null, fastOf = null, trackingOf = null;

		if ( nrd || o.hitDistance || o.historyFix || o.prePass ) {

			const hit = this.pass( 'hit', () => this._hit() );

			hitOf = ( texel ) => hit.texture().load( texel ).r;

		}

		if ( o.prePass ) {

			const signal = color, signalHit = hitOf;
			const pre = this.pass( 'prePass', () => this._spatial( 'pre', signal, signalHit, null ), { count: 2 } );

			color = pre.texture( 0 );
			hitOf = ( texel ) => pre.texture( 1 ).load( texel ).r;
			trackingOf = ( texel ) => pre.texture( 1 ).load( texel ).g;

		}

		let clipOf = null;

		if ( o.frameClip ) {

			const signal = color;

			clipOf = this.moments( 'frameClip', () => signal );

		}

		if ( nrd ) {

			const signal = color, signalHit = hitOf, signalTracking = trackingOf;

			temporal = this.pass( 'temporal', () => this._temporal( signal, signalHit, signalTracking, history ), { count: 3, history: true, filter: LinearFilter } );

			hitOf = ( texel ) => temporal.texture( 1 ).load( texel ).r;
			framesOf = ( texel ) => temporal.texture( 1 ).load( texel ).g;
			fastOf = ( texel ) => temporal.texture( 1 ).load( texel ).b;
			trackingOf = ( texel ) => temporal.texture( 1 ).load( texel ).a;

		} else {

			temporal = this.temporalPass( color, {
				motion: o.motion, rejection: o.rejection, virtualPoint: o.virtualPoint, maxFrames: o.maxAccumulatedFrameNum,
				antiLag: o.antiLag, antiLagSigma: o.antiLagSigma, antiLagGain: o.antiLagGain,
				feedback: o.feedback ? { load: ( texel ) => history.color().load( texel ) } : null
			} );

			// the base counts the frame itself
			framesOf = ( texel ) => temporal.texture( 1 ).load( texel ).r.sub( 1 );

			if ( o.fastHistory ) {

				const signal = color, signalFrames = framesOf;
				const fast = this.pass( 'fast', () => this._fast( signal, signalFrames, history ) );

				fastOf = ( texel ) => fast.texture().load( texel ).r;

			}

		}

		color = temporal.texture( 0 );

		if ( hasFix ) {

			const signal = color, stage = { hitOf, framesOf, fastOf, trackingOf, clipOf };

			fix = this.pass( 'historyFix', () => this._historyFix( signal, stage ), { count: 2, history: true, filter: LinearFilter } );

			color = fix.texture( 0 );

			if ( hitOf !== null ) hitOf = ( texel ) => fix.texture( 1 ).load( texel ).r;

		}

		for ( const [ enabled, name, kind ] of [[ o.blur, 'blur', 'blur' ], [ o.postBlur, 'postBlur', 'post' ]] ) {

			if ( ! enabled ) continue;

			const signal = color, signalHit = hitOf, signalFrames = framesOf;

			color = this.pass( name, () => this._spatial( kind, signal, signalHit, signalFrames ), { history: o.feedback === true && name === last, filter: LinearFilter } ).texture();

		}

		if ( o.stabilization ) {

			const signal = color, stage = { framesOf, trackingOf, data: nrd ? temporal.texture( 2 ) : null };

			stabilization = this.pass( 'stabilization', () => this._stabilization( signal, stage, history ), { count: 2, history: true, filter: LinearFilter } );

			color = stabilization.texture( 0 );

		}

		this.setOutput( color );

	}

	// World size of a pixel at unit depth, gUnproject

	get unproject() {

		return float( 2 ).div( this.resolution.y.mul( this.cameraProjectionMatrix.element( 1 ).element( 1 ) ) );

	}

	beforePasses() {

		// Weyl sequences per frame, the post-blur is turned so that it does not repeat the directions of the blur

		const frame = this.frame.value;
		const weyl = ( p ) => ( p + ( Math.imul( frame, 10368889 ) >>> 0 ) / 2 ** 24 ) % 1;
		const set = ( rotator, angle ) => rotator.value.set( Math.cos( angle ), Math.sin( angle ) );

		set( this.rotators.pre, weyl( Math.SQRT1_2 ) * Math.PI / 2 );
		set( this.rotators.blur, weyl( 1 / Math.sqrt( 3 ) ) * Math.PI / 2 );
		set( this.rotators.post, weyl( 1 / Math.sqrt( 3 ) ) * Math.PI / 2 + Math.PI / 8 );

	}

	// Hit distance compression, REBLUR_FrontEnd_CompressHitDist

	_hitScale( depth, roughness ) {

		const [ a, b, c ] = this.options.hitDistanceParameters;

		return depth.mul( b ).add( a ).mul( mix( float( c ), 1, magicCurve( roughness, 0.5 ) ) );

	}

	_compress( distance, depth, roughness ) {

		return distance.div( distance.add( this._hitScale( depth, roughness ) ) ).mul( 2 );

	}

	_decompress( compressed, depth, roughness ) {

		return compressed.div( compressed.oneMinus().add( 1 ).max( 1 / 32768 ) ).mul( this._hitScale( depth, roughness ) );

	}

	// Whether a compressed hit distance counts for the motion of the reflection: NRD leaves out 0, the misses are optional

	_tracked( compressed ) {

		return this.options.trackMisses ? compressed.notEqual( 0 ) : compressed.greaterThan( 0 ).and( compressed.lessThan( 1.998 ) );

	}

	// GetAdvancedNonLinearAccumSpeed

	_nonLinear( frames ) {

		const [ s, b, p ] = this.options.convergence;
		const f = frames.div( 1 + this.options.maxAccumulatedFrameNum * p ).saturate();

		return mix( float( b ), 1, f ).mul( s ).mul( frames ).add( 1 ).reciprocal();

	}

	// GetNormalWeightParam

	_normalParam( nonLinear, roughness ) {

		const percent = mix( float( Math.min( this.options.lobeAngleFraction ** 2, 1 ) ), 1, nonLinear ).mul( 0.75 );

		return max( atan( lobeTan( roughness, percent ) ), ENCODING_ERROR ).reciprocal();

	}

	// GetGeometryWeightParams, for positions relative to the camera

	_geometryParams( sensitivity, frustumSize, position, normal ) {

		const a = frustumSize.mul( sensitivity ).reciprocal().toVar();

		return [ a, normal.dot( position ).mul( a ).negate().toVar() ];

	}

	// GetHitDistanceWeightParams

	_hitParams( compressed, nonLinear ) {

		const a = nonLinear.reciprocal().toVar();

		a.mulAssign( a.div( 2 * this.options.historyFixFrameNum + 1 ).saturate() );

		return [ a, compressed.mul( a ).negate().toVar() ];

	}

	// ChangeLuma, the coverage follows the color

	_changeLuma( color, value ) {

		const scale = value.div( luma( color ).max( EPS ) ).toVar();

		return vec4( color.rgb.mul( scale ), this.options.lumaScalesAlpha ? color.a.mul( scale ).saturate() : color.a );

	}

	// GetXvirtual: where the reflection of a curved reflector appears, a thin lens

	_virtualPosition( hitDistance, curvature, position, previousPosition, N, V, roughness ) {

		const NoV = N.dot( V ).abs().toVar();
		const factor = getSpecularDominantFactor( NoV, roughness ).toVar();
		const D = normalize( mix( N, reflect( V.negate(), N ), factor ) );
		const objectZ = N.dot( D ).mul( hitDistance ).negate();
		const denominator = curvature.mul( 2 ).mul( objectZ ).sub( 1 ).toVar();
		const sign = denominator.greaterThanEqual( 0 ).select( 1, - 1 );

		// less magnification on the silhouette of a convex surface
		const silhouette = position.sub( this.cameraPosition ).length().mul( NoV.oneMinus().saturate() ).mul( curvature.max( 0 ) );
		const magnification = denominator.abs().max( EPS ).mul( silhouette.add( 1 ) ).reciprocal();
		const distance = factor.mul( hitDistance ).mul( magnification ).toVar();

		return mix( previousPosition, position, distance.div( hitDistance.add( EPS ) ).saturate() ).add( V.mul( distance ).mul( sign ) );

	}

	// Catmull-Rom of 12 texels in 5 bilinear samples, or the 4 texels of the footprint with the given weights

	_sampleHistory( textureNode, uv, weights, bicubic ) {

		const size = this.resolution;
		const position = uv.saturate().mul( size ).toVar();
		const center = position.sub( 0.5 ).floor().add( 0.5 ).toVar();
		const result = vec4( 0 ).toVar();

		If( bicubic, () => {

			const f = position.sub( center ).saturate().toVar();
			const w0 = f.mul( f.mul( f.mul( - 0.5 ).add( 1 ) ).sub( 0.5 ) ).toVar();
			const w1 = f.mul( f.mul( f.mul( 1.5 ).sub( 2.5 ) ) ).add( 1 );
			const w2 = f.mul( f.mul( f.mul( - 1.5 ).add( 2 ) ).add( 0.5 ) ).toVar();
			const w3 = f.mul( f.mul( f.mul( 0.5 ).sub( 0.5 ) ) ).toVar();
			const w12 = w1.add( w2 ).toVar();
			const tc = w2.div( w12 ).toVar();

			const taps = [
				[ vec2( tc.x, - 1 ), w12.x.mul( w0.y ) ], [ vec2( - 1, tc.y ), w0.x.mul( w12.y ) ], [ tc, w12.x.mul( w12.y ) ],
				[ vec2( 2, tc.y ), w3.x.mul( w12.y ) ], [ vec2( tc.x, 2 ), w12.x.mul( w3.y ) ]
			];

			const total = sum( taps.map( ( tap ) => tap[ 1 ] ) ).toVar();

			for ( const [ offset, w ] of taps ) result.addAssign( textureNode.sample( center.add( offset ).div( size ) ).level( 0 ).mul( w ) );

			result.assign( total.lessThan( 1e-4 ).select( vec4( 0 ), result.div( total ) ) );

		} ).Else( () => {

			const origin = ivec2( center ).toVar();
			const total = sum( weights ).toVar();

			QUAD.forEach( ( [ x, y ], i ) => result.addAssign( textureNode.load( this.clampTexel( origin.add( ivec2( x, y ) ) ) ).mul( weights[ i ] ) ) );

			result.assign( total.lessThan( 1e-4 ).select( vec4( 0 ), result.div( total.max( 1e-4 ) ) ) );

		} );

		return result;

	}

	// Compressed hit distance of the input: three.js scales the ray length by the dominant factor, a miss is far away

	_hit() {

		const texel = this.texel.toVar();
		const guide = this.loadGuide( texel );
		const result = float( 0 ).toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const V = this.worldPosition( this.uv, guide.depth ).sub( this.cameraPosition ).normalize().negate();
			const factor = getSpecularDominantFactor( guide.normal.dot( V ).abs(), guide.roughness ).max( 1e-3 );
			const scaled = this.inputs.hitDistance.load( texel ).r.toVar();
			const distance = scaled.lessThan( ENV_RAY_LENGTH_THRESHOLD ).select( scaled.div( factor ), INF );

			result.assign( this._compress( distance, guide.depth, guide.roughness ) );

		} );

		return vec4( result, 0, 0, 1 );

	}

	/**
	 * The spatial filter of the pre-pass, the blur and the post-blur.
	 *
	 * @param {('pre'|'blur'|'post')} kind - The pass.
	 * @param {TextureNode} signal - The signal to filter.
	 * @param {?Function} hitOf - Returns the compressed hit distance of a texel.
	 * @param {?Function} framesOf - Returns the accumulated frames of a texel.
	 * @return {Node|Array<Node>} The filtered signal, for the pre-pass with the filtered hit distance and the one for the motion.
	 */
	_spatial( kind, signal, hitOf, framesOf ) {

		const o = this.options;
		const pre = kind === 'pre';
		const size = this.resolution;
		const radiusScale = { pre: 1, blur: 1, post: 2 }[ kind ];
		const fractionScale = { pre: 2, blur: 1, post: 0.5 }[ kind ];
		const nrdWeights = pre || o.lobe;
		const useHit = pre || o.hitDistance;
		const worldSpace = ! pre && o.lobe;

		const texel = this.texel.toVar();
		const uv = this.uv.toVar();
		const guide = this.loadGuide( texel );
		const result = signal.load( texel ).toVar();
		const centerHit = ( useHit ? hitOf( texel ) : float( 0 ) ).toVar();
		const hitResult = centerHit.toVar();
		const tracking = float( 0 ).toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const N = guide.normal.toVar();
			const depth = guide.depth, roughness = guide.roughness;
			const X = this.worldPosition( uv, depth ).toVar();
			const Xc = X.sub( this.cameraPosition ).toVar();
			const V = Xc.normalize().negate().toVar();
			const NoV = N.dot( V ).abs().toVar();
			const pixelSize = this.unproject.mul( depth ).toVar();
			const frustumSize = pixelSize.mul( min( size.x, size.y ) ).toVar();
			const nonLinear = ( pre ? float( 1 / 11 ) : this._nonLinear( framesOf( texel ) ) ).toVar();

			const factor = getSpecularDominantFactor( NoV, roughness ).toVar();
			const D = normalize( mix( N, reflect( V.negate(), N ), factor ) ).toVar();
			const NoD = N.dot( D ).abs().toVar();
			const smc = magicCurve( roughness, 0.5 ).toVar();

			const hitDistance = ( useHit ? this._decompress( centerHit, depth, roughness ) : float( 0 ) ).toVar();
			const hitFactor = ( useHit ? hitDistance.div( frustumSize ).saturate() : float( 1 ) ).toVar();

			// the hit distance factor is an area, the radius follows its root

			const area = pre ? hitFactor : hitFactor.mul( nonLinear );
			const radius = area.saturate().sqrt().mul( radiusScale ).saturate().mul( pre ? o.prePassBlurRadius : o.maxBlurRadius ).mul( smc ).max( smc.mul( o.minBlurRadius ) ).toVar();

			if ( pre ) {

				// stay inside the lobe, the radius of the pre-pass can be large
				const lobeRadius = hitDistance.mul( NoD ).mul( lobeTan( roughness, 0.3 ) ).div( this.unproject.mul( depth.add( hitDistance.mul( factor ) ) ) );

				radius.assign( min( radius, lobeRadius ) );

			}

			const geometry = this._geometryParams( o.planeDistanceSensitivity, frustumSize, Xc, N );
			const normalParam = ( nrdWeights ? this._normalParam( nonLinear, roughness ).div( fractionScale ) : float( 1 / o.normalAngle ) ).toVar();
			const roughnessParam = nrdWeights ? roughnessParams( roughness, o.roughnessFraction * fractionScale ) : null;
			const hitParam = useHit ? this._hitParams( centerHit, nonLinear ) : null;
			const minHitWeight = smc.mul( o.minHitDistanceWeight * fractionScale ).mul( pre ? 1 : nonLinear ).toVar();

			const rotator = this.rotators[ kind ];
			const rotate = ( x, y ) => vec2( rotator.x.mul( x ).add( rotator.y.mul( y ) ), rotator.x.mul( y ).sub( rotator.y.mul( x ) ) );

			const T = vec3( 0 ).toVar(), B = vec3( 0 ).toVar();

			if ( worldSpace ) {

				// the kernel lies across the reflected lobe, GetKernelBasis

				const bent = hitFactor.sqrt().toVar();
				const skew = mix( float( 1 ), mix( mix( roughness.mul( 0.75 ).add( 0.25 ), 1, NoD ), 1, nonLinear ), bent ).toVar();
				const axis = normalize( mix( N, D, bent ) ).toVar();
				const worldRadius = radius.mul( pixelSize ).toVar();

				const sz = N.z.greaterThanEqual( 0 ).select( 1, - 1 ).toVar();
				const a = sz.add( N.z ).reciprocal().toVar();
				const ya = N.y.mul( a ).toVar();
				const b = N.x.mul( ya ).toVar();
				const c = N.x.mul( sz ).toVar();

				T.assign( vec3( c.mul( N.x ).mul( a ).sub( 1 ), sz.mul( b ), c ) );
				B.assign( vec3( b, N.y.mul( ya ).sub( sz ), N.y ) );

				If( axis.dot( N ).abs().lessThan( 0.999 ), () => {

					const R = reflect( axis.negate(), N ).toVar();

					T.assign( normalize( cross( N, R ) ) );
					B.assign( cross( R, T ) );

				} );

				T.mulAssign( worldRadius.mul( skew ) );
				B.mulAssign( worldRadius.div( skew ) );

			}

			const total = float( 1 ).toVar();

			if ( pre ) tracking.assign( this._tracked( centerHit ).select( hitDistance, INF ) );

			KERNEL.forEach( ( [ x, y, r ], n ) => {

				const offset = rotate( x, y ).toVar();
				const tapUV = ( worldSpace ? this.project( X.add( T.mul( offset.x ) ).add( B.mul( offset.y ) ), false ).xy : uv.add( offset.mul( radius ).div( size ) ) ).toVar();

				// a tap that left the frame comes back mirrored, at full weight
				const mirrored = mirror( tapUV ).toVar();
				const w = inScreen( tapUV ).select( Math.exp( - 0.66 * r * r ), 1 ).toVar();

				const tap = ivec2( mirrored.mul( size ) ).toVar();
				const tapGuide = this.loadGuide( tap );
				const tapX = this.worldPosition( mirrored, tapGuide.depth ).sub( this.cameraPosition ).toVar();
				const tapHit = ( useHit ? hitOf( tap ) : float( 0 ) ).toVar();

				w.mulAssign( weight( acosApprox( N.dot( tapGuide.normal ) ), [ normalParam, 0 ] ) );

				if ( nrdWeights ) w.mulAssign( weight( tapGuide.roughness, roughnessParam ) );

				w.mulAssign( weight( N.dot( tapX ), geometry ) );
				w.mulAssign( tapGuide.depth.greaterThan( 0 ).select( 1, 0 ) );

				if ( pre ) {

					// the shortest hit distance around drives the motion of the reflection

					const tapDistance = this._decompress( tapHit, tapGuide.depth, tapGuide.roughness ).toVar();
					const seed = uint( tap.x ).add( uint( tap.y ).mul( uint( 8192 ) ) ).mul( uint( 8 ) ).add( uint( n ) ).add( uint( this.frame ).mul( uint( 747796405 ) ) );

					If( hash( seed ).lessThan( w.mul( NoV ).mul( this._tracked( tapHit ).select( 1, 0 ) ) ), () => {

						tracking.assign( min( tracking, tapDistance ) );

					} );

					if ( o.prePassOnlyForMotion ) w.assign( 0 );

					// less weight close to the contact of a reflection

					const t = tapDistance.div( tapX.sub( Xc ).length().add( EPS ).add( hitDistance ) );

					if ( o.contactWeight ) w.mulAssign( mix( t.saturate(), 1, linearStep( 0.5, 1, roughness ) ) );

				}

				if ( useHit ) w.mulAssign( minHitWeight.add( expWeight( tapHit, hitParam ) ) );

				total.addAssign( w );
				result.addAssign( signal.load( tap ).mul( w ) );

				if ( pre ) hitResult.addAssign( tapHit.mul( w ) );

			} );

			result.divAssign( total );

			if ( pre ) {

				hitResult.divAssign( total );
				tracking.assign( tracking.greaterThanEqual( INF ).select( 0, tracking.min( 65504 ) ) );

			}

		} );

		return pre ? [ store( result ), vec4( hitResult, tracking, 0, 1 ) ] : store( result );

	}

	/**
	 * REBLUR_TemporalAccumulation: color, then hit distance / frames / fast history / hit distance for the
	 * motion, then virtual history amount / curvature / occlusion bits / whether the surface history is whole.
	 *
	 * @param {TextureNode} signal - The signal of the frame.
	 * @param {Function} hitOf - Returns the compressed hit distance of a texel.
	 * @param {?Function} trackingOf - Returns the hit distance for the motion of a texel, from the pre-pass.
	 * @param {Object} history - The textures of the previous frame.
	 * @return {Array<Node>} The three attachments.
	 */
	_temporal( signal, hitOf, trackingOf, history ) {

		const o = this.options;
		const size = this.resolution;
		const maxFrames = o.maxAccumulatedFrameNum;
		const cameraDelta = this.previousCameraPosition.sub( this.cameraPosition );

		const texel = this.texel.toVar();
		const uv = this.uv.toVar();
		const guide = this.loadGuide( texel );
		const current = signal.load( texel ).toVar();
		const currentHit = hitOf( texel ).toVar();

		const color = current.toVar();
		const data1 = vec4( currentHit, 0, luma( current ), 0 ).toVar();
		const data2 = vec4( 0 ).toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const N = guide.normal.toVar();
			const depth = guide.depth, roughness = guide.roughness;
			const X = this.worldPosition( uv, depth ).toVar();
			const Xc = X.sub( this.cameraPosition ).toVar();
			const V = Xc.normalize().negate().toVar();
			const NoV = N.dot( V ).abs().toVar();
			const pixelSize = this.unproject.mul( depth ).toVar();
			const frustumSize = pixelSize.mul( min( size.x, size.y ) ).toVar();

			// the shortest hit distance and the mean normal around the pixel

			const Navg = vec3( 0 ).toVar();
			const tracking = float( INF ).toVar();
			const neighbors = {};

			for ( let j = - 1; j <= 1; j ++ ) {

				for ( let i = - 1; i <= 1; i ++ ) {

					const tap = this.clampTexel( texel.add( ivec2( i, j ) ) ).toVar();
					const tapGuide = this.loadGuide( tap );
					const normal = tapGuide.normal.toVar();
					const distance = ( trackingOf ?? hitOf )( tap ).toVar();

					if ( i <= 0 && j <= 0 ) Navg.addAssign( normal.mul( 0.25 ) );

					neighbors[ `${ i },${ j }` ] = normal;

					const tracked = trackingOf !== null ? distance.notEqual( 0 ) : this._tracked( distance );

					tracking.assign( min( tracking, tracked.and( tapGuide.depth.greaterThan( 0 ) ).select( distance, INF ) ) );

				}

			}

			tracking.assign( tracking.greaterThanEqual( INF ).select( 0, tracking ) );

			if ( trackingOf === null ) tracking.assign( this._decompress( tracking, depth, roughness ) );

			tracking.assign( tracking.min( 65504 ) );

			// GetModifiedRoughnessFromNormalVariance

			const length = Navg.length().toVar();
			const kappa = length.mul( length ).oneMinus().saturate().div( length.mul( length.mul( length ).oneMinus().add( 2 ) ).max( 1e-15 ) );
			const roughnessModified = roughness.mul( roughness ).add( kappa ).saturate().sqrt().toVar();

			// surface motion

			const surface = this.surfaceMotion( texel, uv, depth );
			const smbUV = surface.uv, Xprev = surface.position;
			const smb = bilinearFilter( smbUV, size );

			const previous = QUAD.map( ( [ x, y ] ) => {

				const tap = smb.origin.add( ivec2( x, y ) ).toVar();
				const tapGuide = this.loadGuide( this.clampTexel( tap ), true );

				return { tap, depth: tapGuide.depth, normal: tapGuide.normal.toVar(), inside: this.inside( tap ).select( 1, 0 ) };

			} );

			const smbNoN4 = previous.map( ( tap ) => tap.normal.dot( Navg ).toVar() );
			const smbNoN = applyWeights( smbNoN4, smb.weights ).toVar();

			// parallax, in pixels

			const parallaxUV = this.project( Xprev.add( cameraDelta ) ).xy.toVar();
			const parallax1 = parallaxUV.sub( smbUV ).mul( size ).length().toVar();
			const parallax2 = this.project( Xprev.sub( cameraDelta ), false ).xy.sub( uv ).mul( size ).length().toVar();
			const parallaxMax = max( parallax1, parallax2 ).toVar();
			const parallaxMin = min( parallax1, parallax2 ).toVar();

			// disocclusion of the 12 texels of the Catmull-Rom footprint, in four groups around the bilinear footprint

			const disocclusionThreshold = float( o.disocclusionThreshold ).add( size.y.reciprocal() ).toVar();
			const cosMaxAngle = linearStep( 0.25, 0, parallaxMax ).mul( - 0.25 ).add( Math.cos( 89 * Math.PI / 180 ) ).toVar();
			const NoVstrict = mix( NoV, 1, parallaxMax.div( 30 ).saturate() );
			const depthThreshold = frustumSize.mul( disocclusionThreshold.div( max( 0.05, NoVstrict ) ).saturate() ).toVar();

			const groups = [[[ 0, - 1 ], [ - 1, 0 ]], [[ 1, - 1 ], [ 2, 0 ]], [[ - 1, 1 ], [ 0, 2 ]], [[ 2, 1 ], [ 1, 2 ]]];
			const outer = float( 0 ).toVar();

			const smbOcclusion = previous.map( ( tap, i ) => {

				const threshold = smbNoN4[ i ].greaterThan( cosMaxAngle ).select( 1, 0 ).mul( tap.inside ).mul( depthThreshold ).sub( EPS ).toVar();
				const occluded = ( z ) => z.sub( surface.depth ).abs().lessThanEqual( threshold ).and( z.greaterThan( 0 ) ).select( 1, 0 );

				for ( const [ x, y ] of groups[ i ] ) outer.addAssign( occluded( this.guide.previous().load( this.clampTexel( smb.origin.add( ivec2( x, y ) ) ) ).z ) );

				return occluded( tap.depth ).toVar();

			} );

			const smbWeights = smbOcclusion.map( ( occlusion, i ) => occlusion.mul( smb.weights[ i ] ).toVar() );
			const smbCatRom = ( o.catmullRom ? outer.add( sum( smbOcclusion ) ).greaterThan( 11.5 ) : bool( false ) ).toVar();
			const bits = sum( smbOcclusion.map( ( occlusion, i ) => occlusion.mul( 1 << i ) ) ).toVar();

			const smbFrames = applyCustomWeights( previous.map( ( tap ) => history.frames( this.clampTexel( tap.tap ) ) ), smbWeights ).toVar();

			// footprint quality, less when the footprint stretches

			const NoVprev = N.dot( normalize( this.previousCameraPosition.sub( Xprev ) ) ).abs();
			const sizeQuality = NoVprev.add( 1e-3 ).div( NoV.add( 1e-3 ) ).toVar();
			const smbQuality = applyWeights( smbOcclusion, smb.weights ).saturate().sqrt().mul( mix( float( 0.1 ), 1, sizeQuality.mul( sizeQuality ).saturate() ) ).toVar();

			smbFrames.mulAssign( mix( smbQuality, 1, smbFrames.add( 1 ).reciprocal() ) );

			// curvature along the motion

			const curvature = float( 0 ).toVar();
			const deltaUV = smbUV.sub( parallaxUV ).mul( size ).div( parallax1.max( 1 / 256 ) ).toVar();

			{

				const edgePoint = ( x, y ) => {

					const direction = normalize( this.worldPosition( uv.add( vec2( x, y ).div( size ) ), float( 1 ) ).sub( this.cameraPosition ) ).toVar();

					// where the ray of the neighbor meets the plane of the pixel
					return direction.mul( Xc.dot( N ).div( N.dot( direction ) ) );

				};

				const ww = deltaUV.abs().add( 1 / 256 ).toVar();

				ww.divAssign( ww.x.add( ww.y ) );

				const x = edgePoint( 1, 0 ).mul( ww.x ).add( edgePoint( 0, 1 ).mul( ww.y ) ).toVar();
				const n = safeNormalize( neighbors[ '1,0' ].mul( ww.x ).add( neighbors[ '0,1' ].mul( ww.y ) ).toVar() ).toVar();

				// with a lot of motion the surface is measured along the motion instead

				const motionUV = uv.add( deltaUV.mul( parallaxMin ).div( size ) ).toVar();

				If( parallaxMin.greaterThan( Math.SQRT2 ).and( inScreen( motionUV ) ), () => {

					const high = this.sampleGuide( motionUV, false );
					const highX = this.worldPosition( motionUV, high.depth ).sub( this.cameraPosition ).toVar();

					If( weight( N.dot( highX ), this._geometryParams( 0.04, frustumSize, Xc, N ) ).mul( high.depth.greaterThan( 0 ).select( 1, 0 ) ).greaterThan( 0.5 ), () => {

						n.assign( safeNormalize( high.normal ) );
						x.assign( highX );

					} );

				} );

				const edge = x.sub( Xc ).toVar();

				curvature.assign( n.sub( N ).dot( edge ).div( edge.dot( edge ).max( 1e-15 ) ) );

				// a negative curvature that does not agree with the motion blows the reprojection up

				If( curvature.lessThan( 0 ), () => {

					const uv1 = this.project( this._virtualPosition( tracking, curvature, X, X, N, V, roughness ) ).xy;
					const uv2 = this.project( X ).xy;

					curvature.mulAssign( uv1.sub( uv2 ).mul( size ).length().lessThan( parallaxMax.mul( 5 ).add( size.x.reciprocal() ) ).select( 1, 0 ) );

				} );

			}

			// virtual motion

			const Xvirtual = this._virtualPosition( tracking, curvature, X, Xprev, N, V, roughness ).toVar();
			const lobeSpread = this.unproject.mul( Xvirtual.sub( this.cameraPosition ).length() ).max( 1e-15 ).reciprocal().toVar();
			const vmbUV = this.project( Xvirtual ).xy.toVar();
			const vmbDelta = vmbUV.sub( smbUV ).toVar();
			const traveled = vmbDelta.mul( size ).length().mul( FRAME_RATE_COMPENSATION ).toVar();
			const vmb = bilinearFilter( vmbUV, size );

			const virtual = QUAD.map( ( [ x, y ] ) => {

				const tap = vmb.origin.add( ivec2( x, y ) ).toVar();
				const tapGuide = this.loadGuide( this.clampTexel( tap ), true );

				return { tap, depth: tapGuide.depth, normal: tapGuide.normal.toVar(), roughness: tapGuide.roughness, inside: this.inside( tap ).select( 1, 0 ) };

			} );

			const vmbNoN4 = virtual.map( ( tap ) => tap.normal.dot( N ).toVar() );
			const vmbNoN = applyWeights( vmbNoN4, vmb.weights ).toVar();
			const vmbN = safeNormalize( applyWeights( virtual.map( ( tap ) => tap.normal ), vmb.weights ).toVar() ).toVar();
			const vmbRoughness = applyWeights( virtual.map( ( tap ) => tap.roughness ), vmb.weights ).toVar();

			// confidence of the virtual history: roughness

			const slow = smoothstep01( traveled ).toVar();
			const roughnessParam = relaxedRoughnessParams( roughness.mul( roughness ), o.roughnessFraction, 0.003 );
			const roughnessWeights = virtual.map( ( tap ) => mix( float( 1 ), weight( tap.roughness.mul( tap.roughness ), roughnessParam ), slow ).toVar() );
			const virtualConfidence = applyWeights( roughnessWeights, vmb.weights ).toVar();

			// disocclusion of the virtual footprint, by the distance to the plane of the surface

			const planeNow = N.dot( Xprev.sub( this.previousCameraPosition ) ).toVar();

			const vmbOcclusion = virtual.map( ( tap, i ) => {

				const threshold = vmbNoN4[ i ].greaterThan( cosMaxAngle ).select( 1, 0 ).mul( roughnessWeights[ i ].greaterThanEqual( 0.5 ).select( 1, 0 ) ).mul( tap.inside )
					.mul( disocclusionThreshold ).mul( frustumSize ).mul( mix( float( 0.1 ), 1, NoV ) ).sub( EPS );
				const plane = N.dot( this.worldPosition( vmbUV, tap.depth, true ).sub( this.previousCameraPosition ) );

				return plane.sub( planeNow ).abs().lessThanEqual( threshold ).and( tap.depth.greaterThan( 0 ) ).select( 1, 0 ).toVar();

			} );

			bits.addAssign( sum( vmbOcclusion.map( ( occlusion, i ) => occlusion.mul( 16 << i ) ) ) );

			const vmbWeights = vmbOcclusion.map( ( occlusion, i ) => occlusion.mul( vmb.weights[ i ] ).toVar() );
			const vmbFrames = applyCustomWeights( virtual.map( ( tap ) => history.frames( this.clampTexel( tap.tap ) ) ), vmbWeights ).toVar();
			const vmbQuality = applyWeights( vmbOcclusion, vmb.weights ).saturate().sqrt();

			vmbFrames.mulAssign( mix( vmbQuality, 1, vmbFrames.add( 1 ).reciprocal() ) );

			const vmbCatRom = sum( vmbOcclusion ).greaterThan( 3.5 ).and( smbCatRom ).toVar();

			// how far the reflection may have turned

			const curvatureAngle = atan( pixelSize.mul( curvature.abs() ).mul( traveled.div( NoV.max( 0.01 ) ).max( 1 ) ).mul( 2 ) ).toVar();
			const lobeTanHalf = max( lobeTan( roughness, vmbFrames.add( 1 ).reciprocal().mul( 0.75 ) ), ENCODING_ERROR ).toVar();
			const lobeHalfAngle = atan( lobeTanHalf ).toVar();

			{

				// confidence: the normal

				virtualConfidence.mulAssign( mix( float( 1 ), normalWeight( N, vmbN, lobeHalfAngle, curvatureAngle ), slow ) );

				// confidence: one more step back along the motion

				const stepSize = min( traveled.mul( 2 / FRAME_RATE_COMPENSATION ), 2 ).add( traveled ).toVar();
				const stepUV = vmbUV.add( vmbDelta.mul( vmbDelta.dot( vmbDelta ).max( 1e-15 ).inverseSqrt() ).div( size ).mul( stepSize ) ).toVar();
				const far = this.sampleGuide( stepUV, true );
				const farWeight = normalWeight( vmbN, safeNormalize( far.normal ), lobeHalfAngle, curvatureAngle.mul( stepSize.add( 1 ) ) )
					.mul( weight( far.roughness.mul( far.roughness ), relaxedRoughnessParams( vmbRoughness.mul( vmbRoughness ), o.roughnessFraction, 0.003 ) ) );

				virtualConfidence.assign( min( virtualConfidence, inScreen( stepUV ).select( farWeight, 1 ) ) );

				// confidence: the hit distance of the previous frame has to lead to the same place

				const previousTracking = this.bilinear( history.tracking, vmbUV ).toVar();
				const previousUV = this.project( this._virtualPosition( previousTracking, curvature, X, Xprev, N, V, roughness ) ).xy;
				const allowed = min( tracking, previousTracking ).mul( lobeSpread ).mul( lobeTanHalf ).mul( 0.5 ).max( roughness.mul( 0.1 ) ).max( EPS );
				const distance = previousUV.sub( vmbUV ).mul( size ).length().mul( FRAME_RATE_COMPENSATION );

				virtualConfidence.mulAssign( distance.div( allowed ).oneMinus().saturate() );

			}

			// confidence of the surface history, against the lobe

			const slowMotion = smbUV.sub( uv ).mul( size ).length().mul( FRAME_RATE_COMPENSATION / 0.25 ).saturate().toVar();
			const surfaceConfidence = float( 1 ).toVar();

			{

				const a = atan( parallaxMax.mul( pixelSize ).mul( FRAME_RATE_COMPENSATION ).div( Xc.length() ) ).mul( mix( float( 0.1 ), 1, slowMotion ) );
				const nonLinear = smbFrames.add( 1 ).reciprocal().toVar();
				const previousHit = this.bilinear( history.hit, smbUV );
				const h = this._decompress( mix( previousHit, currentHit, nonLinear ), depth, roughness );
				const tan = lobeTan( roughnessModified, 0.75 ).mul( mix( NoV, 1, roughnessModified ) ).mul( nonLinear ).div( h.div( frustumSize ).saturate().add( EPS ) );
				const f = a.div( max( atan( tan ), ENCODING_ERROR ) ).oneMinus().saturate().toVar();

				surfaceConfidence.assign( mix( f.mul( f ).mul( f ).mul( f ), 1, linearStep( 0.8, 0.9, roughnessModified ) ) );

			}

			// the frames the histories may hold

			const responsive = smoothstep01( roughnessModified.max( 1e-3 ).div( Math.max( o.responsiveRoughnessThreshold, 1e-3 ) ) ).toVar();
			const smc = magicCurve( roughnessModified ).toVar();

			const limit = ( frames, confidence, NoN ) => {

				const byConfidence = confidence.mul( maxFrames ).toVar();
				const byResponse = mix( smc, 1, responsive ).mul( NoN.saturate().max( EPS ).pow( mix( float( 32 ), 1, smc ).mul( responsive.oneMinus() ) ) )
					.mul( maxFrames ).max( o.responsiveMinAccumulatedFrameNum ).toVar();

				// the first does not fall below the frames of the history fix because of the response
				return [ min( frames, min( byConfidence, max( byResponse, o.historyFixFrameNum ) ) ).toVar(), min( frames, min( byConfidence, byResponse ) ).toVar() ];

			};

			const [ smbFramesFix, smbFramesUsed ] = limit( smbFrames, surfaceConfidence, smbNoN );
			const [ vmbFramesFix, vmbFramesUsed ] = limit( vmbFrames, virtualConfidence, vmbNoN );

			// the share of the virtual history

			const amount = vmbFramesUsed.sub( smbFramesUsed ).div( max( vmbFramesUsed, smbFramesUsed ).mul( 0.5 ).add( 1 ) ).add( 1 ).saturate().mul( slowMotion ).toVar();

			If( smbCatRom.not().or( vmbCatRom.not() ), () => {

				amount.assign( amount.greaterThanEqual( 0.5 ).select( 1, 0 ) );

			} );

			// history

			const historyUV = mix( smbUV, vmbUV, amount ).toVar();
			const weights = smbWeights.map( ( w, i ) => mix( w, vmbWeights[ i ], amount ).toVar() );
			const bicubic = amount.lessThan( 0.5 ).select( smbCatRom, vmbCatRom );
			const origin = ivec2( historyUV.saturate().mul( size ).sub( 0.5 ).floor() ).toVar();
			const footprint = ( load ) => applyCustomWeights( QUAD.map( ( [ x, y ] ) => load( this.clampTexel( origin.add( ivec2( x, y ) ) ) ) ), weights );

			const historyColor = this._sampleHistory( history.color(), historyUV, weights, bicubic ).max( 0 ).toVar();
			const historyHit = footprint( history.hit ).clamp( 0, 2 ).toVar();
			const historyFast = footprint( history.fast ).max( 0 ).toVar();

			// accumulation, the hit distance over fewer frames

			const framesFix = mix( smbFramesFix, vmbFramesFix, amount );
			const frames = mix( smbFramesUsed, vmbFramesUsed, amount ).toVar();
			const nonLinear = frames.add( 1 ).reciprocal().toVar();
			const hitRate = max( nonLinear, magicCurve( roughness ).mul( 0.5 * maxFrames ).add( 1 ).reciprocal() );

			const result = mix( historyColor, current, nonLinear ).toVar();
			const resultHit = mix( historyHit, currentHit, hitRate ).toVar();

			const fireflyMultiplier = frames.sub( o.historyFixFrameNum ).max( 0 ).add( 1 ).reciprocal().mul( 38 ).add( o.fireflySuppressorMinRelativeScale ).toVar();
			const fireflyX = frames.mul( o.maxBlurRadius * 0.1 );
			const fireflyFactor = fireflyX.div( fireflyX.add( 1 ) ).toVar();

			if ( o.fireflySuppressor ) {

				const value = luma( result ).toVar();

				result.assign( this._changeLuma( result, mix( value, min( value, luma( historyColor ).mul( fireflyMultiplier ) ), fireflyFactor ) ) );
				resultHit.assign( mix( resultHit, min( resultHit, historyHit.mul( nonLinear.add( 1 ) ) ), fireflyFactor ) );

			}

			// fast history

			const confidence = mix( surfaceConfidence, virtualConfidence, amount );
			const fastRate = max( confidence.oneMinus(), min( frames, o.maxFastAccumulatedFrameNum ).add( 1 ).reciprocal() ).toVar();
			const resultFast = mix( historyFast, luma( current ), fastRate ).toVar();

			if ( o.fireflySuppressor ) {

				const currentLimit = luma( historyColor ).mul( fireflyMultiplier.sub( 1 ).div( nonLinear ).add( 1 ) );

				resultFast.assign( mix( resultFast, min( resultFast, mix( historyFast, currentLimit, fastRate ) ), fireflyFactor ) );

			}

			color.assign( result );
			data1.assign( vec4( resultHit, framesFix.round(), resultFast, tracking ) );
			data2.assign( vec4( amount, curvature, bits, smbCatRom.select( 1, 0 ) ) );

		} );

		return [ store( color ), store( data1 ), data2 ];

	}

	// Fast history for the shared temporal accumulation

	_fast( signal, framesOf, history ) {

		const texel = this.texel.toVar();
		const guide = this.loadGuide( texel );
		const value = luma( signal.load( texel ) ).toVar();
		const result = value.toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const o = this.options;
			const previous = this.reproject( [ { load: ( tap ) => vec4( history.fast( tap ) ) } ], texel, this.uv, guide, o );
			const rate = min( framesOf( texel ), o.maxFastAccumulatedFrameNum ).mul( previous.valid ).add( 1 ).reciprocal();

			result.assign( mix( previous.values[ 0 ].x, value, rate ) );

		} );

		return store( vec4( result, 0, 0, 1 ) );

	}

	/**
	 * REBLUR_HistoryFix: a wide sparse blur where the history is young, then the clamps to the fast history.
	 *
	 * @param {TextureNode} signal - The accumulated signal.
	 * @param {Object} stage - `hitOf`, `framesOf`, `fastOf` and `trackingOf` of the accumulation, `clipOf` the statistics of the frame.
	 * @return {Array<Node>} The color, then the hit distance and the fast history.
	 */
	_historyFix( signal, { hitOf, framesOf, fastOf, trackingOf, clipOf } ) {

		const o = this.options;
		const size = this.resolution;
		const fixFrames = o.historyFixFrameNum;

		const texel = this.texel.toVar();
		const uv = this.uv.toVar();
		const guide = this.loadGuide( texel );
		const color = signal.load( texel ).toVar();
		const hit = ( hitOf !== null ? hitOf( texel ) : float( 0 ) ).toVar();
		const fast = ( fastOf !== null ? fastOf( texel ) : luma( color ) ).toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const N = guide.normal.toVar();
			const depth = guide.depth, roughness = guide.roughness;
			const Xc = this.worldPosition( uv, depth ).sub( this.cameraPosition ).toVar();
			const frustumSize = this.unproject.mul( depth ).mul( min( size.x, size.y ) ).toVar();
			const frames = framesOf( texel ).toVar();
			const nonLinear = frames.add( 1 ).reciprocal().toVar();
			const smc = magicCurve( roughness ).toVar();

			if ( o.historyFix ) {

				// the hit distance for the motion is better where the surface is smooth, it is a minimum

				const own = this._decompress( hit, depth, roughness );
				const hitDistance = ( trackingOf !== null ? mix( trackingOf( texel ), own, smc ) : own ).toVar();
				const hitFactor = hitDistance.div( frustumSize ).saturate();
				const compressed = this._compress( hitDistance, depth, roughness ).toVar();

				const stride = frames.lessThan( fixFrames ).select( 0.5 * o.historyFixStride, 0 )
					.mul( mix( hitFactor.sqrt().mul( 0.75 ).add( 0.25 ), 1, nonLinear ) ).mul( mix( float( 0.25 ), 1, smc ) ).round().toVar();

				If( stride.notEqual( 0 ), () => {

					const normalParam = this._normalParam( nonLinear, roughness ).toVar();
					const geometry = this._geometryParams( o.planeDistanceSensitivity, frustumSize, Xc, N );
					const hitParam = this._hitParams( compressed, nonLinear );
					const roughnessParam = relaxedRoughnessParams( roughness.mul( roughness ), Math.sqrt( o.roughnessFraction ) );
					const total = frames.add( 1 ).toVar();

					color.mulAssign( total );
					hit.mulAssign( total );

					for ( let j = - 2; j <= 2; j ++ ) {

						for ( let i = - 2; i <= 2; i ++ ) {

							if ( ( i === 0 && j === 0 ) || Math.abs( i ) + Math.abs( j ) === 4 ) continue;

							const tapUV = mirror( uv.add( vec2( i, j ).mul( stride ).div( size ) ) ).toVar();
							const tap = ivec2( tapUV.mul( size ) ).toVar();
							const tapGuide = this.loadGuide( tap );
							const tapX = this.worldPosition( tapUV, tapGuide.depth ).sub( this.cameraPosition );
							const tapHit = hitOf( tap ).toVar();

							const w = expWeight( acosApprox( tapGuide.normal.dot( N ) ), [ normalParam, 0 ] )
								.mul( expWeight( tapGuide.roughness.mul( tapGuide.roughness ), roughnessParam ) )
								.mul( framesOf( tap ).add( 1 ) )
								.mul( weight( N.dot( tapX ), geometry ) )
								.mul( tapGuide.depth.greaterThan( 0 ).select( 1, 0 ) )
								.mul( expWeight( tapHit, hitParam ) ).toVar();

							total.addAssign( w );
							color.addAssign( signal.load( tap ).mul( w ) );
							hit.addAssign( tapHit.mul( w ) );

						}

					}

					color.divAssign( total );
					hit.divAssign( total );

				} );

			}

			if ( o.fastHistory || o.antiFirefly ) {

				// where the history is young the fast history follows the fixed one

				const value = luma( color ).toVar();

				fast.assign( mix( value, fast, mix( float( 1 ), frames.div( Math.max( fixFrames, EPS ) ).saturate(), smc ) ) );

				// statistics of the fast history, in 5x5 and in the ring of 9x9 around 3x3

				const m1 = fast.toVar(), m2 = fast.mul( fast ).toVar();
				const ring1 = float( 0 ).toVar(), ring2 = float( 0 ).toVar();
				const radius = o.antiFirefly ? 4 : 2;

				for ( let j = - radius; j <= radius; j ++ ) {

					for ( let i = - radius; i <= radius; i ++ ) {

						if ( i === 0 && j === 0 ) continue;

						const inner = Math.abs( i ) <= 2 && Math.abs( j ) <= 2 && o.fastHistory;
						const outer = ( Math.abs( i ) > 1 || Math.abs( j ) > 1 ) && o.antiFirefly;

						if ( ! inner && ! outer ) continue;

						const tap = this.clampTexel( texel.add( ivec2( i, j ) ) ).toVar();
						const s = this.guide.texture().load( tap ).z.greaterThan( 0 ).select( fastOf !== null ? fastOf( tap ) : luma( signal.load( tap ) ), fast ).toVar();

						if ( inner ) {

							m1.addAssign( s );
							m2.addAssign( s.mul( s ) );

						}

						if ( outer ) {

							ring1.addAssign( s );
							ring2.addAssign( s.mul( s ) );

						}

					}

				}

				if ( o.antiFirefly ) {

					const mean = ring1.div( 72 ).toVar();
					const sigma = ring2.div( 72 ).sub( mean.mul( mean ) ).abs().sqrt().mul( 2 ).toVar();

					value.assign( value.clamp( mean.sub( sigma ), mean.add( sigma ) ) );

				}

				if ( o.fastHistory ) {

					const mean = m1.div( 25 ).toVar();
					const sigmaScale = Math.min( Math.max( o.maxBlurRadius / 2, 0 ), 1 ) * ( o.fastHistoryClampingSigmaScale - 3 ) + 3;
					const sigma = m2.div( 25 ).sub( mean.mul( mean ) ).abs().sqrt().mul( sigmaScale ).toVar();
					const enabled = o.maxFastAccumulatedFrameNum < o.maxAccumulatedFrameNum ? 1 : 0;

					value.assign( mix( value.clamp( mean.sub( sigma ), mean.add( sigma ) ), value, frames.mul( 2 * enabled ).add( 1 ).reciprocal() ) );

				}

				color.assign( this._changeLuma( color, value ) );

			}

			if ( clipOf !== null ) {

				const mean = clipOf.texture( 0 ).load( texel ).toVar();
				const range = clipOf.texture( 1 ).load( texel ).sqrt().mul( o.frameClipScale ).toVar();

				color.assign( color.clamp( mean.sub( range ), mean.add( range ) ) );

			}

		} );

		return [ store( color ), store( vec4( hit, fast, 0, 1 ) ) ];

	}

	/**
	 * REBLUR_TemporalStabilization: a luma history of its own with anti-lag, the color follows its luma.
	 *
	 * @param {TextureNode} signal - The result of the spatial passes.
	 * @param {Object} stage - `framesOf`, `trackingOf` and the `data` of the accumulation.
	 * @param {Object} history - The textures of the previous frame.
	 * @return {Array<Node>} The stabilized color, then the stabilized luma and the frames to feed forward.
	 */
	_stabilization( signal, { framesOf, trackingOf, data }, history ) {

		const o = this.options;
		const size = this.resolution;

		const texel = this.texel.toVar();
		const uv = this.uv.toVar();
		const guide = this.loadGuide( texel );
		const color = signal.load( texel ).toVar();
		const outLuma = luma( color ).toVar();
		const outFrames = framesOf( texel ).toVar();

		If( guide.depth.greaterThan( 0 ), () => {

			const N = guide.normal.toVar();
			const depth = guide.depth, roughness = guide.roughness;
			const stabilized = history.stabilized();

			// statistics of the luma around the pixel

			const value = luma( color ).toVar();
			const m1 = value.toVar(), m2 = value.mul( value ).toVar();

			for ( let j = - 1; j <= 1; j ++ ) {

				for ( let i = - 1; i <= 1; i ++ ) {

					if ( i === 0 && j === 0 ) continue;

					const tap = this.clampTexel( texel.add( ivec2( i, j ) ) ).toVar();
					const s = this.guide.texture().load( tap ).z.greaterThan( 0 ).select( luma( signal.load( tap ) ), value ).toVar();

					m1.addAssign( s );
					m2.addAssign( s.mul( s ) );

				}

			}

			m1.divAssign( 9 );

			const sigma = m2.div( 9 ).sub( m1.mul( m1 ) ).abs().sqrt().toVar();
			const frames = framesOf( texel ).toVar();

			// what the history fix left of the fireflies

			value.assign( frames.lessThan( o.historyFixFrameNum ).select( min( value, m1.mul( frames.add( 1 ).reciprocal().add( 1.2 ) ) ), value ) );

			// the history of the luma, from where the accumulation took its history

			const previous = float( 0 ).toVar();
			const quality = float( 0 ).toVar();

			if ( data !== null ) {

				const data2 = data.load( texel ).toVar();
				const amount = data2.x;
				const bit = ( index ) => data2.z.div( 1 << index ).floor().mod( 2 );

				const X = this.worldPosition( uv, depth ).toVar();
				const V = X.sub( this.cameraPosition ).normalize().negate().toVar();
				const surface = this.surfaceMotion( texel, uv, depth );
				const vmbUV = this.project( this._virtualPosition( trackingOf( texel ), data2.y, X, surface.position, N, V, roughness ) ).xy.toVar();

				const smb = bilinearFilter( surface.uv, size ), vmb = bilinearFilter( vmbUV, size );
				const smbOcclusion = QUAD.map( ( _, i ) => bit( i ).toVar() ), vmbOcclusion = QUAD.map( ( _, i ) => bit( i + 4 ).toVar() );
				const smbCatRom = data2.w.greaterThan( 0.5 );
				const vmbCatRom = sum( vmbOcclusion ).greaterThan( 3.5 ).and( smbCatRom );

				const weights = QUAD.map( ( _, i ) => mix( smbOcclusion[ i ].mul( smb.weights[ i ] ), vmbOcclusion[ i ].mul( vmb.weights[ i ] ), amount ).toVar() );
				const bicubic = o.catmullRom ? amount.lessThan( 0.5 ).select( smbCatRom, vmbCatRom ) : bool( false );

				previous.assign( this._sampleHistory( stabilized, mix( surface.uv, vmbUV, amount ), weights, bicubic ).x.max( 0 ) );
				quality.assign( mix( applyWeights( smbOcclusion, smb.weights ).saturate().sqrt(), applyWeights( vmbOcclusion, vmb.weights ).saturate().sqrt(), amount ) );

			} else {

				const reprojected = this.reproject( [ stabilized ], texel, uv, guide, o );

				previous.assign( reprojected.values[ 0 ].x.max( 0 ) );
				quality.assign( reprojected.valid );

			}

			// anti-lag: a history outside of the local range shortens the accumulation

			const range = sigma.mul( o.antilagSigmaScale );
			const clamped = previous.clamp( m1.sub( range ), m1.add( range ) );
			const difference = previous.sub( clamped ).abs().div( max( previous, clamped ).add( EPS ) );
			const antilag = difference.mul( quality.mul( frames ) ).div( o.antilagSensitivity * 4 ).add( 1 ).reciprocal().toVar();

			frames.assign( mix( min( frames, o.historyFixFrameNum ), frames, antilag ) );

			// GetTemporalAccumulationParams

			const w = quality.mul( this._nonLinear( frames ).oneMinus() ).mul( antilag ).toVar();
			const responsive = smoothstep01( roughness.max( 1e-3 ).div( Math.max( o.responsiveRoughnessThreshold, 1e-3 ) ) );
			const historyWeight = w.mul( mix( magicCurve( roughness ), 1, responsive.mul( 0.5 ).add( 0.5 ) ) );
			const box = sigma.mul( w.mul( 6 ).add( 1 ) );
			const strength = o.maxStabilizedFrameNum / ( 1 + o.maxStabilizedFrameNum );

			outLuma.assign( mix( value, previous.clamp( m1.sub( box ), m1.add( box ) ), min( historyWeight, strength ) ) );
			outFrames.assign( frames );
			color.assign( this._changeLuma( color, outLuma ) );

		} );

		return [ store( color ), store( vec4( outLuma, outFrames, 0, 1 ) ) ];

	}

}

export default ReblurLabNode;

/**
 * TSL function for the REBLUR port of the lab.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame.
 * @param {Object} [options] - `rung` and the options of the denoiser.
 * @return {ReblurLabNode}
 */
export const reblurLab = ( inputs, options ) => new ReblurLabNode( inputs, options );
