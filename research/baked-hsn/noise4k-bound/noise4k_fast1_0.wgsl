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

	let nodeConst2 = vec4<f32>( array< f32, 3 >( -1.0, -1.0, 3.0 )[ vertexIndex ], array< f32, 3 >( 3.0, -1.0, -1.0 )[ vertexIndex ], 0.0, 1.0 );

	// result

	varyings.builtinClipSpace = nodeConst2;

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
@binding( 0 ) @group( 1 ) var nodeUniform0 : texture_2d<f32>;

struct renderStruct {
	nodeUniform1 : u32
};
@binding( 0 ) @group( 0 )
var<uniform> render : renderStruct;

// vars
var<private> nodeVar0 : vec4<f32>;
var<private> nodeVar1 : vec4<f32>;

// codes


@fragment
fn main( @builtin( position ) fragCoord : vec4<f32> ) -> OutputStruct {

	// flow
	// code

	let nodeConst0 = ( ( ( vec2<i32>( fragCoord.xy ) + vec2<i32>( 0, 0 ) ) + ( vec2<i32>( 37, 71 ) * vec2<i32>( i32( ( ( render.nodeUniform1 / 32u ) % 128u ) ) ) ) ) % vec2<i32>( i32( 128.0 ) ) );
	let nodeConst1 = vec2<i32>( nodeConst0.x, ( nodeConst0.y + i32( ( ( render.nodeUniform1 % 32u ) * 128u ) ) ) );
	nodeVar0 = textureLoad( nodeUniform0, nodeConst1, u32( 0u ) );
	nodeVar1 = textureLoad( nodeUniform0, ( nodeConst1 + vec2<i32>( 128, 0 ) ), u32( 0u ) );

	// result

	output.color = vec4<f32>( ( ( ( vec4<f32>( nodeVar0.xyz, nodeVar1.x ) * vec4<f32>( 255.0 ) ) + vec4<f32>( 0.5 ) ) / vec4<f32>( 256.0 ) ).x, ( ( ( vec4<f32>( nodeVar0.xyz, nodeVar1.x ) * vec4<f32>( 255.0 ) ) + vec4<f32>( 0.5 ) ) / vec4<f32>( 256.0 ) ).x, ( ( ( vec4<f32>( nodeVar0.xyz, nodeVar1.x ) * vec4<f32>( 255.0 ) ) + vec4<f32>( 0.5 ) ) / vec4<f32>( 256.0 ) ).x, 1.0 );

	return output;

}
