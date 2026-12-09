import { BackSide, NoBlending, NodeMaterial, PMREMGenerator } from 'three/webgpu';
import { Fn, If, Loop, cubeTexture, float, positionWorldDirection, select, uint, uniform, vec3, vec4 } from 'three/tsl';

const SAMPLE_COUNT = 256;

const radicalInverse = Fn( ( [ index ] ) => {

	const bits = index.toVar();
	bits.assign( bits.shiftLeft( 16 ).bitOr( bits.shiftRight( 16 ) ) );

	for ( const [ shift, mask ] of [[ 1, 0x55555555 ], [ 2, 0x33333333 ], [ 4, 0x0F0F0F0F ], [ 8, 0x00FF00FF ]] ) {

		bits.assign( bits.bitAnd( uint( mask ) ).shiftLeft( shift ).bitOr( bits.shiftRight( shift ).bitAnd( uint( mask ) ) ) );

	}

	return float( bits ).mul( 2 ** - 32 );

} );

// Reuses the captured cubemap and replaces only the non-mirror GGX passes.
class PMREMComparisonGenerator extends PMREMGenerator {

	constructor( renderer ) {

		super( renderer );

		this.comparison = new NodeMaterial();
		this.comparison.side = BackSide;
		this.comparison.blending = NoBlending;
		this.comparison.depthTest = false;
		this.comparison.depthWrite = false;
		this.source = cubeTexture();
		this.samples = uniform( SAMPLE_COUNT, 'uint' );
		this.rotation = uniform( 0 );
		this.roughness = uniform( 0 );
		this.lodBias = uniform( 0 );
		this.compare = false;

		this.comparison.fragmentNode = Fn( () => {

			const n = positionWorldDirection;
			// Duff et al. (2017), Listing 3. https://jcgt.org/published/0006/01/01/
			const sign = select( n.z.greaterThanEqual( 0 ), float( 1 ), float( - 1 ) );
			const a = float( - 1 ).div( sign.add( n.z ) );
			const b = n.x.mul( n.y ).mul( a );
			const tangent = vec3( n.x.mul( n.x ).mul( a ).mul( sign ).add( 1 ), b.mul( sign ), n.x.mul( sign ).negate() ).toVar();
			const bitangent = vec3( b, n.y.mul( n.y ).mul( a ).add( sign ), n.y.negate() ).toVar();
			const alpha = this.roughness.mul( this.roughness ).toConst();
			const alpha2 = alpha.mul( alpha ).toConst();
			const color = vec3( 0 ).toVar();
			const weight = float( 0 ).toVar();

			Loop( { start: uint( 0 ), end: this.samples, type: 'uint', condition: '<' }, ( { i } ) => {

				const u = float( i ).div( float( this.samples ) ).toConst();
				const invQ = float( 1 ).div( u.oneMinus().add( alpha2.mul( u ) ) ).toConst();
				const cosine = u.oneMinus().sub( alpha2.mul( u ) ).mul( invQ ).toConst();

				If( cosine.greaterThan( 0 ), () => {

					const phi = radicalInverse( i ).mul( 2 * Math.PI ).add( this.rotation ).toConst();
					const sine = alpha.mul( 2 ).mul( u.mul( u.oneMinus() ).sqrt() ).mul( invQ ).toConst();
					const direction = n.mul( cosine ).add( tangent.mul( phi.cos() ).add( bitangent.mul( phi.sin() ) ).mul( sine ) );
					const lod = alpha2.mul( invQ ).log2().add( this.lodBias ).max( 0 );
					color.addAssign( this.source.sample( direction ).level( lod ).rgb.mul( cosine ) );
					weight.addAssign( cosine );

				} );

			} );

			return vec4( color.div( weight ), 1 );

		} )();

	}

	generateComparison( samples, rotation, target = this._allocateTarget() ) {

		this.samples.value = samples;
		this.rotation.value = rotation;
		this.source.value = this._sourceTarget.texture;
		this.compare = true;
		this._applyPMREM( target );
		this.compare = false;

		return target;

	}

	_renderCube( target, lod, material ) {

		if ( this.compare && lod > 0 && material === this._ggxMaterial ) {

			const roughness = PMREMGenerator.lodToRoughness( lod, target.texture.mipmaps.length - 1 );
			this.roughness.value = roughness;
			// Keep the source footprint fixed so only the Hammersley pattern changes.
			this.lodBias.value = Math.log2( target.width ) + 0.5 * Math.log2( 6 / ( SAMPLE_COUNT * roughness ** 4 ) ) + 0.5;
			material = this.comparison;

		}

		super._renderCube( target, lod, material );

	}

	dispose() {

		this.comparison.dispose();
		super.dispose();

	}

}

export { PMREMComparisonGenerator };
