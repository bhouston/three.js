import { FloatType, HalfFloatType, Matrix4, NearestFilter, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Vector2, Vector3 } from 'three/webgpu';
import { Fn, If, exp, exp2, float, floor, hash, ivec2, log2, uint, max, mix, nodeObject, normalize, outputStruct, packNormalToOctahedral, passTexture, perspectiveDepthToViewZ, screenCoordinate, struct, texture, uniform, unpackOctahedralToNormal, vec2, vec3, vec4, isBackgroundDepth } from 'three/tsl';
import { ENV_RAY_LENGTH_THRESHOLD } from '../utils/SpecularHelpers.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();

let _rendererState;

/**
 * Base of the reflection denoisers of the SSR denoiser lab: runs a list of full screen passes in order,
 * keeps the targets of the previous frame for the passes that ask for it, and provides the surface data
 * and the reprojection the denoisers share.
 *
 * The signal is radiance premultiplied by coverage, with the coverage in alpha.
 *
 * Inputs: `color` (signal), `hitDistance` (world units scaled by the specular dominant factor, above
 * `ENV_RAY_LENGTH_THRESHOLD` for a miss), `depth`, `normal` (view space, decoded by `normalDecode`),
 * `metalRough` (roughness in g), `velocity` (NDC motion in xy, view Z motion in z) and `camera`.
 *
 * @augments Node
 */
class DenoiseLabNode extends Node {

	static get type() {

		return 'DenoiseLabNode';

	}

