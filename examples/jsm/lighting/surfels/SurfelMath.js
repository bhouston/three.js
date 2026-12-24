import { cross, dot, float, int, ivec3, max, min, select, uint, vec3, wgslFn } from 'three/tsl';

export function createSurfelGrid( size, cellSize, center, cascades, snapLevels = false ) {

	const maxAxis = ( value ) => max( value.x, max( value.y, value.z ) );
	const widthAt = ( level ) => cellSize.mul( float( level ).exp2() );
	const levelOf = ( position ) => {

		const distance = maxAxis( position.sub( center ).abs() );
		return select( cascades, uint( distance.greaterThanEqual( 8 ) ).add( uint( distance.greaterThanEqual( 16 ) ), uint( distance.greaterThanEqual( 32 ) ) ), uint( 2 ) );

	};

	// Independently snapped cascade origins keep coarse cell boundaries fixed as
	// the camera moves within a coarse cell. Existing surfel grids retain their origin.
	const cellOf = ( position, level ) => {

		const width = widthAt( level );
		const origin = snapLevels ? center.div( width ).floor().mul( width ) : center;
		return ivec3( position.sub( origin ).div( width ).floor() ).add( size / 2 );

	};

	const inGrid = ( cell ) => min( cell.x, min( cell.y, cell.z ) ).greaterThanEqual( 0 ).and( maxAxis( cell ).lessThan( size ) );

	const cellIndex = ( cell, level ) => uint( cell.x.add( cell.y.mul( size ), cell.z.mul( size * size ), int( level ).mul( size ** 3 ) ) ).mul( 2 );

	return { maxAxis, widthAt, levelOf, cellOf, inGrid, cellIndex };

}

export function overlapsSurfelCell( position, normal, radius, center, width ) {

	const fromCenter = position.sub( center );
	const halfWidth = width.mul( 0.5 );
	const outside = fromCenter.sub( fromCenter.clamp( halfWidth.negate(), halfWidth ) ).toVar();
	const halfSpan = dot( normal.abs(), vec3( halfWidth ) );

	return dot( outside, outside ).lessThanEqual( radius.mul( radius ) )
		.and( dot( fromCenter, normal ).abs().lessThanEqual( halfSpan.add( radius.mul( 0.5 ) ) ) );

}

export function getSurfelSpawnCount( width, height, tileSize ) {

	return Math.ceil( width / tileSize ) * Math.ceil( height / tileSize );

}

// Both spawning and recycling use the world-space distance to the camera.
const MIN_DISTANCE = 5;

export const surfelRadius = ( position, cameraPosition, size, cellWidth ) => position.distance( cameraPosition ).max( MIN_DISTANCE ).mul( size ).min( cellWidth );

export const spotAttenuation = wgslFn( /* wgsl */ `
	fn surfelSpotAttenuation( outer: f32, inner: f32, cosine: f32 ) -> f32 {

		if ( inner <= outer ) { return step( outer, cosine ); }
		return smoothstep( outer, inner, cosine );

	}
` );

export const luminance = ( color ) => dot( color, vec3( 0.299, 0.587, 0.114 ) );

export const weightOf = ( offset, distance, normal, surfelNormal, radius ) => {

	const falloff = distance.mul( distance ).oneMinus().pow2();
	const facing = dot( normal, surfelNormal ).max( 0 ).pow2().pow2();
	const plane = dot( offset, surfelNormal ).abs().div( radius ).mul( 2 ).oneMinus().max( 0 );

	return falloff.mul( facing ).mul( plane );

};

export const tangentOf = ( normal ) => cross( normal, select( normal.y.abs().lessThan( 0.9 ), vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) ) ).normalize();

// Depth stores a 4×4 hemisphere map in world units. A zero first moment marks an unobserved direction.
export const depthCoordinates = wgslFn( /* wgsl */ `
	fn surfelDepthCoordinates( direction: vec3f, normal: vec3f, tangent: vec3f ) -> vec2f {

		let height = clamp( dot( direction, normal ), 0.0, 1.0 );
		let x = dot( direction, tangent );
		let y = dot( direction, cross( normal, tangent ) );
		let angle = fract( atan2( y, x ) / 6.283185307179586 + 1.0 );
		return vec2f( min( 4.0 * ( 1.0 - height * height ), 3.99999 ), angle * 4.0 );

	}
` );

