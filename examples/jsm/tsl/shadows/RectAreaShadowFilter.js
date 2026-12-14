import { Vector2 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, float, hash, int, ivec2, min, reference, renderGroup, screenCoordinate, textureLoad, uniform, vec2 } from 'three/tsl';

function pixelSeed() {

	return screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) );

}

/**
 * Samples the rectangle in [-1, 1]², with +Y down like shadow UVs.
 * A fixed per-pixel shift keeps the sequence stable without temporal filtering.
 *
 * @param {Node<int>} index - Sample index.
 * @param {number|Node<int>} samples - Number of samples.
 * @return {Node<vec2>} A point on the rectangle.
 */
export function rectAreaShadowSample( index, samples ) {

	const seed = pixelSeed();
	const shift = vec2( hash( seed ), hash( seed.add( 1 ) ) );
	return vec2( float( index ).div( float( samples ) ), float( index ).mul( 0.618033989 ) ).add( shift ).fract().mul( 2 ).sub( 1 );

}

/**
 * Filters a rectangular emitter's center shadow map. PCSS estimates a common
 * blocker distance. RTSS traces each sample separately, optionally checking
 * the intersection again at the blocker depth. Only the first layer is known.
 *
 * Requires a perspective depth map with standard or reversed depth.
 *
 * @param {RectAreaLight} light - The light that owns the shadow map.
 * @param {Object} [options] - Sampling options.
 * @param {string} [options.method='refined'] - 'pcss', 'rtss' or 'refined'.
 * @param {number|Node<int>} [options.samples=16] - Samples across the emitter.
 * @param {number|Node<int>} [options.steps=8] - March intervals per ray for RTSS.
 * @return {Function} A filter for light.shadow.filterNode.
 */
export function rectAreaShadowFilter( light, { method = 'refined', samples = 16, steps = 8 } = {} ) {

	return Fn( ( { depthTexture, shadowCoord, shadow }, builder ) => {

		if ( builder.renderer.backend.isWebGLBackend ) depthTexture.compareFunction = null;

		const camera = shadow.camera;
		const size = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );
		const near = reference( 'near', 'float', camera ).setGroup( renderGroup );
		const far = reference( 'far', 'float', camera ).setGroup( renderGroup );
		const reversed = builder.renderer.reversedDepthBuffer;
		const depth = value => reversed ? value.oneMinus() : value;
		const uv = shadowCoord.xy;
		const receiver = depth( shadowCoord.z ).saturate().toConst();

		// Perspective depth is affine in 1/z. A ray to a point on the emitter
		// therefore moves linearly in UV per unit of shadow depth.
		const scale = uniform( new Vector2() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

			const p = camera.projectionMatrix.elements;
			self.value.set( light.width * p[ 0 ], light.height * p[ 5 ] ).multiplyScalar( 0.25 * ( 1 / camera.near - 1 / camera.far ) );

		} );

		const load = point => depth( textureLoad( depthTexture, ivec2( point.mul( size ).clamp( vec2( 0 ), size.sub( 1 ) ) ) ).r );
		const inverse = far.div( far.sub( near ) ).sub( receiver ).toConst();

		const seed = pixelSeed();
		const sample = i => rectAreaShadowSample( i, samples );
		const lit = float( 0 ).toVar();

		if ( method === 'pcss' ) {

			// Limit the search footprint to keep nearby blockers represented for large lights.
			const search = scale.mul( min( receiver, inverse ) ).toConst();
			const count = float( 0 ).toVar();
			const sum = float( 0 ).toVar();

			Loop( int( samples ), ( { i } ) => {

				const blocker = load( uv.add( sample( i ).mul( search ) ) ).toConst();

				If( blocker.lessThan( receiver ), () => {

					sum.addAssign( inverse.add( receiver.sub( blocker ) ).reciprocal() );
					count.addAssign( 1 );

				} );

			} );

			If( count.greaterThan( 0 ), () => {

				// Convert the arithmetic mean of the axial distances back to depth.
				const extent = scale.mul( count.div( sum ).sub( inverse ) ).toConst();

				Loop( int( samples ), ( { i } ) => {

					const point = uv.add( sample( i ).mul( extent ) );
					lit.addAssign( float( load( point ).greaterThanEqual( receiver ) ) );

				} );

			} ).Else( () => {

				lit.assign( float( samples ) );

			} );

		} else {

			const center = load( uv ).toConst();

			Loop( { start: int( 0 ), end: int( samples ), name: 'ray' }, ( { ray } ) => {

				const direction = sample( ray ).mul( scale ).toConst();
				const border = direction.greaterThan( 0 ).select( uv.oneMinus(), uv );
				const exit = border.div( abs( direction ).max( 1e-8 ) );
				const span = min( receiver, min( exit.x, exit.y ) ).toConst();
				const start = float( 0 ).toVar();
				const surface = center.toVar();
				const jitter = hash( seed.add( ray.toUint() ).add( 2 ) ).toConst();
				const blocked = float( 0 ).toVar();

				Loop( int( steps ), ( { i } ) => {

					// Partition the clipped ray in world space, then project each interval.
					const t = float( i ).add( jitter ).add( 0.5 ).div( float( steps ) ).min( 1 );
					const fraction = i.equal( int( steps ).sub( 1 ) ).select( float( 1 ), t.mul( t ) );
					const end = span.mul( inverse ).mul( fraction ).div( inverse.add( span.mul( fraction.oneMinus() ) ) ).toConst();
					const next = load( uv.add( direction.mul( end ) ) ).toConst();
					const first = receiver.sub( surface ).toConst();
					const inStep = offset => offset.greaterThan( start ).and( offset.lessThanEqual( end ) );
					const hit = inStep( first ).select( first, receiver.sub( next ) ).toConst();

					If( inStep( hit ), () => {

						if ( method === 'refined' ) {

							// Reproject the candidate instead of extending the blocker across the whole step.
							const check = receiver.sub( load( uv.add( direction.mul( hit ) ) ) );

							If( inStep( check ), () => {

								blocked.assign( 1 );
								Break();

							} );

						} else {

							blocked.assign( 1 );
							Break();

						}

					} );

					start.assign( end );
					surface.assign( next );

				} );

				lit.addAssign( blocked.oneMinus() );

			} );

		}

		return lit.div( float( samples ) );

	} );

}