	/**
	 * @param {Object} inputs - The texture nodes of the frame, see above.
	 * @param {Object} [options={}] - The options of the denoiser.
	 */
	constructor( inputs, options = {} ) {

		super( 'vec4' );

		this.inputs = inputs;
		this.options = options;

		this.updateBeforeType = NodeUpdateType.FRAME;

		// counts the frames since the last reset, so that a run can be repeated exactly
		this.frame = uniform( 0 );
		this.resolution = uniform( new Vector2( 1, 1 ) );

		const camera = inputs.camera;

		this.cameraWorldMatrix = uniform( camera.matrixWorld );
		this.cameraViewMatrix = uniform( camera.matrixWorldInverse );
		this.cameraProjectionMatrix = uniform( camera.projectionMatrix );
		this.cameraPosition = uniform( new Vector3() );
		this.cameraNear = uniform( camera.near );
		this.cameraFar = uniform( camera.far );
		this.previousCameraWorldMatrix = uniform( new Matrix4() );
		this.previousCameraViewMatrix = uniform( new Matrix4() );
		this.previousCameraProjectionMatrix = uniform( new Matrix4() );
		this.previousCameraPosition = uniform( new Vector3() );

		this._passes = [];
		this._needsReset = true;
		this._outputTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType } );
		this._outputTarget.texture.name = `${ this.constructor.type }.output`;
		this._outputMaterial = new NodeMaterial();
		this._textureNode = passTexture( this, this._outputTarget.texture );

		/**
		 * World normal (octahedral), view depth (0 for the background) and roughness of the frame.
		 */
		this.guide = this.pass( 'guide', () => {

			const texel = this.texel;
			const depth = inputs.depth.load( texel ).r.toConst();
			const normal = inputs.normalDecode( inputs.normal.load( texel ) ).transformDirection( this.cameraWorldMatrix );
			const viewZ = perspectiveDepthToViewZ( depth, this.cameraNear, this.cameraFar ).negate();

			return vec4( packNormalToOctahedral( normal ), isBackgroundDepth( depth ).select( 0, viewZ ), inputs.metalRough.load( texel ).g );

		}, { type: FloatType, history: true } );

	}

	/**
	 * The texel of the fragment.
	 *
	 * @type {Node<ivec2>}
	 */
	get texel() {

		return ivec2( screenCoordinate.xy );

	}

	/**
	 * The UV of the fragment.
	 *
	 * @type {Node<vec2>}
	 */
	get uv() {

		return screenCoordinate.xy.div( this.resolution );

	}

	/**
	 * Adds a pass. Its result is read with `texture( index )` and, with `history`, that of the previous frame with `previous( index )`.
	 *
	 * @param {string} name - The name of the pass.
	 * @param {Function} build - The body of the shader, returns the color or an array with a color per attachment.
	 * @param {Object} [options] - `type`, `count` of attachments, `history` to keep the previous frame, `filter` and `scale` of the size.
	 * @return {Object} The pass.
	 */
	pass( name, build, { type = HalfFloatType, count = 1, history = false, filter = NearestFilter, scale = 1 } = {} ) {

		const targets = [];

		for ( let i = 0; i < ( history ? 2 : 1 ); i ++ ) {

			const target = new RenderTarget( 1, 1, { depthBuffer: false, type, count, minFilter: filter, magFilter: filter } );
			target.textures.forEach( ( map, index ) => map.name = `${ this.constructor.type }.${ name }.${ index }.${ i }` );
			targets.push( target );

		}

		const node = ( target ) => target.textures.map( ( map ) => {

			const textureNode = texture( map );
			textureNode.mergeable = false;

			return textureNode;

		} );

		const current = node( targets[ 0 ] );
		const previous = history ? node( targets[ 1 ] ) : null;

		const pass = {
			name, targets, scale, history, currentNodes: current, previousNodes: previous,
			material: new NodeMaterial(),
			texture: ( index = 0 ) => current[ index ],
			previous: ( index = 0 ) => previous[ index ]
		};

		pass.material.name = `${ this.constructor.type }.${ name }`;

		if ( count > 1 ) {

			const names = targets[ 0 ].textures.map( ( map, i ) => `output${ i }` );
			const outputs = struct( Object.fromEntries( names.map( ( key ) => [ key, 'vec4' ] ) ) );
			const result = Fn( () => outputs( ...build() ) )();

			pass.material.fragmentNode = outputStruct( ...names.map( ( key ) => result.get( key ) ) );

		} else {

			pass.material.fragmentNode = Fn( build )();

		}

		this._passes.push( pass );

		return pass;

	}

	/**
	 * Sets the node the denoiser returns.
	 *
	 * @param {Node<vec4>} node - The denoised signal.
	 */
	setOutput( node ) {

		this._outputMaterial.fragmentNode = nodeObject( node ).load( this.texel );

	}

	/**
	 * Returns the result of the denoiser.
	 *
	 * @return {PassTextureNode} The denoised signal.
	 */
	getTextureNode() {

		return this._textureNode;

	}

	/**
	 * The number of full screen passes of a frame, without the guide and the copy to the output.
	 *
	 * @type {number}
	 */
	get passCount() {

		return this._passes.length - 1;

	}

	/**
	 * The bytes per pixel of the frame that the targets of the passes hold.
	 *
	 * @type {number}
	 */
	get memory() {

		return this._passes.reduce( ( total, pass ) => total + pass.targets.length * pass.targets[ 0 ].textures.length * ( pass.targets[ 0 ].texture.type === FloatType ? 16 : 8 ) * pass.scale * pass.scale, 0 );

	}

	/**
	 * Forgets the history, the next frame starts from scratch.
	 */
	reset() {

		this._needsReset = true;

	}

	// Surface data

	/**
	 * Surface of a texel: `normal` (world), `depth` (view, 0 for the background) and `roughness`.
	 *
	 * @param {Node<ivec2>} texel - The texel.
	 * @param {boolean} [previous=false] - Whether to read the previous frame.
	 * @return {Object} The surface.
	 */
	loadGuide( texel, previous = false ) {

		const value = ( previous ? this.guide.previous() : this.guide.texture() ).load( texel ).toVar();

		return { normal: unpackOctahedralToNormal( value.xy ), depth: value.z, roughness: value.w, value };

	}

	/**
	 * View position of a UV at a view depth.
	 *
	 * @param {Node<vec2>} uv - The UV.
	 * @param {Node<float>} depth - The view depth.
	 * @param {boolean} [previous=false] - Whether to use the camera of the previous frame.
	 * @return {Node<vec3>} The view position.
	 */
	viewPosition( uv, depth, previous = false ) {

		const projection = previous ? this.previousCameraProjectionMatrix : this.cameraProjectionMatrix;
		const ndc = vec2( uv.x.mul( 2 ).sub( 1 ), uv.y.mul( - 2 ).add( 1 ) );

		return vec3( ndc.x.mul( depth ).div( projection.element( 0 ).element( 0 ) ), ndc.y.mul( depth ).div( projection.element( 1 ).element( 1 ) ), depth.negate() );

	}

	/**
	 * World position of a UV at a view depth.
	 *
	 * @param {Node<vec2>} uv - The UV.
	 * @param {Node<float>} depth - The view depth.
	 * @param {boolean} [previous=false] - Whether to use the camera of the previous frame.
	 * @return {Node<vec3>} The world position.
	 */
	worldPosition( uv, depth, previous = false ) {

		return ( previous ? this.previousCameraWorldMatrix : this.cameraWorldMatrix ).mul( vec4( this.viewPosition( uv, depth, previous ), 1 ) ).xyz;

	}

	/**
	 * UV (xy) and view depth (z) of a world position.
	 *
	 * @param {Node<vec3>} position - The world position.
	 * @param {boolean} [previous=true] - Whether to use the camera of the previous frame.
	 * @return {Node<vec3>} The UV and the view depth.
	 */
	project( position, previous = true ) {

		const view = ( previous ? this.previousCameraViewMatrix : this.cameraViewMatrix ).mul( vec4( position, 1 ) ).toVar();
		const clip = ( previous ? this.previousCameraProjectionMatrix : this.cameraProjectionMatrix ).mul( view ).toVar();
		const ndc = clip.xy.div( clip.w.max( 1e-5 ) );

		return vec3( ndc.x.mul( 0.5 ).add( 0.5 ), ndc.y.mul( - 0.5 ).add( 0.5 ), view.z.negate() );

	}

	/**
	 * Where the surface of a texel was in the previous frame: `uv`, view `depth` and world `position` of that frame.
	 *
	 * @param {Node<ivec2>} texel - The texel.
	 * @param {Node<vec2>} uv - Its UV.
	 * @param {Node<float>} depth - Its view depth.
	 * @return {Object} The previous surface point.
	 */
	surfaceMotion( texel, uv, depth ) {

		const velocity = this.inputs.velocity.load( texel ).xyz.toVar();
		const previousUV = uv.sub( velocity.xy.mul( vec2( 0.5, - 0.5 ) ) ).toVar();
		const previousDepth = depth.add( velocity.z ).toVar();

		return { uv: previousUV, depth: previousDepth, position: this.worldPosition( previousUV, previousDepth, true ).toVar(), velocity };

	}

	/**
	 * Where the reflection seen at a surface point was in the previous frame, for a flat reflector: the UV of
	 * the point at the hit distance behind the surface.
	 *
	 * @param {Node<vec3>} position - The world position of the surface in the previous frame.
	 * @param {Node<vec3>} viewDirection - The direction from the camera to the surface.
	 * @param {Node<float>} hitDistance - The hit distance.
	 * @return {Node<vec2>} The UV in the previous frame.
	 */
	virtualMotion( position, viewDirection, hitDistance ) {

		return this.project( position.add( viewDirection.mul( hitDistance ) ) ).xy;

	}

	/**
	 * The four texels around a UV with their bilinear weights.
	 *
	 * @param {Node<vec2>} uv - The UV.
	 * @return {Array<Object>} The taps, `texel` and `weight` each.
	 */
	bilinearTaps( uv ) {

		const position = uv.mul( this.resolution ).sub( 0.5 ).toVar();
		const origin = ivec2( position.floor() ).toVar();
		const f = position.fract().toVar();

		return [
			{ texel: origin, weight: f.x.oneMinus().mul( f.y.oneMinus() ) },
			{ texel: origin.add( ivec2( 1, 0 ) ), weight: f.x.mul( f.y.oneMinus() ) },
			{ texel: origin.add( ivec2( 0, 1 ) ), weight: f.x.oneMinus().mul( f.y ) },
			{ texel: origin.add( ivec2( 1, 1 ) ), weight: f.x.mul( f.y ) }
		];

	}

	/**
	 * Whether a texel is inside the frame.
	 *
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<bool>} Whether it can be read.
	 */
	inside( texel ) {

		const size = ivec2( this.resolution );

		return texel.x.greaterThanEqual( 0 ).and( texel.y.greaterThanEqual( 0 ) ).and( texel.x.lessThan( size.x ) ).and( texel.y.lessThan( size.y ) );

	}

	/**
	 * Bilinear sample of textures of the previous frame, optionally leaving out the texels of another surface.
	 *
	 * @param {Array<TextureNode>} textures - The textures to sample.
	 * @param {Node<vec2>} uv - The UV in the previous frame.
	 * @param {?Object} [surface=null] - Rejects by `position` and `normal` (world, previous frame) with the `depth` of the pixel, `planeDistance` and `normalThreshold`.
	 * @return {Object} `values` per texture and `weight`, the part of the footprint that was kept.
	 */
	sampleHistory( textures, uv, surface = null ) {

		const sums = textures.map( () => vec4( 0 ).toVar() );
		const weightSum = float( 0 ).toVar();

		for ( const tap of this.bilinearTaps( uv ) ) {

			const weight = tap.weight.mul( this.inside( tap.texel ).select( 1, 0 ) ).toVar();

			if ( surface !== null ) {

				const guide = this.loadGuide( tap.texel, true );
				const tapUV = vec2( tap.texel ).add( 0.5 ).div( this.resolution );
				const planeDistance = this.worldPosition( tapUV, guide.depth, true ).sub( surface.position ).dot( surface.normal ).abs();

				const valid = guide.depth.greaterThan( 0 )
					.and( planeDistance.lessThan( surface.depth.mul( surface.planeDistance ?? 0.01 ) ) )
					.and( guide.normal.dot( surface.normal ).greaterThan( surface.normalThreshold ?? 0.9 ) );

				weight.mulAssign( valid.select( 1, 0 ) );

			}

			textures.forEach( ( node, i ) => sums[ i ].addAssign( node.load( tap.texel ).mul( weight ) ) );
			weightSum.addAssign( weight );

		}

		return { values: sums.map( ( sum ) => sum.div( weightSum.max( 1e-4 ) ) ), weight: weightSum };

	}

	/**
	 * Bilinear blend of what `load( texel )` returns for the four texels around a UV, clamped to the frame.
	 *
	 * @param {Function} load - Returns the value of a texel.
	 * @param {Node<vec2>} uv - The UV.
	 * @return {Node} The blend.
	 */
	bilinear( load, uv ) {

		return this.bilinearTaps( uv ).map( ( tap ) => load( this.clampTexel( tap.texel ) ).mul( tap.weight ) ).reduce( ( a, b ) => a.add( b ) );

	}

	/**
	 * Bilinear blend of the surface data around a UV: `normal` (not normalized), `depth` and `roughness`.
	 *
	 * @param {Node<vec2>} uv - The UV.
	 * @param {boolean} [previous=true] - Whether to read the previous frame.
	 * @return {Object} The surface.
	 */
	sampleGuide( uv, previous = true ) {

		const value = this.bilinear( ( texel ) => {

			const guide = this.loadGuide( texel, previous );

			return vec4( guide.normal, guide.depth );

		}, uv ).toVar();

		return { normal: value.xyz, depth: value.w, roughness: this.bilinear( ( texel ) => this.loadGuide( texel, previous ).roughness, uv ) };

	}

	/**
	 * The texel inside the frame closest to a texel.
	 *
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<ivec2>} The clamped texel.
	 */
	clampTexel( texel ) {

		return texel.clamp( ivec2( 0 ), ivec2( this.resolution ).sub( 1 ) );

	}

	/**
	 * History of the surface of a texel (B2 to B4): by the motion of the surface, without the texels of another
	 * surface, and where the reflection has a hit from where a flat reflector showed it.
	 *
	 * @param {Array<TextureNode>} history - The textures of the previous frame.
	 * @param {Node<ivec2>} texel - The texel.
	 * @param {Node<vec2>} uv - Its UV.
	 * @param {Object} guide - Its surface.
	 * @param {Object} [options] - `motion`, `rejection` and `virtualPoint`.
	 * @return {Object} `values` per texture and `valid`, 0 without a history.
	 */
	reproject( history, texel, uv, guide, { motion = true, rejection = true, virtualPoint = true } = {} ) {

		const values = history.map( () => vec4( 0 ).toVar() );
		const valid = float( 1 ).toVar();
		const historyUV = vec2( uv ).toVar();

		if ( motion === false ) {

			history.forEach( ( node, i ) => values[ i ].assign( node.load( texel ) ) );

			return { values, valid, uv: historyUV };

		}

		const surface = this.surfaceMotion( texel, uv, guide.depth );
		const test = rejection ? { position: surface.position, normal: guide.normal, depth: guide.depth } : null;
		const sample = this.sampleHistory( history, surface.uv, test );

		sample.values.forEach( ( value, i ) => values[ i ].assign( value ) );
		valid.assign( sample.weight.greaterThan( 0.01 ).select( 1, 0 ) );
		historyUV.assign( surface.uv );

		if ( virtualPoint === true ) {

			const hitDistance = this.meanHitDistance( texel ).toVar();

			If( hitDistance.greaterThan( 0 ), () => {

				const viewDirection = normalize( this.worldPosition( uv, guide.depth ).sub( this.cameraPosition ) );
				const virtualUV = this.virtualMotion( surface.position, viewDirection, hitDistance ).toVar();
				const virtual = this.sampleHistory( history, virtualUV, test );

				If( virtual.weight.greaterThan( 0.01 ), () => {

					virtual.values.forEach( ( value, i ) => values[ i ].assign( value ) );
					valid.assign( 1 );
					historyUV.assign( virtualUV );

				} );

			} );

		}

		return { values, valid, surface, uv: historyUV };

	}

	/**
	 * Adds two passes for the mean (attachment 0) and the variance (attachment 1) of a signal under a 9x9 Gaussian.
	 *
	 * @param {string} name - The name of the passes.
	 * @param {Function} signal - Returns the texture node to measure, called when the shader builds.
	 * @param {Object} [options] - Options of the pass with the result, `history` for one.
	 * @return {Object} The pass with the result.
	 */
	moments( name, signal, options = {} ) {

		const radius = 4;
		const weights = Array.from( { length: radius * 2 + 1 }, ( _, i ) => Math.exp( - 3 * ( i - radius ) ** 2 / ( radius + 1 ) ** 2 ) );
		const total = weights.reduce( ( a, b ) => a + b );

		const blur = ( first, second, axis ) => {

			const texel = this.texel.toVar();
			const sum1 = vec4( 0 ).toVar();
			const sum2 = vec4( 0 ).toVar();

			weights.forEach( ( weight, i ) => {

				const tap = this.clampTexel( texel.add( ivec2( axis[ 0 ] * ( i - radius ), axis[ 1 ] * ( i - radius ) ) ) ).toVar();
				const value = first.load( tap ).toVar();

				sum1.addAssign( value.mul( weight / total ) );
				sum2.addAssign( ( second !== null ? second.load( tap ) : value.mul( value ) ).mul( weight / total ) );

			} );

			return [ sum1, sum2 ];

		};

		const horizontal = this.pass( `${ name }H`, () => blur( signal(), null, [ 1, 0 ] ), { count: 2 } );

		return this.pass( `${ name }V`, () => {

			const [ mean, square ] = blur( horizontal.texture( 0 ), horizontal.texture( 1 ), [ 0, 1 ] );

			return [ mean, square.sub( mean.mul( mean ) ).abs() ];

		}, { count: 2, ...options } );

	}

	/**
	 * Mean hit distance of the hits around a texel, 0 without one.
	 *
	 * @param {Node<ivec2>} texel - The texel.
	 * @return {Node<float>} The hit distance.
	 */
	meanHitDistance( texel ) {

		const sum = vec2( 0 ).toVar();

		for ( let y = - 1; y <= 1; y ++ ) {

			for ( let x = - 1; x <= 1; x ++ ) {

				const distance = this.inputs.hitDistance.load( texel.add( ivec2( x, y ) ) ).r;

				sum.addAssign( distance.greaterThan( 0 ).and( distance.lessThan( ENV_RAY_LENGTH_THRESHOLD ) ).select( vec2( distance, 1 ), vec2( 0 ) ) );

			}

		}

		return sum.x.div( sum.y.max( 1 ) );

	}

	/**
	 * Adds the temporal accumulation shared by the ladders: color in attachment 0, frame count in the r of attachment 1.
	 *
	 * @param {Node<vec4>} signal - The signal to accumulate.
	 * @param {Object} [options] - `motion`, `rejection`, `virtualPoint`, `maxFrames`, `roughnessFrames` (a function of roughness), `feedback` (the history to read in place of the own result), `type`, `rounding` of half float writes ('down' as Apple GPUs write them, 'nearest' or 'dither'), and `antiLag` with `antiLagSigma` and `antiLagGain`.
	 * @return {Object} The pass.
	 */
	temporalPass( signal, { motion = true, rejection = true, virtualPoint = true, maxFrames = 32, roughnessFrames = null, feedback = null, type = HalfFloatType, rounding = 'nearest', antiLag = false, antiLagSigma = 4, antiLagGain = 1 } = {} ) {

		// anti-lag compares the mean of the frame around a pixel with the mean of its history, the same 9x9 Gaussian for both

		const frame = antiLag ? this.moments( 'frameMoments', () => signal ) : null;
		let settled = null;

		const temporal = this.pass( 'temporal', () => {

			const texel = this.texel.toVar();
			const uv = this.uv.toVar();
			const guide = this.loadGuide( texel );
			const current = signal.load( texel ).toVar();

			const color = current.toVar();
			const count = float( 1 ).toVar();

			If( guide.depth.greaterThan( 0 ), () => {

				const history = this.reproject( [ feedback ?? temporal.previous( 0 ), temporal.previous( 1 ) ], texel, uv, guide, { motion, rejection, virtualPoint } );
				const result = history.values[ 0 ];
				const frames = history.values[ 1 ].r.mul( history.valid );

				const limit = roughnessFrames !== null ? max( 1, roughnessFrames( guide.roughness ).mul( maxFrames ) ) : float( maxFrames );

				count.assign( frames.add( 1 ).min( limit ) );

				if ( antiLag ) {

					// a change above the noise of the two means shortens the history by its share of the level, as A-SVGF does

					const frameMean = frame.texture( 0 ).load( texel ).rgb.toVar();
					const settledMean = settled.previous( 0 ).sample( history.uv ).rgb.toVar();
					const noise = frame.texture( 1 ).load( texel ).rgb.mul( frames.max( 1 ).reciprocal().add( 1 ).mul( MOMENTS_NOISE ) ).sqrt().mul( antiLagSigma );
					const change = frameMean.sub( settledMean ).abs().sub( noise ).max( 0 ).div( max( frameMean, settledMean ).add( 1e-3 ) );
					const lambda = max( change.r, change.g, change.b ).mul( antiLagGain ).saturate().mul( history.valid );

					count.assign( mix( count.reciprocal(), 1, lambda ).reciprocal() );

				}

				color.assign( mix( result, current, count.reciprocal() ) );

			} );

			// half float writes round down on Apple GPUs: round to the nearest, or add a random part of the step to the next half float

			if ( type === HalfFloatType && rounding === 'nearest' ) color.assign( roundHalf( color ) );

			if ( type === HalfFloatType && rounding === 'dither' ) {

				const noise = hash( uint( texel.x ).add( uint( texel.y ).mul( 7919 ) ).add( uint( this.frame ).mul( 104729 ) ) );

				color.addAssign( exp2( floor( log2( color.abs().max( 1e-6 ) ) ).sub( 10 ) ).mul( noise ) );

			}

			return [ color, vec4( count, 0, 0, 1 ) ];

		}, { type, count: 2, history: true } );

		if ( antiLag ) settled = this.moments( 'settledMoments', () => temporal.texture( 0 ), { history: true } );

		return temporal;

	}

	setup( builder ) {

		// the inputs have to render before this node

		for ( const input of Object.values( this.inputs ) ) {

			if ( input !== null && input.isNode === true ) input.build( builder );

		}

		return this._textureNode;

	}

	updateBefore( frame ) {

		const { renderer } = frame;
		const { width, height } = this.inputs.depth.value.image;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		if ( this.resolution.value.x !== width || this.resolution.value.y !== height ) {

			this.resolution.value.set( width, height );
			this._outputTarget.setSize( width, height );

			for ( const pass of this._passes ) {

				for ( const target of pass.targets ) target.setSize( Math.ceil( width * pass.scale ), Math.ceil( height * pass.scale ) );

			}

			this._needsReset = true;

		}

		const camera = this.inputs.camera;

		this.cameraPosition.value.setFromMatrixPosition( camera.matrixWorld );

		if ( this._needsReset === true ) {

			this._needsReset = false;
			this.frame.value = 0;

			renderer.setClearColor( 0x000000, 0 );

			for ( const pass of this._passes ) {

				for ( const target of pass.targets ) {

					renderer.setRenderTarget( target );
					renderer.clear();

				}

			}

			this._storeCamera();

		}

		// the previous frame is in the target that this frame does not write

		const index = this.frame.value % 2;

		for ( const pass of this._passes ) {

			pass.target = pass.targets[ pass.history ? index : 0 ];
			pass.currentNodes.forEach( ( node, i ) => node.value = pass.target.textures[ i ] );

			if ( pass.history ) pass.previousNodes.forEach( ( node, i ) => node.value = pass.targets[ 1 - index ].textures[ i ] );

		}

		this.beforePasses( frame );

		for ( const pass of this._passes ) {

			_quadMesh.material = pass.material;
			renderer.setRenderTarget( pass.target );
			_quadMesh.render( renderer );

		}

		_quadMesh.material = this._outputMaterial;
		renderer.setRenderTarget( this._outputTarget );
		_quadMesh.render( renderer );

		this._storeCamera();
		this.frame.value ++;

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * Called before the passes of a frame render, for uniforms that change per frame.
	 */
	beforePasses( /* frame */ ) {}

	_storeCamera() {

		const camera = this.inputs.camera;

		this.previousCameraWorldMatrix.value.copy( camera.matrixWorld );
		this.previousCameraViewMatrix.value.copy( camera.matrixWorldInverse );
		this.previousCameraProjectionMatrix.value.copy( camera.projectionMatrix );
		this.previousCameraPosition.value.copy( this.cameraPosition.value );

	}

	dispose() {

		for ( const pass of this._passes ) {

			for ( const target of pass.targets ) target.dispose();

			pass.material.dispose();

		}

		this._outputTarget.dispose();
		this._outputMaterial.dispose();

	}

}