export const momentVisibility = wgslFn( /* wgsl */ `
	fn surfelMomentVisibility( moments: vec4f, distance: f32, fallback: f32 ) -> f32 {

		// Hamburger moment shadow mapping (Peters and Klein, 2015).
		// Normalize by RMS depth before factoring the moment matrix.
		let scale = max( sqrt( moments.y ), 0.001 );
		let powers = vec4f( scale, scale * scale, pow( scale, 3.0 ), pow( scale, 4.0 ) );
		let m = moments / powers;
		let z = distance / scale;
		let variance = m.y - m.x * m.x;
		if ( variance < 0.001 || m.w <= 0.0 ) { return fallback; }

		let crossTerm = m.z - m.x * m.y;
		let residual = m.w - m.y * m.y - crossTerm * crossTerm / variance;
		if ( residual < 0.001 ) { return fallback; }

		// LDLᵀ solve for the quadratic with the two remaining support points.
		let l = crossTerm / variance;
		let c2 = ( z * z - m.y - l * ( z - m.x ) ) / residual;
		let c1 = ( z - m.x ) / variance - l * c2;
		let c0 = 1.0 - m.x * c1 - m.y * c2;
		let discriminant = c1 * c1 - 4.0 * c2 * c0;
		if ( abs( c2 ) < 1e-5 || discriminant <= 0.0 ) { return fallback; }

		let center = -c1 / ( 2.0 * c2 );
		let radius = sqrt( discriminant ) / abs( 2.0 * c2 );
		let a = center - radius;
		let b = center + radius;
		if ( z <= a ) { return 1.0; }
		if ( z <= b ) {

			let bound = ( z * b - m.x * ( z + b ) + m.y ) / max( 1e-5, ( b - a ) * ( z - a ) );
			return 1.0 - clamp( bound, 0.0, 1.0 );

		}

		let bound = ( a * b - m.x * ( a + b ) + m.y ) / max( 1e-5, ( z - a ) * ( z - b ) );
		return clamp( bound, 0.0, 1.0 );

	}
` );

export const depthWeight = wgslFn( /* wgsl */ `
	fn surfelDepthWeight( rows: array<vec4f, 4>, higher: array<vec4f, 4>, coordinate: vec2f, distance: f32, filtered: bool, useHigher: bool ) -> f32 {

		let point = vec2u( coordinate );
		var moments = vec4f( unpack2x16float( bitcast<u32>( rows[ point.x ][ point.y ] ) ), 0.0, 0.0 );
		if ( useHigher ) { moments = vec4f( moments.xy, unpack2x16float( bitcast<u32>( higher[ point.x ][ point.y ] ) ) ); }

		if ( filtered ) {

			let cell = coordinate - 0.5;
			let base = vec2i( floor( cell ) );
			let f = fract( cell );
			var sum = vec4f( 0.0 );
			var coverage = 0.0;

			for ( var x = 0; x < 2; x++ ) {
				for ( var y = 0; y < 2; y++ ) {

					let row = clamp( base.x + x, 0, 3 );
					let col = ( base.y + y + 4 ) % 4;
					var value = vec4f( unpack2x16float( bitcast<u32>( rows[ row ][ col ] ) ), 0.0, 0.0 );
					if ( useHigher ) { value = vec4f( value.xy, unpack2x16float( bitcast<u32>( higher[ row ][ col ] ) ) ); }
					let weight = select( 1.0 - f.x, f.x, x == 1 ) * select( 1.0 - f.y, f.y, y == 1 );

					if ( value.x > 0.0 ) {

						sum += weight * value;
						coverage += weight;

					}

				}
			}

			moments = sum / max( coverage, 1e-6 );

		}

		if ( moments.x == 0.0 ) { return 1.0; }

		let excess = max( 0.0, distance - moments.x );
		let variance = max( moments.y - moments.x * moments.x, 0.00005 );
		var visible = variance / ( variance + excess * excess );
		if ( useHigher ) { visible = surfelMomentVisibility( moments, distance, visible ); }
		return smoothstep( 0.2, 1.0, visible );

	}
`, [ momentVisibility ] );

export const wrapHitUV = wgslFn( /* wgsl */ `
	fn wrapSurfelHitUV( value: f32, mode: u32 ) -> f32 {

		if ( mode == 1u ) { return fract( value ); }
		if ( mode == 2u ) { return 1.0 - abs( 2.0 * fract( value * 0.5 ) - 1.0 ); }
		return clamp( value, 0.0, 1.0 );

	}
` );

export const sampleHitMap = wgslFn( /* wgsl */ `
	fn surfelHitMap( maps: texture_2d_array<f32>, mapSampler: sampler, coordinate: vec2f, info: f32 ) -> vec3f {

		let packed = u32( round( info ) );
		let layer = packed / 18u;
		if ( layer == 0u ) { return vec3f( 1.0 ); }

		let mode = packed % 18u;
		let x = wrapSurfelHitUV( coordinate.x, mode % 3u );
		let y = wrapSurfelHitUV( coordinate.y, mode / 3u % 3u );
		let dimensions = vec2f( textureDimensions( maps ) );
		let uv = ( vec2f( x, select( y, 1.0 - y, mode >= 9u ) ) * ( dimensions - 2.0 ) + 1.0 ) / dimensions;
		return textureSampleLevel( maps, mapSampler, uv, i32( layer ), 0.0 ).rgb;

	}
`, [ wrapHitUV ] );

