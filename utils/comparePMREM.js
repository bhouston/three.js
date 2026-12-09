// Usage: node utils/comparePMREM.js
// Compares CPU reproductions of the normal-incidence GGX sampler in PMREMUtils.js
// on continuous environments. Source mip filtering, cubemap discretization and
// the separate rough-mip integration are outside this comparison.

import { Vector3 } from '../src/math/Vector3.js';

const samples = 256;
const referenceSamples = 32768;
const directionCount = 512;
const roughnesses = [ 0, 0.05, 0.1, 0.2, 0.3, 0.5, 1 ];
const capAxis = new Vector3( 1, 0.2, 0 ).normalize();
const capRadius = 8 * Math.PI / 180;
const capThreshold = Math.cos( capRadius );

function crossProductBasis( normal ) {

	const tangent = new Vector3( 0, 0, 1 );
	if ( Math.abs( normal.z ) >= 0.999 ) tangent.set( 1, 0, 0 );
	tangent.cross( normal ).normalize();
	return [ tangent, new Vector3().crossVectors( normal, tangent ) ];

}

function duffBasis( { x, y, z } ) {

	// Duff et al. (2017), Building an Orthonormal Basis, Revisited, Listing 3.
	// https://jcgt.org/published/0006/01/01/
	const sign = z >= 0 ? 1 : - 1;
	const a = - 1 / ( sign + z );
	const b = x * y * a;
	return [ new Vector3( 1 + x * x * a * sign, b * sign, - x * sign ), new Vector3( b, y * y * a + sign, - y ) ];

}

function makeHammersleySamples( roughness ) {

	const alpha = roughness * roughness;
	const alpha2 = alpha * alpha;
	const result = [];

	for ( let i = 0; i < samples; i ++ ) {

		const u = i / samples;
		const inverseQ = 1 / ( 1 - u + alpha2 * u );
		const mu = ( 1 - u - alpha2 * u ) * inverseQ;
		if ( mu <= 0 ) break;

		let v = 0;
		for ( let bits = i, place = 0.5; bits > 0; bits >>>= 1, place *= 0.5 ) v += ( bits & 1 ) * place;
		const phi = 2 * Math.PI * v;
		const radius = 2 * alpha * Math.sqrt( u * ( 1 - u ) ) * inverseQ;
		result.push( [ mu, radius * Math.cos( phi ), radius * Math.sin( phi ) ] );

	}

	return result;

}

function estimate( normal, basis, directions ) {

	const [ tangent, bitangent ] = basis( normal );
	const sample = new Vector3();
	let weight = 0, ramp = 0, cap = 0;

	for ( const [ mu, x, y ] of directions ) {

		sample.copy( normal ).multiplyScalar( mu ).addScaledVector( tangent, x ).addScaledVector( bitangent, y );
		const axisDot = sample.dot( capAxis );
		weight += mu;
		ramp += mu * ( 0.5 + 0.5 * axisDot );
		cap += mu * Number( axisDot >= capThreshold );

	}

	return [ ramp / weight, cap / weight ];

}

function makeReference( roughness, count ) {

	const alpha2 = roughness ** 4;
	const radial = new Float64Array( count );
	const transverse = new Float64Array( count );
	let weight = 0, moment = 0;

	for ( let i = 0; i < count; i ++ ) {

		// Change variables using the GGX radial CDF and use midpoint quadrature
		// over the portion where the reflected ray is above the horizon.
		const u = ( i + 0.5 ) / count / ( 1 + alpha2 );
		const mu = 1 - 2 * alpha2 * u / ( 1 - ( 1 - alpha2 ) * u );
		radial[ i ] = mu;
		transverse[ i ] = Math.sqrt( 1 - mu * mu );
		weight += mu;
		moment += mu * mu;

	}

	return ( axisDot ) => {

		// The azimuthal mean of the ramp is (1 + axisDot * mu) / 2.
		const ramp = 0.5 + 0.5 * axisDot * moment / weight;
		const sinAngle = Math.sqrt( Math.max( 0, 1 - axisDot * axisDot ) );
		let cap = 0;

		for ( let i = 0; i < count; i ++ ) {

			// L·capAxis = axisDot * mu + sinAngle * sqrt(1 - mu²) * cos(phi).
			// Integrate the azimuths that land inside the cap exactly.
			const offset = capThreshold - axisDot * radial[ i ];
			const radius = sinAngle * transverse[ i ];

			if ( offset <= - radius ) {

				cap += radial[ i ];

			} else if ( offset < radius ) {

				cap += radial[ i ] * Math.acos( offset / radius ) / Math.PI;

			}

		}

		return [ ramp, cap / weight ];

	};

}