// history of 8 to 32 frames by GGX alpha, the curve of AMD's denoiser

/**
 * A color for a half float target that Apple GPUs round down: the scale turns that into rounding to about the nearest.
 *
 * @param {Node} color - The color to store.
 * @return {Node} The color to write.
 */
export const roundHalf = ( color ) => color.mul( 1 + 2 ** - 12 );

// share of the variance of a pixel that is left in its mean under the 9x9 Gaussian of `moments()`
const MOMENTS_NOISE = ( () => {

	const weights = Array.from( { length: 9 }, ( _, i ) => Math.exp( - 3 * ( i - 4 ) ** 2 / 25 ) );
	const total = weights.reduce( ( a, b ) => a + b );

	return weights.reduce( ( a, b ) => a + ( b / total ) ** 2, 0 ) ** 2;

} )();

export const roughnessFrames = ( roughness ) => max( 0.25, exp( roughness.mul( roughness ).mul( - 100 ) ).oneMinus() );

const TEMPORAL_RUNGS = {
	B1: { motion: false },
	B2: { rejection: false, virtualPoint: false },
	B3: { virtualPoint: false },
	B4: {},
	B5: { roughnessFrames }
};

/**
 * The temporal accumulation alone, the shared base of the ladders: `rung` `'B1'` (same pixel), `'B2'` (surface motion),
 * `'B3'` (rejection per texel), `'B4'` (virtual point) or `'B5'` (shorter history on glossy surfaces). `float` keeps the
 * history in 32 bit floats.
 *
 * @augments DenoiseLabNode
 */
