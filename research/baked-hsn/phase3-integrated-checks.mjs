import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { validateFullPreflight } from './phase3-full-preflight-checks.mjs';

export const FRAMES = Object.freeze( [ 0, 1, 4000000000, 0x100000000 ] );

/** Recover a source tile permutation, including duplicate phase values. */
export function phaseSourceMap( size, seed, finalPhases ) {
 const initial = createPhaseMask( size, seed ).phases, pools = new Map();
 if ( ! Array.isArray( finalPhases ) || finalPhases.length !== initial.length || finalPhases.some( n => ! Number.isInteger( n ) || n < 0 || n > 0xffffffff ) ) throw new Error( 'Invalid final phases.' );
 for ( let i = 0; i < initial.length; i ++ ) { const p = initial[ i ]; if ( ! pools.has( p ) ) pools.set( p, [] ); pools.get( p ).push( i ); }
 return finalPhases.map( p => { const pool = pools.get( p ); if ( ! pool || ! pool.length ) throw new Error( 'Final phases are not a permutation.' ); return pool.pop(); } );
}
export function verifyIntegrated( optimizer, rows ) {
 const checks = validateFullPreflight( optimizer );
 return { ...checks, ...verifyIntegratedRows( optimizer.config, optimizer.finalPhases, rows ) };
}
export function verifyIntegratedRows( config, finalPhases, rows ) {
 const { size, seed, step } = config, mask = createPhaseMask( size, seed );
 phaseSourceMap( size, seed, finalPhases ); mask.phases.set( finalPhases );
 if ( ! Array.isArray( rows ) || rows.length !== FRAMES.length ) throw new Error( 'Frame coverage mismatch.' );
 const view = bytes => { if ( ! ( bytes instanceof Uint8Array ) ) throw new Error( 'Invalid bytes.' ); return new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength ); };
 const expectedBase = materializePhaseMask( mask, 0, step );
 for ( let f = 0; f < FRAMES.length; f ++ ) {
  const row = rows[ f ]; if ( row.frame !== FRAMES[ f ] || row.rgba.length !== size * size * 16 || row.playback.length !== size * size * 4 ) throw new Error( 'Invalid frame or byte length.' );
  const rgba = view( row.rgba ), playback = view( row.playback ), expected = materializePhaseMask( mask, row.frame, step );
  for ( let i = 0; i < expected.length; i ++ ) if ( rgba.getUint32( 16 * i, true ) !== expectedBase[ i ] || rgba.getUint32( 16 * i + 4, true ) || rgba.getUint32( 16 * i + 8, true ) || rgba.getUint32( 16 * i + 12, true ) || playback.getUint32( 4 * i, true ) !== expected[ i ] >>> 8 ) throw new Error( `Texture or playback mismatch at frame ${row.frame}, pixel ${i}.` );
 }
 return { textureFrames: FRAMES.slice(), texturePixelsPerFrame: size * size };
}
