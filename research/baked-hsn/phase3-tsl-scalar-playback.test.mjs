import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from '../../src/textures/Texture.js';
import { RGBAIntegerFormat, UnsignedIntType } from '../../src/constants.js';
import { uvec2, uniform } from '../../src/Three.TSL.js';
import { generateCode } from '../../test/unit/tsl/code.js';
import { experimentalScalarHSN24 } from './phase3-tsl-scalar-playback.mjs';
const makeTexture = () => { const texture = new Texture(); texture.format = RGBAIntegerFormat; texture.type = UnsignedIntType; return texture; };
test( 'WGSL code generation emits integer load, tiled coordinates and u32 frame arithmetic', () => {
 const texture = makeTexture(), frame = uniform( 3, 'uint' );
 const code = generateCode( () => experimentalScalarHSN24( texture, uvec2( 130, 257 ), frame, 128, 2654435769 ), 'wgsl' );
 assert.match( code, /textureLoad\(/ ); assert.match( code, /vec4<u32>/ ); assert.match( code, /& vec2<u32>\( 127u, 127u \)/ ); assert.match( code, /\* 2654435769u/ ); assert.match( code, />> 8u/ );
} );
test( 'requires the declared texture format, size and step', () => {
 const texture = makeTexture(), frame = uniform( 0, 'uint' );
 assert.throws( () => experimentalScalarHSN24( {}, uvec2( 0 ), frame, 64, 1 ), /texture/ );
 texture.type = 0; assert.throws( () => experimentalScalarHSN24( texture, uvec2( 0 ), frame, 64, 1 ), /texture/ );
 texture.type = UnsignedIntType; assert.throws( () => experimentalScalarHSN24( texture, uvec2( 0 ), frame, 63, 1 ), /size/ );
 assert.throws( () => experimentalScalarHSN24( texture, uvec2( 0 ), frame, 64, -1 ), /step/ );
} );
