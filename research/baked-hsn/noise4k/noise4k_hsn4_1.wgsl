// Three.js r188dev - Node System

// directives


// structs


// uniforms


// varyings

struct VaryingsStruct {
	@builtin( position ) builtinClipSpace : vec4<f32>
};
var<private> varyings : VaryingsStruct;

// vars


// codes


@vertex
fn main( @builtin( vertex_index ) vertexIndex : u32 ) -> VaryingsStruct {

	// flow
	// code

	let nodeConst44 = vec4<f32>( array< f32, 3 >( -1.0, -1.0, 3.0 )[ vertexIndex ], array< f32, 3 >( 3.0, -1.0, -1.0 )[ vertexIndex ], 0.0, 1.0 );

	// result

	varyings.builtinClipSpace = nodeConst44;

	return varyings;

}

// module
// Three.js r188dev - Node System

// global
diagnostic( off, derivative_uniformity );


// directives


// structs

struct OutputStruct {
	@location( 0 ) color: vec4<f32>
};
var<private> output : OutputStruct;

// uniforms

struct renderStruct {
	nodeUniform0 : u32
};
@binding( 0 ) @group( 0 )
var<uniform> render : renderStruct;

// vars
var<private> nodeVar0 : u32;
var<private> nodeVar1 : u32;
var<private> nodeVar2 : u32;
var<private> nodeVar3 : u32;
var<private> nodeVar4 : u32;
var<private> nodeVar5 : u32;
var<private> nodeVar6 : u32;
var<private> nodeVar7 : u32;
var<private> nodeVar8 : u32;
var<private> nodeVar9 : u32;
var<private> nodeVar10 : u32;
var<private> nodeVar11 : u32;
var<private> nodeVar12 : u32;
var<private> nodeVar13 : u32;
var<private> nodeVar14 : u32;
var<private> nodeVar15 : u32;
var<private> nodeVar16 : u32;
var<private> nodeVar17 : u32;
var<private> nodeVar18 : u32;
var<private> nodeVar19 : u32;
var<private> nodeVar20 : u32;
var<private> nodeVar21 : u32;
var<private> nodeVar22 : u32;
var<private> nodeVar23 : u32;
var<private> nodeVar24 : u32;
var<private> nodeVar25 : u32;
var<private> nodeVar26 : u32;
var<private> nodeVar27 : u32;
var<private> nodeVar28 : u32;
var<private> nodeVar29 : u32;
var<private> nodeVar30 : u32;
var<private> nodeVar31 : u32;

// codes


