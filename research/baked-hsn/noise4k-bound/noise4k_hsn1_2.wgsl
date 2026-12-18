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

	let nodeConst12 = vec4<f32>( array< f32, 3 >( -1.0, -1.0, 3.0 )[ vertexIndex ], array< f32, 3 >( 3.0, -1.0, -1.0 )[ vertexIndex ], 0.0, 1.0 );

	// result

	varyings.builtinClipSpace = nodeConst12;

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
	let nodeConst11 = ( f32( ( ( ( nodeVar0 + ( nodeVar7 ^ ( nodeVar7 >> 15u ) ) ) + ( render.nodeUniform0 * 3679390609u ) ) >> 8u ) ) / 16777216.0 );

	// result

	output.color = vec4<f32>( nodeConst11, nodeConst11, nodeConst11, 1.0 );

	return output;

}
