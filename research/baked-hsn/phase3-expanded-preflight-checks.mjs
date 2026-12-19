import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { replayFullSchedule } from './phase3-full-schedule-replay.mjs';
import { GOLDEN_STEP } from './steps.js';

export function caseForPasses( passes ) {
 if ( passes !== 0 && passes !== 4 ) throw new RangeError( 'Only zero or four passes are registered.' );
 return Object.freeze( { size: 128, seed: 2, passes, epsilon: Math.fround( 1e-5 ), step: GOLDEN_STEP } );
}
export const DELTA_TOLERANCE = 2e-6;
const FRAMES = [ 0, 1, 4000000000, 0xffffffff, 0x100000000 ];
function spacing( words, size ) {
 for ( const width of [ 2, 4, 8 ] ) for ( let y = 0; y < size; y += width ) for ( let x = 0; x < size; x += width ) {
  const block = [];
  for ( let dy = 0; dy < width; dy ++ ) for ( let dx = 0; dx < width; dx ++ ) block.push( words[ ( y + dy ) * size + x + dx ] );
  block.sort( ( a, b ) => a - b );
  for ( let i = 0; i < block.length; i ++ ) if ( ( ( block[ ( i + 1 ) % block.length ] - block[ i ] ) >>> 0 ) !== 0x100000000 / ( width * width ) ) throw new Error( 'Circular stratification changed.' );
 }
}
export function validateFullPreflight( data, passes ) {
 const CASE = caseForPasses( passes );
 if ( ! data || ! Array.isArray( data.finalPhases ) || data.finalPhases.some( value => ! Number.isInteger( value ) || value < 0 || value > 0xffffffff ) || ! Array.isArray( data.trace ) || data.trace.some( row => ! Number.isFinite( row.delta ) || ! Object.is( Math.fround( row.delta ), row.delta ) ) ) throw new Error( 'Invalid transported phase state or f32 trace.' );
 const config = data.config;
 if ( config?.size !== CASE.size || config.seed !== CASE.seed || config.passes !== CASE.passes || config.epsilon !== CASE.epsilon || config.step !== CASE.step ) throw new Error( 'Unexpected correctness case.' );
 const finalPhases = Uint32Array.from( data.finalPhases );
 const verification = replayFullSchedule( { config, trace: data.trace, finalPhases }, DELTA_TOLERANCE );
 const before = createPhaseMask( CASE.size, CASE.seed ), after = createPhaseMask( CASE.size, CASE.seed );
 after.phases.set( finalPhases );
 let thresholdChecks = 0;
 for ( const frame of FRAMES ) {
  const a = materializePhaseMask( before, frame, CASE.step ), b = materializePhaseMask( after, frame, CASE.step );
  spacing( b, CASE.size );
  const ah = a.slice().sort(), bh = b.slice().sort();
  if ( ! ah.every( ( value, i ) => value === bh[ i ] ) ) throw new Error( 'Whole-mask histogram changed.' );
  for ( const word of b ) for ( let k = 1; k <= 7; k ++ ) {
   const high = word >>> 8;
   if ( ( high < k * 2097152 ) !== ( Math.fround( high / 16777216 ) < k / 8 ) ) throw new Error( 'Float threshold disagrees with integer threshold.' );
   thresholdChecks ++;
  }
 }
 return { replayPassed: true, accepted: verification.accepted, acceptedTrace: data.trace.map( row => row.accepted ), framesChecked: FRAMES, thresholdChecks };
}