@fragment
fn main( @builtin( position ) fragCoord : vec4<f32> ) -> OutputStruct {

	// flow
	// code

	nodeVar0 = 0u;
	let nodeConst0 = u32( fragCoord.xy.x );
	let nodeConst1 = ( ( nodeConst0 >> 0u ) & 1u );
	let nodeConst2 = u32( fragCoord.xy.y );
	let nodeConst3 = ( ( nodeConst2 >> 0u ) & 1u );
	nodeVar2 = ( ( ( ( nodeConst0 >> 1u ) * 2654435761u ) ^ ( ( nodeConst2 >> 1u ) * 2246822519u ) ) ^ ( 1u ^ 1663821227u ) );
	nodeVar2 = ( ( nodeVar2 ^ ( nodeVar2 >> 16u ) ) * 569420461u );
	nodeVar2 = ( ( nodeVar2 ^ ( nodeVar2 >> 15u ) ) * 1935289751u );
	let nodeConst4 = ( nodeVar2 ^ ( nodeVar2 >> 15u ) );

	if ( ( ( nodeConst4 & 4u ) != 0u ) ) {

		nodeVar1 = nodeConst1;

	} else {

		nodeVar1 = nodeConst3;

	}

	nodeVar0 = ( nodeVar0 | ( ( ( ( ( nodeConst1 ^ nodeConst3 ) << 1u ) | nodeVar1 ) ^ ( nodeConst4 & 3u ) ) << 30u ) );
	let nodeConst5 = ( ( nodeConst0 >> 1u ) & 1u );
	let nodeConst6 = ( ( nodeConst2 >> 1u ) & 1u );
	nodeVar4 = ( ( ( ( nodeConst0 >> 2u ) * 2654435761u ) ^ ( ( nodeConst2 >> 2u ) * 2246822519u ) ) ^ ( 1u ^ 3327642454u ) );
	nodeVar4 = ( ( nodeVar4 ^ ( nodeVar4 >> 16u ) ) * 569420461u );
	nodeVar4 = ( ( nodeVar4 ^ ( nodeVar4 >> 15u ) ) * 1935289751u );
	let nodeConst7 = ( nodeVar4 ^ ( nodeVar4 >> 15u ) );

	if ( ( ( nodeConst7 & 4u ) != 0u ) ) {

		nodeVar3 = nodeConst5;

	} else {

		nodeVar3 = nodeConst6;

	}

	nodeVar0 = ( nodeVar0 | ( ( ( ( ( nodeConst5 ^ nodeConst6 ) << 1u ) | nodeVar3 ) ^ ( nodeConst7 & 3u ) ) << 28u ) );
	let nodeConst8 = ( ( nodeConst0 >> 2u ) & 1u );
	let nodeConst9 = ( ( nodeConst2 >> 2u ) & 1u );
	nodeVar6 = ( ( ( ( nodeConst0 >> 3u ) * 2654435761u ) ^ ( ( nodeConst2 >> 3u ) * 2246822519u ) ) ^ ( 1u ^ 696496385u ) );
	nodeVar6 = ( ( nodeVar6 ^ ( nodeVar6 >> 16u ) ) * 569420461u );
	nodeVar6 = ( ( nodeVar6 ^ ( nodeVar6 >> 15u ) ) * 1935289751u );
	let nodeConst10 = ( nodeVar6 ^ ( nodeVar6 >> 15u ) );

	if ( ( ( nodeConst10 & 4u ) != 0u ) ) {

		nodeVar5 = nodeConst8;

	} else {

		nodeVar5 = nodeConst9;

	}

	nodeVar0 = ( nodeVar0 | ( ( ( ( ( nodeConst8 ^ nodeConst9 ) << 1u ) | nodeVar5 ) ^ ( nodeConst10 & 3u ) ) << 26u ) );
	nodeVar7 = ( ( ( ( nodeConst0 >> 3u ) * 2654435761u ) ^ ( ( nodeConst2 >> 3u ) * 2246822519u ) ) ^ ( 1u ^ 48610963u ) );
	nodeVar7 = ( ( nodeVar7 ^ ( nodeVar7 >> 16u ) ) * 569420461u );
	nodeVar7 = ( ( nodeVar7 ^ ( nodeVar7 >> 15u ) ) * 1935289751u );
	nodeVar8 = 0u;
	let nodeConst11 = u32( fragCoord.xy.x );
	let nodeConst12 = ( ( nodeConst11 >> 0u ) & 1u );
	let nodeConst13 = u32( fragCoord.xy.y );
	let nodeConst14 = ( ( nodeConst13 >> 0u ) & 1u );
	nodeVar10 = ( ( ( ( nodeConst11 >> 1u ) * 2654435761u ) ^ ( ( nodeConst13 >> 1u ) * 2246822519u ) ) ^ ( 2u ^ 1663821227u ) );
	nodeVar10 = ( ( nodeVar10 ^ ( nodeVar10 >> 16u ) ) * 569420461u );
	nodeVar10 = ( ( nodeVar10 ^ ( nodeVar10 >> 15u ) ) * 1935289751u );
	let nodeConst15 = ( nodeVar10 ^ ( nodeVar10 >> 15u ) );

	if ( ( ( nodeConst15 & 4u ) != 0u ) ) {

		nodeVar9 = nodeConst12;

	} else {

		nodeVar9 = nodeConst14;

	}

	nodeVar8 = ( nodeVar8 | ( ( ( ( ( nodeConst12 ^ nodeConst14 ) << 1u ) | nodeVar9 ) ^ ( nodeConst15 & 3u ) ) << 30u ) );
	let nodeConst16 = ( ( nodeConst11 >> 1u ) & 1u );
	let nodeConst17 = ( ( nodeConst13 >> 1u ) & 1u );
	nodeVar12 = ( ( ( ( nodeConst11 >> 2u ) * 2654435761u ) ^ ( ( nodeConst13 >> 2u ) * 2246822519u ) ) ^ ( 2u ^ 3327642454u ) );
	nodeVar12 = ( ( nodeVar12 ^ ( nodeVar12 >> 16u ) ) * 569420461u );
	nodeVar12 = ( ( nodeVar12 ^ ( nodeVar12 >> 15u ) ) * 1935289751u );
	let nodeConst18 = ( nodeVar12 ^ ( nodeVar12 >> 15u ) );

	if ( ( ( nodeConst18 & 4u ) != 0u ) ) {

		nodeVar11 = nodeConst16;

	} else {

		nodeVar11 = nodeConst17;

	}

	nodeVar8 = ( nodeVar8 | ( ( ( ( ( nodeConst16 ^ nodeConst17 ) << 1u ) | nodeVar11 ) ^ ( nodeConst18 & 3u ) ) << 28u ) );
	let nodeConst19 = ( ( nodeConst11 >> 2u ) & 1u );
	let nodeConst20 = ( ( nodeConst13 >> 2u ) & 1u );
	nodeVar14 = ( ( ( ( nodeConst11 >> 3u ) * 2654435761u ) ^ ( ( nodeConst13 >> 3u ) * 2246822519u ) ) ^ ( 2u ^ 696496385u ) );
	nodeVar14 = ( ( nodeVar14 ^ ( nodeVar14 >> 16u ) ) * 569420461u );
	nodeVar14 = ( ( nodeVar14 ^ ( nodeVar14 >> 15u ) ) * 1935289751u );
	let nodeConst21 = ( nodeVar14 ^ ( nodeVar14 >> 15u ) );

	if ( ( ( nodeConst21 & 4u ) != 0u ) ) {

		nodeVar13 = nodeConst19;

	} else {

		nodeVar13 = nodeConst20;

	}

	nodeVar8 = ( nodeVar8 | ( ( ( ( ( nodeConst19 ^ nodeConst20 ) << 1u ) | nodeVar13 ) ^ ( nodeConst21 & 3u ) ) << 26u ) );
	nodeVar15 = ( ( ( ( nodeConst11 >> 3u ) * 2654435761u ) ^ ( ( nodeConst13 >> 3u ) * 2246822519u ) ) ^ ( 2u ^ 48610963u ) );
	nodeVar15 = ( ( nodeVar15 ^ ( nodeVar15 >> 16u ) ) * 569420461u );
	nodeVar15 = ( ( nodeVar15 ^ ( nodeVar15 >> 15u ) ) * 1935289751u );
	nodeVar16 = 0u;
	let nodeConst22 = u32( fragCoord.xy.x );
	let nodeConst23 = ( ( nodeConst22 >> 0u ) & 1u );
	let nodeConst24 = u32( fragCoord.xy.y );
	let nodeConst25 = ( ( nodeConst24 >> 0u ) & 1u );
	nodeVar18 = ( ( ( ( nodeConst22 >> 1u ) * 2654435761u ) ^ ( ( nodeConst24 >> 1u ) * 2246822519u ) ) ^ ( 3u ^ 1663821227u ) );
	nodeVar18 = ( ( nodeVar18 ^ ( nodeVar18 >> 16u ) ) * 569420461u );
	nodeVar18 = ( ( nodeVar18 ^ ( nodeVar18 >> 15u ) ) * 1935289751u );
	let nodeConst26 = ( nodeVar18 ^ ( nodeVar18 >> 15u ) );

	if ( ( ( nodeConst26 & 4u ) != 0u ) ) {

		nodeVar17 = nodeConst23;

	} else {

		nodeVar17 = nodeConst25;

	}

	nodeVar16 = ( nodeVar16 | ( ( ( ( ( nodeConst23 ^ nodeConst25 ) << 1u ) | nodeVar17 ) ^ ( nodeConst26 & 3u ) ) << 30u ) );
	let nodeConst27 = ( ( nodeConst22 >> 1u ) & 1u );
	let nodeConst28 = ( ( nodeConst24 >> 1u ) & 1u );
	nodeVar20 = ( ( ( ( nodeConst22 >> 2u ) * 2654435761u ) ^ ( ( nodeConst24 >> 2u ) * 2246822519u ) ) ^ ( 3u ^ 3327642454u ) );
	nodeVar20 = ( ( nodeVar20 ^ ( nodeVar20 >> 16u ) ) * 569420461u );
	nodeVar20 = ( ( nodeVar20 ^ ( nodeVar20 >> 15u ) ) * 1935289751u );
	let nodeConst29 = ( nodeVar20 ^ ( nodeVar20 >> 15u ) );

	if ( ( ( nodeConst29 & 4u ) != 0u ) ) {

		nodeVar19 = nodeConst27;

	} else {

		nodeVar19 = nodeConst28;

	}

	nodeVar16 = ( nodeVar16 | ( ( ( ( ( nodeConst27 ^ nodeConst28 ) << 1u ) | nodeVar19 ) ^ ( nodeConst29 & 3u ) ) << 28u ) );
	let nodeConst30 = ( ( nodeConst22 >> 2u ) & 1u );
	let nodeConst31 = ( ( nodeConst24 >> 2u ) & 1u );
	nodeVar22 = ( ( ( ( nodeConst22 >> 3u ) * 2654435761u ) ^ ( ( nodeConst24 >> 3u ) * 2246822519u ) ) ^ ( 3u ^ 696496385u ) );
	nodeVar22 = ( ( nodeVar22 ^ ( nodeVar22 >> 16u ) ) * 569420461u );
	nodeVar22 = ( ( nodeVar22 ^ ( nodeVar22 >> 15u ) ) * 1935289751u );
	let nodeConst32 = ( nodeVar22 ^ ( nodeVar22 >> 15u ) );

	if ( ( ( nodeConst32 & 4u ) != 0u ) ) {

		nodeVar21 = nodeConst30;

	} else {

		nodeVar21 = nodeConst31;

	}

	nodeVar16 = ( nodeVar16 | ( ( ( ( ( nodeConst30 ^ nodeConst31 ) << 1u ) | nodeVar21 ) ^ ( nodeConst32 & 3u ) ) << 26u ) );
	nodeVar23 = ( ( ( ( nodeConst22 >> 3u ) * 2654435761u ) ^ ( ( nodeConst24 >> 3u ) * 2246822519u ) ) ^ ( 3u ^ 48610963u ) );
	nodeVar23 = ( ( nodeVar23 ^ ( nodeVar23 >> 16u ) ) * 569420461u );
	nodeVar23 = ( ( nodeVar23 ^ ( nodeVar23 >> 15u ) ) * 1935289751u );
	nodeVar24 = 0u;
	let nodeConst33 = u32( fragCoord.xy.x );
	let nodeConst34 = ( ( nodeConst33 >> 0u ) & 1u );
	let nodeConst35 = u32( fragCoord.xy.y );
	let nodeConst36 = ( ( nodeConst35 >> 0u ) & 1u );
	nodeVar26 = ( ( ( ( nodeConst33 >> 1u ) * 2654435761u ) ^ ( ( nodeConst35 >> 1u ) * 2246822519u ) ) ^ ( 4u ^ 1663821227u ) );
	nodeVar26 = ( ( nodeVar26 ^ ( nodeVar26 >> 16u ) ) * 569420461u );
	nodeVar26 = ( ( nodeVar26 ^ ( nodeVar26 >> 15u ) ) * 1935289751u );
	let nodeConst37 = ( nodeVar26 ^ ( nodeVar26 >> 15u ) );

	if ( ( ( nodeConst37 & 4u ) != 0u ) ) {

		nodeVar25 = nodeConst34;

	} else {

		nodeVar25 = nodeConst36;

	}

	nodeVar24 = ( nodeVar24 | ( ( ( ( ( nodeConst34 ^ nodeConst36 ) << 1u ) | nodeVar25 ) ^ ( nodeConst37 & 3u ) ) << 30u ) );
	let nodeConst38 = ( ( nodeConst33 >> 1u ) & 1u );
	let nodeConst39 = ( ( nodeConst35 >> 1u ) & 1u );
	nodeVar28 = ( ( ( ( nodeConst33 >> 2u ) * 2654435761u ) ^ ( ( nodeConst35 >> 2u ) * 2246822519u ) ) ^ ( 4u ^ 3327642454u ) );
	nodeVar28 = ( ( nodeVar28 ^ ( nodeVar28 >> 16u ) ) * 569420461u );
	nodeVar28 = ( ( nodeVar28 ^ ( nodeVar28 >> 15u ) ) * 1935289751u );
	let nodeConst40 = ( nodeVar28 ^ ( nodeVar28 >> 15u ) );

	if ( ( ( nodeConst40 & 4u ) != 0u ) ) {

		nodeVar27 = nodeConst38;

	} else {

		nodeVar27 = nodeConst39;

	}

	nodeVar24 = ( nodeVar24 | ( ( ( ( ( nodeConst38 ^ nodeConst39 ) << 1u ) | nodeVar27 ) ^ ( nodeConst40 & 3u ) ) << 28u ) );
	let nodeConst41 = ( ( nodeConst33 >> 2u ) & 1u );
	let nodeConst42 = ( ( nodeConst35 >> 2u ) & 1u );
	nodeVar30 = ( ( ( ( nodeConst33 >> 3u ) * 2654435761u ) ^ ( ( nodeConst35 >> 3u ) * 2246822519u ) ) ^ ( 4u ^ 696496385u ) );
	nodeVar30 = ( ( nodeVar30 ^ ( nodeVar30 >> 16u ) ) * 569420461u );
	nodeVar30 = ( ( nodeVar30 ^ ( nodeVar30 >> 15u ) ) * 1935289751u );
	let nodeConst43 = ( nodeVar30 ^ ( nodeVar30 >> 15u ) );

	if ( ( ( nodeConst43 & 4u ) != 0u ) ) {

		nodeVar29 = nodeConst41;

	} else {

		nodeVar29 = nodeConst42;

	}

	nodeVar24 = ( nodeVar24 | ( ( ( ( ( nodeConst41 ^ nodeConst42 ) << 1u ) | nodeVar29 ) ^ ( nodeConst43 & 3u ) ) << 26u ) );
	nodeVar31 = ( ( ( ( nodeConst33 >> 3u ) * 2654435761u ) ^ ( ( nodeConst35 >> 3u ) * 2246822519u ) ) ^ ( 4u ^ 48610963u ) );
	nodeVar31 = ( ( nodeVar31 ^ ( nodeVar31 >> 16u ) ) * 569420461u );
	nodeVar31 = ( ( nodeVar31 ^ ( nodeVar31 >> 15u ) ) * 1935289751u );

	// result

	output.color = vec4<f32>( ( f32( ( ( ( nodeVar0 + ( nodeVar7 ^ ( nodeVar7 >> 15u ) ) ) + ( render.nodeUniform0 * 3679390609u ) ) >> 8u ) ) / 16777216.0 ), ( f32( ( ( ( nodeVar8 + ( nodeVar15 ^ ( nodeVar15 >> 15u ) ) ) + ( render.nodeUniform0 * 3152041523u ) ) >> 8u ) ) / 16777216.0 ), ( f32( ( ( ( nodeVar16 + ( nodeVar23 ^ ( nodeVar23 >> 15u ) ) ) + ( render.nodeUniform0 * 2700274805u ) ) >> 8u ) ) / 16777216.0 ), ( f32( ( ( ( nodeVar24 + ( nodeVar31 ^ ( nodeVar31 >> 15u ) ) ) + ( render.nodeUniform0 * 2313257605u ) ) >> 8u ) ) / 16777216.0 ) );

	return output;

}
