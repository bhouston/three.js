import { Matrix4, Vector3, Vector4 } from 'three/webgpu';
import { abs, cubeTexture, dot, float, getDistanceAttenuation, length, max, normalize, select, smoothstep, texture, uniform, vec2, vec3, vec4, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from 'three/tsl';

export const DIRECTIONAL = 0, POINT = 1, SPOT = 2;

const _vector3 = /*@__PURE__*/ new Vector3();
const _vector4 = /*@__PURE__*/ new Vector4();

let _hasChanged = false;

function assign( target, value ) {

	if ( target.equals( value ) === false ) {

		target.copy( value );
		_hasChanged = true;

	}

}

/**
 * Stores the directional, point and spot lights of a scene in uniforms.
 *
 * @param {Renderer} renderer - The renderer.
 * @param {Scene} scene - The scene.
 * @param {Array<Object>} lights - The lights, which are reused between calls.
 * @param {number} [maxCount=Infinity] - The maximum number of lights.
 * @return {boolean} Whether a light or its shadow map has changed.
 */
export function collectLights( renderer, scene, lights, maxCount = Infinity ) {

	let count = 0;

	_hasChanged = false;

	scene.traverseVisible( ( object ) => {

		let type;

		if ( count >= maxCount ) return;
		else if ( object.isDirectionalLight === true ) type = DIRECTIONAL;
		else if ( object.isPointLight === true ) type = POINT;
		else if ( object.isSpotLight === true ) type = SPOT;
		else return;

		if ( count === lights.length ) {

			lights.push( {
				type: - 1, shadowMap: null,
				position: uniform( new Vector3() ), direction: uniform( new Vector3() ), color: uniform( new Vector3() ),
				falloff: uniform( new Vector4() ), // distance, decay and the cosines of the cone
				shadowMatrix: uniform( new Matrix4() ), shadowParams: uniform( new Vector3() ) // bias, near and far
			} );

		}

		const light = lights[ count ++ ];
		const { distance = 0, decay = 2, angle = 0, penumbra = 0, color, intensity, shadow } = object;
		const shadowMap = object.castShadow === true && renderer.shadowMap.enabled === true && shadow.map !== null ? shadow.map.depthTexture : null;

		if ( light.type !== type || light.shadowMap !== shadowMap ) _hasChanged = true;

		light.type = type;
		light.shadowMap = shadowMap;

		assign( light.position.value, _vector3.setFromMatrixPosition( object.matrixWorld ) );
		assign( light.color.value, _vector3.setFromColor( color ).multiplyScalar( intensity ) );
		assign( light.falloff.value, _vector4.set( distance, decay, Math.cos( angle ), Math.cos( angle * ( 1 - penumbra ) ) ) );

		// towards the light

		if ( type !== POINT ) assign( light.direction.value, _vector3.setFromMatrixPosition( object.target.matrixWorld ).sub( light.position.value ).normalize().negate() );

		if ( shadowMap !== null ) {

			assign( light.shadowMatrix.value, shadow.matrix );
			assign( light.shadowParams.value, _vector3.set( shadow.bias, shadow.camera.near, shadow.camera.far ) );

		}

	} );

	if ( lights.length !== count ) {

		lights.length = count;
		_hasChanged = true;

	}

	return _hasChanged;

}

/**
 * Returns the light a surface receives from a light without its color and shadow.
 *
 * @param {Object} light - A light of {@link collectLights}.
 * @param {Node<vec3>} position - The position of the surface in world space.
 * @param {Node<vec3>} normal - The normal of the surface in world space.
 * @param {Node<float>} side - The side of the surface, 2 if it is double sided.
 * @return {{direction: Node<vec3>, distance: Node<float>, strength: Node<float>}} The direction and distance to the light, and its strength.
 */
export function getLightStrength( light, position, normal, side ) {

	const { type, falloff } = light;

	const lightVector = ( type === DIRECTIONAL ? light.direction : light.position.sub( position ) ).toConst();
	const direction = normalize( lightVector ).toConst();
	const distance = type === DIRECTIONAL ? float( 1e10 ) : length( lightVector ).toConst();
	const cosine = dot( normal, direction ).toConst();
	const strength = select( side.equal( 2 ), abs( cosine ), max( cosine, 0 ) ).toVar();

	if ( type !== DIRECTIONAL ) strength.mulAssign( getDistanceAttenuation( { lightDistance: distance, cutoffDistance: falloff.x, decayExponent: falloff.y } ) );
	if ( type === SPOT ) strength.mulAssign( smoothstep( falloff.z, falloff.w, dot( light.direction, direction ) ) );

	return { direction, distance, strength };

}

/**
 * Compares a position with the shadow map of a light. Positions outside of it are lit.
 *
 * @param {Renderer} renderer - The renderer.
 * @param {Object} light - A light of {@link collectLights} that has a shadow map.
 * @param {Node<vec3>} position - The position in world space.
 * @return {Node<float>} Zero in the shadow, one otherwise.
 */
export function getShadowVisibility( renderer, { type, position: lightPosition, shadowMap, shadowMatrix, shadowParams }, position ) {

	const { x: bias, y: near, z: far } = shadowParams;
	const isReversed = renderer.reversedDepthBuffer === true;
	const compare = ( depth, stored ) => isReversed ? depth.sub( bias ).greaterThanEqual( stored ) : depth.add( bias ).lessThanEqual( stored );

	let isInside, isLit;

	if ( type === POINT ) {

		const vector = position.sub( lightPosition ).toConst();
		const extent = abs( vector ).toConst();
		const distance = max( extent.x, extent.y, extent.z ).toConst();
		const depth = ( isReversed ? viewZToReversedPerspectiveDepth : viewZToPerspectiveDepth )( distance.negate(), near, far );

		isInside = distance.greaterThanEqual( near ).and( distance.lessThanEqual( far ) );
		isLit = compare( depth, cubeTexture( shadowMap, normalize( vector ) ).r );

	} else {

		const clip = shadowMatrix.mul( vec4( position, 1 ) ).toConst();
		const coord = clip.xyz.div( clip.w ).toConst();

		isInside = coord.greaterThanEqual( vec3( 0 ) ).all().and( coord.lessThanEqual( vec3( 1 ) ).all() );
		isLit = compare( coord.z, texture( shadowMap, vec2( coord.x, coord.y.oneMinus() ) ).r );

	}

	return select( isInside.and( isLit.not() ), 0, 1 );

}