export const unpackGuide = wgslFn( /* wgsl */ `
	fn surfelUnpackGuide( pair: vec4f, odd: bool ) -> vec4f {

		let packed = select( pair.xy, pair.zw, odd );
		return vec4f( unpack2x16float( bitcast<u32>( packed.x ) ), unpack2x16float( bitcast<u32>( packed.y ) ) );

	}
` );

export const packGuide = wgslFn( /* wgsl */ `
	fn surfelPackGuide( even: vec4f, odd: vec4f ) -> vec4f {

		let a = min( even, vec4f( 65504.0 ) );
		let b = min( odd, vec4f( 65504.0 ) );
		return bitcast<vec4f>( vec4u( pack2x16float( a.xy ), pack2x16float( a.zw ), pack2x16float( b.xy ), pack2x16float( b.zw ) ) );

	}
` );

// Sample a mixture of learned and cosine weights. The returned density is relative to cosine.
export const guideSample = wgslFn( /* wgsl */ `
	fn surfelGuideSample( guide: array<vec4f, 16>, resolution: u32, amount: f32, xi: f32 ) -> vec3f {

		let count = resolution * resolution;
		let rows = count / 4u;
		let size = f32( count );
		var weights: array<f32, 16>;
		var total = 0.0;

		for ( var row = 0u; row < rows; row++ ) {

			weights[ row ] = dot( guide[ row ], vec4f( 1.0 ) );
			total += weights[ row ];

		}

		let guided = select( 0.0, amount, total > 0.0 );
		let uniformWeight = ( 1.0 - guided ) / size;
		let scale = guided / max( total, 1e-20 );
		var remaining = xi;
		var row = 0u;

		for ( ; row + 1u < rows; row++ ) {

			let mass = weights[ row ] * scale + 4.0 * uniformWeight;
			if ( remaining < mass ) { break; }
			remaining -= mass;

		}

		var column = 0u;
		var probability = 0.0;

		for ( ; column < 4u; column++ ) {

			probability = guide[ row ][ column ] * scale + uniformWeight;
			if ( remaining < probability || column == 3u ) { break; }
			remaining -= probability;

		}

		return vec3f( f32( row * 4u + column ), probability * size, clamp( remaining / probability, 0.0, 0.999999 ) );

	}
` );

// Project each receiving bin center into the neighbor’s frame.
export const reorientGuide = wgslFn( /* wgsl */ `
	fn surfelReorientGuide( row: u32, local: vec4f, guide: array<vec4f, 16>, resolution: u32, rotation: mat3x3f ) -> vec4f {

		let first = row * 4u;
		let radial = ( f32( first / resolution ) + 0.5 ) / f32( resolution );
		var result = local;

		for ( var col = 0u; col < 4u; col++ ) {

			let angle = ( f32( ( first + col ) % resolution ) + 0.5 ) * 6.283185307179586 / f32( resolution );
			let direction = rotation * vec3f( vec2f( cos( angle ), sin( angle ) ) * sqrt( radial ), sqrt( 1.0 - radial ) );

			if ( direction.z > 0.0 ) {

				let ring = min( u32( f32( resolution ) * ( 1.0 - direction.z * direction.z ) ), resolution - 1u );
				let azimuth = fract( atan2( direction.y, direction.x ) / 6.283185307179586 + 1.0 );
				let sector = min( u32( azimuth * f32( resolution ) ), resolution - 1u );
				let bin = ring * resolution + sector;
				result[ col ] = guide[ bin >> 2u ][ bin & 3u ];

			}

		}

		return result;

	}
` );

export const updateDepth = wgslFn( /* wgsl */ `
	fn surfelUpdateDepth( row: vec4f, sector: u32, sample: vec2f, blend: f32 ) -> vec4f {

		let previous = unpack2x16float( bitcast<u32>( row[ sector ] ) );
		var updated = row;
		updated[ sector ] = bitcast<f32>( pack2x16float( mix( previous, sample, blend ) ) );

		return updated;

	}
` );

export const hasDepth = wgslFn( /* wgsl */ `
	fn surfelHasDepth( row: vec4f, sector: u32 ) -> bool {

		return unpack2x16float( bitcast<u32>( row[ sector ] ) ).x > 0.0;

	}
` );
