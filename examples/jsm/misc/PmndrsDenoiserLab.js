import { HalfFloatType, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils } from 'three/webgpu';
import { getViewPosition, ivec2, passTexture, screenCoordinate, texture, uniform, uv, vec3, vec4 } from 'three/tsl';
import { ffxReflections, realtimeSpecular } from 'denoiser/three';
import { ENV_RAY_LENGTH_THRESHOLD, getSpecularDominantFactor } from '../tsl/utils/SpecularHelpers.js';

const _quadMesh = /*@__PURE__*/ new QuadMesh();

let _rendererState;

// the filters of the package by the names of the lab, 'recurrent' is its ReBLUR-style filter and not a port of NRD
const _algorithms = {
	ffx: null,
	svgf: { filter: 'svgf', antiLag: 'off' },
	asvgf: { filter: 'svgf', antiLag: 'auto' },
	recurrent: { filter: 'recurrent' }
};

/**
 * Runs a denoiser of the pmndrs `denoiser` package on the inputs of the SSR denoiser lab and returns
 * radiance premultiplied by coverage, with the coverage in alpha, like the other candidates.
 *
 * Options: `algorithm` ('ffx', 'svgf', 'asvgf' or 'recurrent'), `coverage` ('channel' denoises the coverage
 * with a second instance, 'mode' uses the coverage input of the package, not available for 'ffx'),
 * `dominantFactor` ('divide' hands over the length of the ray, 'keep' the hit distance as three.js scales it).
 * Every other option goes to the denoiser of the package.
 *
 * @augments Node
 */
class PmndrsDenoiserLabNode extends Node {

	static get type() {

		return 'PmndrsDenoiserLabNode';

	}

	constructor( inputs, { algorithm = 'ffx', coverage = 'channel', dominantFactor = 'divide', ...denoiser } = {} ) {

		super( 'vec4' );

		if ( algorithm in _algorithms === false ) throw new Error( `PmndrsDenoiserLabNode: Unknown algorithm "${ algorithm }".` );
		if ( algorithm === 'ffx' && coverage === 'mode' ) throw new Error( 'PmndrsDenoiserLabNode: The FFX denoiser has no coverage input.' );

		this.inputs = inputs;
		this.updateBeforeType = NodeUpdateType.FRAME;

		const { color, camera } = inputs;
		const roughness = inputs.metalRough.g;

		// the package expects the length of the ray and 0 for a miss

		const viewPosition = getViewPosition( uv(), inputs.depth.r, uniform( camera.projectionMatrixInverse ) );
		const NoV = inputs.normalDecode( inputs.normal ).dot( viewPosition.normalize().negate() ).max( 0 );
		const factor = dominantFactor === 'divide' ? getSpecularDominantFactor( NoV, roughness ).max( 1e-3 ) : 1;
		const distance = inputs.hitDistance.r;
		const hitDistance = distance.lessThan( ENV_RAY_LENGTH_THRESHOLD ).select( distance.div( factor ), 0 );

		const guides = {
			depth: inputs.depth,
			normal: inputs.normalDecode( inputs.normal ),
			normalSpace: 'view',
			velocity: inputs.velocity,
			roughness,
			hitDistance,
			camera
		};

		const create = ( radiance, options = {}, settings = {} ) => {

			if ( algorithm === 'ffx' ) return ffxReflections( radiance, { ...guides, denoiser } );

			// the package wants the view Z of the previous frame minus that of this one
			return realtimeSpecular( radiance, { ...guides, motionZ: inputs.velocity.z.negate(), ...options, denoiser: { ..._algorithms[ algorithm ], ...denoiser, ...settings } } );

		};

		this._denoisers = [];
		this._target = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType } );
		this._target.texture.name = 'PmndrsDenoiserLabNode.output';
		this._textureNode = passTexture( this, this._target.texture );
		this._material = new NodeMaterial();
		this._material.name = 'PmndrsDenoiserLabNode';

		const texel = ivec2( screenCoordinate.xy );
		const load = ( map ) => texture( map ).load( texel );

		if ( coverage === 'mode' ) {

			// the radiance of the hits alone, the package denoises their share on its own

			const node = create( vec4( color.rgb.div( color.a.max( 1e-4 ) ), 1 ), { coverage: color.a }, { input: 'coverage' } );
			const share = load( node.getOutputTexture( 1 ) ).r;

			this._denoisers.push( node );
			this._material.fragmentNode = vec4( load( node.getOutputTexture( 0 ) ).rgb.mul( share ), share );

		} else {

			const radiance = create( color );
			const share = create( vec4( vec3( color.a ), 1 ) );

			this._denoisers.push( radiance, share );
			this._material.fragmentNode = vec4( load( radiance.outputTexture ).rgb, load( share.outputTexture ).r );

		}

	}

	getTextureNode() {

		return this._textureNode;

	}

	reset() {

		for ( const node of this._denoisers ) node.resetHistory();

	}

	setup( builder ) {

		// the denoisers have to run before this node

		for ( const node of this._denoisers ) node.build( builder );

		return this._textureNode;

	}

	updateBefore( frame ) {

		const { renderer } = frame;
		const { width, height } = this.inputs.depth.value.image;

		this._target.setSize( width, height );

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		_quadMesh.material = this._material;
		renderer.setRenderTarget( this._target );
		_quadMesh.render( renderer );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	dispose() {

		for ( const node of this._denoisers ) node.dispose();

		this._target.dispose();
		this._material.dispose();

	}

}

export default PmndrsDenoiserLabNode;

/**
 * TSL function for a denoiser of the pmndrs `denoiser` package in the lab.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The texture nodes of the frame.
 * @param {Object} [options] - The options, see {@link PmndrsDenoiserLabNode}.
 * @return {PmndrsDenoiserLabNode}
 */
export const pmndrsDenoiserLab = ( inputs, options ) => new PmndrsDenoiserLabNode( inputs, options );
