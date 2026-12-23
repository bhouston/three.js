import { array, vec3 } from '../tsl/TSLBase.js';
import LightingNode from './LightingNode.js';
import { directPointLight } from './PointLightNode.js';
import { normalView } from '../accessors/Normal.js';
import { positionView } from '../accessors/Position.js';
import { uniformArray } from '../accessors/UniformArrayNode.js';
import { renderGroup } from '../core/UniformGroupNode.js';
import { smoothstep } from '../math/MathNode.js';
import { Loop } from '../utils/LoopNode.js';
import { Color } from '../../math/Color.js';
import { Vector3 } from '../../math/Vector3.js';
import { Vector4 } from '../../math/Vector4.js';

const _color = /*@__PURE__*/ new Color();
const _position = /*@__PURE__*/ new Vector3();
const _direction = /*@__PURE__*/ new Vector3();

/**
 * Evaluates directional, point and spot lights in loops, one per light type,
 * so the code of the lighting model is not repeated for each light.
 *
 * @augments LightingNode
 */
class LightArrayNode extends LightingNode {

	static get type() {

		return 'LightArrayNode';

	}

	/**
	 * Constructs a new light array node.
	 *
	 * @param {Array<AnalyticLightNode>} lightNodes - The light nodes, grouped by type.
	 */
	constructor( lightNodes ) {

		super();

		/**
		 * The light nodes, grouped by type.
		 *
		 * @type {Array<AnalyticLightNode>}
		 */
		this.lightNodes = lightNodes;

		/**
		 * The data of the lights, three elements per light: color and decay,
		 * view position and cutoff distance, view direction and cone offset.
		 *
		 * @type {UniformArrayNode<vec4>}
		 */
		this.dataNode = uniformArray( Array.from( { length: lightNodes.length * 3 }, () => new Vector4() ), 'vec4' ).setGroup( renderGroup ).onRenderUpdate( ( { camera } ) => this.updateData( camera ) );

	}

	/**
	 * Updates the light data for the given camera.
	 *
	 * @param {Camera} camera - The camera.
	 */
	updateData( camera ) {

		const { lightNodes } = this;
		const data = this.dataNode.array;

		for ( let i = 0; i < lightNodes.length; i ++ ) {

			const light = lightNodes[ i ].light;

			_color.copy( light.color ).multiplyScalar( light.intensity );
			_position.setFromMatrixPosition( light.matrixWorld );

			if ( light.isPointLight !== true ) {

				_direction.setFromMatrixPosition( light.target.matrixWorld ).subVectors( _position, _direction ).transformDirection( camera.matrixWorldInverse );

				let coneOffset = 0;

				if ( light.isSpotLight === true ) {

					// smoothstep( coneCos, penumbraCos, x ) is smoothstep( 0, 1, x * scale - coneCos * scale )

					const coneCos = Math.cos( light.angle );
					const scale = 1 / Math.max( Math.cos( light.angle * ( 1 - light.penumbra ) ) - coneCos, 1e-6 );

					_direction.multiplyScalar( scale );
					coneOffset = coneCos * scale;

				}

				data[ i * 3 + 2 ].set( _direction.x, _direction.y, _direction.z, coneOffset );

			}

			_position.applyMatrix4( camera.matrixWorldInverse );

			data[ i * 3 ].set( _color.r, _color.g, _color.b, light.decay || 0 );
			data[ i * 3 + 1 ].set( _position.x, _position.y, _position.z, light.distance || 0 );

		}

	}

	setup( builder ) {

		const { lightNodes, dataNode } = this;
		const { directDiffuse, directSpecular } = builder.context.reflectedLight;

		// declare the values shared by all iterations outside of the loops

		directDiffuse.toStack();
		directSpecular.toStack();
		normalView.toStack();

		for ( let start = 0, end = 0; start < lightNodes.length; start = end ) {

			const light = lightNodes[ start ].light;

			while ( end < lightNodes.length && lightNodes[ end ].light.type === light.type ) end ++;

			// Sample each shadow map before the loop. Unshadowed lights keep full visibility.

			let shadows = null;

			for ( let j = start; j < end; j ++ ) {

				const shadow = lightNodes[ j ].getShadowFactor( builder );

				if ( shadow === null ) continue;

				if ( shadows === null ) shadows = new Array( end - start ).fill( vec3( 1 ) );

				shadows[ j - start ] = vec3( shadow );

			}

			const shadowFactors = shadows !== null ? array( shadows ).toVar() : null;

			Loop( { start, end }, ( { i } ) => {

				const colorDecay = dataNode.element( i.mul( 3 ) );
				const positionDistance = dataNode.element( i.mul( 3 ).add( 1 ) );
				const directionOffset = dataNode.element( i.mul( 3 ).add( 2 ) );

				let lightColor = colorDecay.xyz;
				let lightDirection = directionOffset.xyz;

				if ( shadowFactors !== null ) lightColor = lightColor.mul( shadowFactors.element( i.sub( start ) ) );

				if ( light.isDirectionalLight !== true ) {

					const lightVector = positionDistance.xyz.sub( builder.context.positionView || positionView ).toVar();

					if ( light.isSpotLight === true ) {

						lightColor = lightColor.mul( smoothstep( 0, 1, lightVector.normalize().dot( directionOffset.xyz ).sub( directionOffset.w ) ) );

					}

					( { lightDirection, lightColor } = directPointLight( {
						color: lightColor,
						lightVector,
						cutoffDistance: positionDistance.w,
						decayExponent: colorDecay.w
					} ) );

				}

				builder.lightsNode.setupDirectLight( builder, this, { lightDirection, lightColor } );

			} );

		}

	}

}

export default LightArrayNode;
