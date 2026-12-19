import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { checkWorkgroupComparison } from './phase3-workgroup-preflight-checks.mjs';

export function verifyMaterializedTexture( size, seed, phases, words ) {
 const mask = createPhaseMask( size, seed );
 if ( ! Array.isArray( phases ) || phases.length !== mask.phases.length || phases.some( x => ! Number.isInteger( x ) || x < 0 || x > 0xffffffff ) || ! Array.isArray( words ) || words.length !== size * size * 4 ) throw new Error( 'Invalid texture or phase coverage.' );
 mask.phases = Uint32Array.from( phases );
 const expected = materializePhaseMask( mask, 0 );
 for ( let i = 0; i < expected.length; i ++ ) if ( words[ i * 4 ] !== expected[ i ] || words[ i * 4 + 1 ] !== 0 || words[ i * 4 + 2 ] !== 0 || words[ i * 4 + 3 ] !== 0 ) throw new Error( `Texture mismatch at pixel ${i}.` );
 return expected.length;
}
export function checkTextureComparison( size, seed, data ) {
 const checks = checkWorkgroupComparison( size, seed, { compact: data.textured, workgroup: data.workgroup } );
 const pixels = verifyMaterializedTexture( size, seed, data.textured.finalPhases, data.textured.textureWords );
 return { ...checks, pixels, textureChannels: 4, frame: 0 };
}