const normals = [];
const goldenAngle = Math.PI * ( 3 - Math.sqrt( 5 ) );

for ( let i = 0; i < directionCount; i ++ ) {

	const z = 1 - 2 * ( i + 0.5 ) / directionCount;
	const radius = Math.sqrt( 1 - z * z );
	const phi = i * goldenAngle;
	normals.push( new Vector3( radius * Math.cos( phi ), radius * Math.sin( phi ), z ) );

}

// Keep probes at the basis switches separate from the approximately equal-area grid.
const capEdge = capAxis.clone().applyAxisAngle( new Vector3( 0, 0, 1 ), capRadius );
const edgeNormals = [
	new Vector3( 0, 0, 1 ), new Vector3( 0, 0, - 1 ),
	new Vector3( 0.03, 0.01, 1 ).normalize(), new Vector3( 0.03, 0.01, - 1 ).normalize(),
	new Vector3( 0.05, 0.01, 1 ).normalize(), new Vector3( 0.05, 0.01, - 1 ).normalize(),
	capAxis, capEdge,
	capEdge.clone().setZ( - 1e-6 ).normalize(), capEdge.clone().setZ( 1e-6 ).normalize()
];

export function comparePMREM( roughness ) {

	const rows = [];

	const directions = makeHammersleySamples( roughness );
	const reference = makeReference( roughness, referenceSamples );
	const coarseReference = makeReference( roughness, referenceSamples / 4 );
	const estimates = [[], []];

	for ( const normal of [ ...normals, ...edgeNormals ] ) {

		const axisDot = normal.dot( capAxis );
		const expected = reference( axisDot );
		const coarse = coarseReference( axisDot );
		const cross = estimate( normal, crossProductBasis, directions );
		const duff = estimate( normal, duffBasis, directions );

		for ( let i = 0; i < estimates.length; i ++ ) estimates[ i ].push( [ cross[ i ] - expected[ i ], duff[ i ] - expected[ i ], coarse[ i ] - expected[ i ] ] );

	}

	for ( const [ index, environment ] of [ 'Ramp', 'Bright cap' ].entries() ) {

		const errors = estimates[ index ].slice( 0, directionCount );
		const edgeErrors = estimates[ index ].slice( directionCount );
		const rms = column => Math.sqrt( errors.reduce( ( sum, row ) => sum + row[ column ] ** 2, 0 ) / errors.length ).toExponential( 2 );
		const peak = ( values, column ) => Math.max( ...values.map( row => Math.abs( row[ column ] ) ) ).toExponential( 2 );
		rows.push( {
			roughness,
			environment,
			'Cross RMS / peak': `${ rms( 0 ) } / ${ peak( errors, 0 ) }`,
			'Duff RMS / peak': `${ rms( 1 ) } / ${ peak( errors, 1 ) }`,
			'Reference RMS / peak change': `${ rms( 2 ) } / ${ peak( errors, 2 ) }`,
			'Edge peak cross / Duff / reference': `${ peak( edgeErrors, 0 ) } / ${ peak( edgeErrors, 1 ) } / ${ peak( edgeErrors, 2 ) }`
		} );

	}

	return rows;

}

if ( typeof window === 'undefined' ) {

	// At roughness 1, the distribution before N·L weighting is uniform on the
	// hemisphere. The cosine-weighted ramp and centered cap have closed forms.
	const [ centeredRamp, centeredCap ] = makeReference( 1, referenceSamples )( 1 );
	if ( Math.abs( centeredRamp - 5 / 6 ) >= 1e-8 || Math.abs( centeredCap - ( 1 - capThreshold ** 2 ) ) >= 2 / referenceSamples ) {

		throw new Error( 'GGX reference does not match the closed-form checks.' );

	}

	console.log( `GGX comparison with ${ samples } Hammersley samples per estimate and ${ directionCount } output directions.` );
	console.log( `Reference uses exact azimuth averages and ${ referenceSamples } radial samples. Its change is measured against ${ referenceSamples / 4 } radial samples.` );
	console.log( 'Errors are in linear radiance on [0, 1]. The environments are a directional ramp and an eight-degree bright cap.' );
	console.log( 'Edge peaks are measured separately near the poles and equator, where the basis choices switch.' );
	console.table( roughnesses.flatMap( comparePMREM ) );

}
