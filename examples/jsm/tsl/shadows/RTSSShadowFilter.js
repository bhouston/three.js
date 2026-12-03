import { NodeUpdateType, Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, bool, float, frameId, hash, int, interleavedGradientNoise, ivec2, max, min, nodeObject, reference, renderGroup, screenCoordinate, texture, textureLoad, uint, uniform, vec2, vec3 } from 'three/tsl';
import { hiZ } from '../display/HiZNode.js';
import { traceHiZ } from '../utils/traceHiZ.js';

// one depth hierarchy per shadow map, shared by all materials

const _hierarchies = new WeakMap();

function getHierarchy( depthTexture ) {

	let hierarchy = _hierarchies.get( depthTexture );

	if ( hierarchy === undefined ) {

		const node = hiZ( texture( depthTexture ), { nearest: true } );

		hierarchy = { node, renderId: - 1, dirty: true };
		_hierarchies.set( depthTexture, hierarchy );

		depthTexture.addEventListener( 'dispose', () => node.dispose() );

	}

	return hierarchy;

}

// Builds the hierarchy once per render in which the shadow map was rendered. Nodes inside a shadow filter update before the shadow map is rendered,
// so this runs from a uniform update, which follows it.

function updateHierarchy( hierarchy, frame ) {

	if ( hierarchy.dirty === false || hierarchy.renderId === frame.renderId ) return;

	hierarchy.renderId = frame.renderId;
	hierarchy.dirty = false;

	const { scene, object, camera, material } = frame;

	hierarchy.node.updateBefore( frame );

	// the compute dispatches reset the shared frame
	frame.scene = scene;
	frame.object = object;
	frame.camera = camera;
	frame.material = material;
	frame.compute = null;

}

/**
 * Returns a shadow filter that traces rays towards a disk light through the shadow map, read as a heightfield
 * (Ray Traced Soft Shadows). Assign it to `light.shadow.filterNode` of a directional light.
 *
 * The sample pattern changes every frame. Use a few rays with TRAA, or more rays for a smoother frame.
 *
 * ```js
 * light.shadow.filterNode = rtssShadowFilter( { angle: 0.03, rays: 2 } );
 * ```
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of the light in radians.
 * @param {Node<int>|number} [options.rays=8] - The number of rays per pixel.
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray between its endpoints, or the traversal budget per ray with `acceleration: 'trace'`.
 * @param {('none'|'cull'|'trace')} [options.acceleration='none'] - `cull` builds a min/max depth hierarchy of the shadow map, skips fragments no occluder can reach and shortens the rays of the others. `trace` also replaces the fixed steps by a hierarchical traversal. WebGPU only.
 * @param {Node<float>|number} [options.thickness=0] - Extra depth, in world units, behind a surface that still blocks a ray with `acceleration: 'trace'`.
 * @return {Function} The shadow filter.
 */
