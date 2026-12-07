import { cos, float, int, select, sin, vec4 } from 'three/tsl';

const SH_CONSTANT = 1 / Math.sqrt( 4 * Math.PI );
const SH_LINEAR = Math.sqrt( 3 / ( 4 * Math.PI ) );

// A uniform hemisphere uses z = cos(theta) as its polar coordinate.
export function getPanelProbeDirection( normal, tangent, bitangent, index, polarJitter, azimuthJitter, strata ) {

	const z = polarJitter.add( index.mod( strata ) ).div( strata );
	const angle = azimuthJitter.add( index.div( strata ) ).mul( Math.PI * 2 / strata );
	const radius = z.mul( z ).oneMinus().sqrt();
	return tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( radius ).add( normal.mul( z ) ).normalize();

}

export function getPanelCosineDirection( normal, tangent, bitangent, u, angle ) {

	return tangent.mul( cos( angle ) ).add( bitangent.mul( sin( angle ) ) ).mul( u.sqrt() ).add( normal.mul( u.oneMinus().sqrt() ) ).normalize();

}

export function getPanelOutgoingRadiance( albedo, irradiance, emission ) {

	return albedo.mul( irradiance ).div( Math.PI ).add( emission );

}

export function getPanelProbeBasis( direction ) {

	return vec4( SH_CONSTANT, direction.mul( SH_LINEAR ) );

}

export function getPanelIrradianceBasis( normal ) {

	// The zeroth and first cosine-kernel eigenvalues are pi and 2 pi / 3.
	return vec4( Math.PI * SH_CONSTANT, normal.mul( Math.PI * 2 / 3 * SH_LINEAR ) );

}

export function getPanelAtlasNeighbor( texel, x, y, width, height ) {

	const index = int( texel );
	const coordinate = x !== 0 ? index.mod( width ).add( x ) : index.div( width ).add( y );
	const limit = x !== 0 ? width : height;
	const inBounds = coordinate.greaterThanEqual( 0 ).and( coordinate.lessThan( limit ) );
	return select( inBounds, index.add( x + y * width ), int( - 1 ) );

}

export function getPanelSpotAttenuation( cosine, outer, inner ) {

	// A hard cone has no transition band. Equal f32 edges are invalid for smoothstep.
	return Math.fround( outer ) === Math.fround( inner )
		? float( cosine.greaterThanEqual( outer ) )
		: cosine.smoothstep( outer, inner );

}