class TemporalLabNode extends DenoiseLabNode {

	static get type() {

		return 'TemporalLabNode';

	}

	constructor( inputs, options = {} ) {

		super( inputs, { ...TEMPORAL_RUNGS[ options.rung ?? 'B4' ], ...options, type: options.float ? FloatType : HalfFloatType } );

		this.setOutput( this.temporalPass( inputs.color, this.options ).texture() );

	}

}

/**
 * Input with more than one ray per pixel: the mean of the input and of `inputs.extra`, further traces of the frame.
 * With `adaptive` only where the previous frame does not show the surface and in the first `warmFrames` frames; `mask`
 * returns where that is instead.
 *
 * @augments DenoiseLabNode
 */
class RayBudgetLabNode extends DenoiseLabNode {

	static get type() {

		return 'RayBudgetLabNode';

	}

	constructor( inputs, options = {} ) {

		super( inputs, { adaptive: false, warmFrames: 4, mask: false, ...options } );

		const { adaptive, warmFrames, mask } = this.options;
		const extra = inputs.extra ?? [];

		const combine = this.pass( 'combine', () => {

			const texel = this.texel.toVar();
			const first = inputs.color.load( texel ).toVar();
			const mean = extra.reduce( ( sum, node ) => sum.add( node.load( texel ) ), first ).div( extra.length + 1 );

			if ( adaptive === false ) return mask ? vec4( 1 ) : mean;

			const history = this.reproject( [ this.guide.previous() ], texel, this.uv.toVar(), this.loadGuide( texel ), { virtualPoint: false } );
			const missing = history.valid.lessThan( 0.5 ).or( this.frame.lessThan( warmFrames ) );

			return mask ? vec4( vec3( missing.select( 1, 0 ) ), 1 ) : missing.select( mean, first );

		} );

		this.setOutput( combine.texture() );

	}

	setup( builder ) {

		for ( const node of this.inputs.extra ?? [] ) node.build( builder );

		return super.setup( builder );

	}

}

export default DenoiseLabNode;

/**
 * TSL function for the temporal accumulation of the lab.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame.
 * @param {Object} [options] - The options of {@link DenoiseLabNode#temporalPass}.
 * @return {TemporalLabNode}
 */
export const temporalLab = ( inputs, options ) => new TemporalLabNode( inputs, options );

/**
 * TSL function for an input with a ray budget.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame, with the further traces in `extra`.
 * @param {Object} [options] - `adaptive`, `warmFrames` and `mask`.
 * @return {RayBudgetLabNode}
 */
export const rayBudgetLab = ( inputs, options ) => new RayBudgetLabNode( inputs, options );
