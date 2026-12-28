import { float, Fn, If, Loop, reference, screenCoordinate, vec2 } from 'three/tsl';

/**
 * Percentage-closer soft shadows for a directional VirtualShadowNode.
 * Set the returned function on the light's shadow.filterNode before rendering.
 * The search and filter radii are capped at 16 resident texels to limit
 * page crossings. Very distant blockers can therefore give narrower shadows.
 *
 * @param {VirtualShadowNode} node - The sun's virtual shadow map.
 * @param {Node<float>} radius - Angular radius in radians.
 * @return {Function} The shadow filter.
 */
export function virtualSunShadowFilter( node, radius ) {

	const camera = node.light.shadow.camera;
	const depthRange = reference( 'far', 'float', camera ).sub( reference( 'near', 'float', camera ) );

	return ( { shadowCoord, mapSize } ) => Fn( ( { renderer } ) => {

		const extent = reference( 'right', 'float', camera ).sub( reference( 'left', 'float', camera ) );
		const texel = extent.div( mapSize.x ).toConst();
		const scale = depthRange.mul( renderer.reversedDepthBuffer ? - 1 : 1 ).toConst();
		const spread = radius.tan().div( texel ).toConst();
		const phase = screenCoordinate.xy.dot( vec2( 0.06711056, 0.00583715 ) ).fract().mul( 52.982 ).fract().mul( Math.PI * 2 ).toConst();

		// Rotate a Vogel disk per pixel. Include the centre in the blocker search.

		const sample = ( i, r ) => {

			const angle = float( i ).mul( 2.39996323 ).add( phase );
			const offset = vec2( angle.cos(), angle.sin() ).mul( r ).div( mapSize );
			const depth = node.loadDepth( shadowCoord.xy.add( offset ) );

			return shadowCoord.z.sub( depth ).mul( scale ).toConst();

		};

		const sum = float( 0 ).toVar();
		const count = float( 0 ).toVar();

		Loop( 12, ( { i } ) => {

			const gap = sample( i, float( i ).div( 11 ).mul( 16 ) );

			If( gap.greaterThan( 0 ), () => {

				sum.addAssign( gap );
				count.addAssign( 1 );

			} );

		} );

		const visibility = float( 1 ).toVar();

		If( count.greaterThan( 0 ), () => {

			const width = sum.div( count ).mul( spread ).min( 16 ).toConst();
			const lit = float( 0 ).toVar();

			Loop( 16, ( { i } ) => {

				const gap = sample( i, float( i ).add( 0.5 ).div( 16 ).sqrt().mul( width ) );
				lit.addAssign( gap.lessThanEqual( 0 ).select( 1, 0 ) );

			} );

			visibility.assign( lit.div( 16 ) );

		} );

		return visibility;

	} )();

}