export function rtssShadowFilter( { angle = 0.02, rays = 8, steps = 8, acceleration = 'none', thickness = 0 } = {} ) {

	angle = nodeObject( angle );
	rays = int( rays );
	steps = int( steps );

	return Fn( ( { depthTexture, shadowCoord, shadow }, builder ) => {

		const camera = shadow.camera;

		// The WebGL backend requires a non-comparison depth texture for raw texel reads.
		if ( builder.renderer.backend.isWebGLBackend ) depthTexture.compareFunction = null;

		const hierarchy = ( acceleration !== 'none' && builder.renderer.backend.isWebGPUBackend === true ) ? getHierarchy( depthTexture ) : null;
		const trace = hierarchy !== null && acceleration === 'trace';

		// world size of the shadow frustum
		const extents = uniform( new Vector3() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

			if ( hierarchy !== null ) updateHierarchy( hierarchy, frame );

			self.value.set( ( camera.right - camera.left ) / camera.zoom, ( camera.top - camera.bottom ) / camera.zoom, camera.far - camera.near );

		} );
		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const load = ( uv ) => textureLoad( depthTexture, ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) ) ).r;

		if ( hierarchy !== null ) {

			// Runs before the shadow map is rendered, while the shadow still reports that it will be.
			extents.updateBeforeType = NodeUpdateType.RENDER;
			extents.updateBefore = () => {

				if ( shadow.needsUpdate || shadow.autoUpdate ) hierarchy.dirty = true;

			};

		}

		// depth decreases towards the light, unless reversed
		const reversed = builder.renderer.reversedDepthBuffer === true;
		const towardsLight = reversed ? 1 : - 1;
		const depthToNear = ( reversed ? shadowCoord.z.oneMinus() : shadowCoord.z ).max( 0 ).toConst();
		const depthToUV = extents.z.div( extents.xy ).toConst();

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) ).toConst();
		const seed = screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) ).add( frameId.mul( 26699 ) ).toConst();
		const phi = hash( seed ).mul( Math.PI * 2 ).toConst();
		const radialJitter = hash( seed.add( 1 ) ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();
		const behind = ( z, raw ) => z.sub( raw ).mul( - towardsLight );

		// All rays end at the same receiver, so read its depth once per fragment.
		const receiverGap = behind( shadowCoord.z, load( shadowCoord.xy ) ).toConst();
		const tangent = angle.tan().toConst();
		const lit = float( 0 ).toVar();

		// The highest an occluder can be above the receiver, in normalized depth.
		const height = depthToNear.toVar();
		const converged = bool( false ).toVar();

		if ( hierarchy !== null ) {

			// An occluder at a height only blocks rays within the light's cone at that height. Bound the height by
			// the nearest depth around the receiver, which shrinks the cone, and repeat.
			const nearerOf = reversed ? max : min;
			const pixel = shadowCoord.xy.mul( mapSize ).toConst();
			const texelsPerDepth = tangent.mul( max( depthToUV.x.mul( mapSize.x ), depthToUV.y.mul( mapSize.y ) ) ).toConst();

			Loop( { start: int( 0 ), end: int( 4 ), name: 'refine' }, () => {

				const radius = height.mul( texelsPerDepth ).toConst();

				If( radius.lessThan( 0.5 ), () => {

					converged.assign( true );
					Break();

				} );

				// four cells of at least twice the radius cover the cone
				const mip = uint( radius.mul( 2 ).log2().ceil().clamp( 0, float( hierarchy.node.levelCount ) ) ).toConst();
				const nearest = ( x, y ) => hierarchy.node.getPixelCellNode( mip, pixel.add( vec2( x, y ).mul( radius ) ) ).depth;

				height.assign( behind( shadowCoord.z, nearerOf( nearerOf( nearest( - 1, - 1 ), nearest( 1, - 1 ) ), nearerOf( nearest( - 1, 1 ), nearest( 1, 1 ) ) ) ).clamp( 0, height ) );

			} );

		}

		If( converged, () => {

			// Only the receiver's own texel is left: a hard shadow test.
			lit.assign( float( receiverGap.lessThanEqual( 0 ) ).mul( float( rays ) ) );

		} ).Else( () => {

			Loop( { start: int( 0 ), end: rays, name: 'ray' }, ( { ray } ) => {

				// Stratify in disk area and cover the full area of each annulus over time.
				const radius = float( ray ).add( radialJitter ).div( float( rays ) ).sqrt();
				const theta = float( ray ).mul( 2.399963229728653 ).add( phi );
				const disk = vec2( theta.cos(), theta.sin() ).mul( radius ).mul( tangent );

				// Shadow coordinate change per unit of normalized depth towards the light.
				const direction = vec3( disk.mul( depthToUV ), float( towardsLight ) ).toConst();

				// Clip the ray to the shadow camera's near plane and the sides of the shadow map.
				const lateralSpeed = abs( direction.xy );
				const distanceToSide = direction.xy.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy );
				const exit = lateralSpeed.greaterThan( 0 ).select( distanceToSide.div( lateralSpeed.max( 1e-8 ) ), vec2( depthToNear ) );
				const depthSpan = min( hierarchy !== null ? height.add( 1e-5 ) : depthToNear, depthToNear, min( exit.x, exit.y ) ).toConst();

				// Bound the extrapolated depth change relative to the ray's depth span.
				const slopeLimit = depthSpan.mul( 0.5 ).toConst();
				const negativeSlopeLimit = slopeLimit.negate().toConst();

				const rayOffset = direction.mul( depthSpan ).toConst();

				if ( trace ) {

					// A ray is blocked where it rises through the surface: it is behind a texel by no more than it rises
					// across one texel. Rays may pass behind surfaces that are further in front, as below a floating object.
					const texels = abs( rayOffset.xy.mul( mapSize ) );
					const window = depthSpan.div( max( texels.x, texels.y ).max( 1 ) ).mul( 1.5 ).add( nodeObject( thickness ).div( extents.z ) ).toConst();

					const result = traceHiZ( hierarchy.node, shadowCoord.xyz, shadowCoord.xyz.add( rayOffset ), {
						near: float( 0 ),
						far: float( 1 ),
						maxSteps: steps,
						passRejected: true,
						// a coarse cell blocks the ray without descending when the ray leaves it behind all of its surfaces
						anyHit: true,
						depthTolerance: 2e-7,
						isHidden: () => bool( true ),
						acceptHit: ( uv, s, raw ) => {

							const gap = behind( shadowCoord.z.add( rayOffset.z.mul( s ) ), raw ).toConst();

							return gap.greaterThan( - 2e-7 ).and( gap.lessThanEqual( window ) );

						}
					} );

					// a ray out of budget is most likely below an occluder
					lit.addAssign( float( result.hit.or( result.exhausted ).not() ) );

					return;

				}

				const origin = shadowCoord.add( rayOffset ).toConst();

				const depthHistory = load( origin.xy ).toVar();
				const historyS = float( 0 ).toVar();
				const depthSlope = float( 0 ).toVar();
				const previousS = float( 0 ).toVar();

				// a far end below a surface is assumed to be blocked
				const blocked = behind( origin.z, depthHistory ).greaterThan( 0 ).toVar();

				const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

				// March towards the receiver through the jittered samples.
				Loop( { start: int( 0 ), end: steps, name: 'index' }, ( { index } ) => {

					If( blocked, () => {

						Break();

					} );

					const s = float( index ).add( jitter ).mul( stepScale ).oneMinus().pow2().oneMinus().toConst();
					const position = shadowCoord.add( rayOffset.mul( s.oneMinus() ) ).toConst();
					const raw = load( position.xy ).toConst();
					const gap = behind( position.z, raw ).toConst();

					// The hit window spans one depth step, with a small allowance for floating-point error.
					const tolerance = s.sub( previousS ).mul( depthSpan ).mul( 1.05 ).toConst();
					const historyDistance = s.sub( historyS ).toConst();
					const hitDepth = raw.toVar();

					If( gap.greaterThan( tolerance ), () => {

						// The visible surface is too far in front of the ray. Continue the last usable surface behind it.
						hitDepth.assign( depthHistory.add( depthSlope.mul( historyDistance ) ) );

					} ).ElseIf( raw.notEqual( depthHistory ), () => {

						depthSlope.assign( raw.sub( depthHistory ).div( historyDistance.max( 1e-6 ) ).clamp( negativeSlopeLimit, slopeLimit ) );
						depthHistory.assign( raw );
						historyS.assign( s );

					} );

					const hitGap = behind( position.z, hitDepth ).toConst();
					blocked.assign( hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) ) );
					previousS.assign( s );

				} );

				// A ray that reaches the receiver can only hit there if the receiver is behind the stored depth.
				If( blocked.not().and( receiverGap.greaterThan( 0 ) ), () => {

					const tolerance = previousS.oneMinus().mul( depthSpan ).mul( 1.05 ).toConst();
					const hitGap = receiverGap.toVar();

					If( receiverGap.greaterThan( tolerance ), () => {

						const extrapolatedDepth = depthHistory.add( depthSlope.mul( historyS.oneMinus() ) );
						hitGap.assign( behind( shadowCoord.z, extrapolatedDepth ) );

					} );

					blocked.assign( hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) ) );

				} );

				lit.addAssign( float( blocked.not() ) );

			} );

		} );

		return lit.div( float( rays ) );

	} );

}
