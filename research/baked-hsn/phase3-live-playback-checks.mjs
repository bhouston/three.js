import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { auditFullScheduleColors } from './phase3-color-audit.mjs';
import { fullScheduleOptions } from './phase3-full-schedule-contract.mjs';
import { GOLDEN_STEP } from './steps.js';
export const PLAYBACK_FRAMES = Object.freeze( [ 0, 1, 3, 4294967295, 4294967296 ] );
export function checkPlaybackWords( size, seed, phases, frame, words ) {
 const mask = createPhaseMask( size, seed );
 if ( ! Array.isArray( phases ) || phases.length !== mask.phases.length || phases.some( x => ! Number.isInteger( x ) || x < 0 || x > 0xffffffff ) || ! PLAYBACK_FRAMES.includes( frame ) || ! Array.isArray( words ) || words.length !== size * size * 4 ) throw new Error( 'Invalid playback case or data.' );
 mask.phases = Uint32Array.from( phases ); const expected = materializePhaseMask( mask, frame, GOLDEN_STEP ), width = size * 2;
 for ( let y = 0; y < width; y ++ ) for ( let x = 0; x < width; x ++ ) if ( words[ y * width + x ] !== ( expected[ ( y % size ) * size + x % size ] >>> 8 ) ) throw new Error( `Playback mismatch at frame ${frame}, pixel ${x},${y}.` );
 return words.length;
}
export function checkLivePlayback( size, seed, data ) {
 const expected = fullScheduleOptions( size, seed, 2e-6, 1, GOLDEN_STEP ), baseline = data?.baseline;
 if ( JSON.stringify( baseline?.config ) !== JSON.stringify( expected ) || data.acquired !== 1 || data.destroyed !== 1 || data.deviceReused !== true || ! Array.isArray( data.frames ) || data.frames.length !== PLAYBACK_FRAMES.length ) throw new Error( 'Invalid playback baseline or coverage.' );
 const audit = auditFullScheduleColors( { ...baseline, finalPhases: Uint32Array.from( baseline.finalPhases ) } );
 const counts = data.frames.map( ( entry, i ) => { if ( entry.frame !== PLAYBACK_FRAMES[ i ] ) throw new Error( 'Playback frame order differs.' ); return checkPlaybackWords( size, seed, baseline.finalPhases, entry.frame, entry.words ); } );
 return { audit, frames: PLAYBACK_FRAMES, pixelsPerFrame: counts, deviceReused: true };
}
