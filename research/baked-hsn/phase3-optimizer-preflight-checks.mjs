import { createPhaseMask, materializePhaseMask } from './phase3-phase-reference.mjs';
import { replaySerialOptimizer } from './phase3-serial-optimizer-replay.mjs';
import { GOLDEN_STEP } from './steps.js';

export const PREFLIGHT_EPSILON = Math.fround( 1e-5 );
export const PREFLIGHT_DELTA_TOLERANCE = 2e-6;
const FRAMES = [ 0, 1, 4000000000, 0xffffffff, 0x100000000 ];
export function parsePreflightCase( sizeText, seedText, movesText ) {
 if ( ! /^(64|128)$/.test( sizeText || '' ) || ! /^[1-4]$/.test( seedText || '' ) || ! /^(1|4)$/.test( movesText || '' ) ) throw new RangeError( 'Expected size 64/128, development seed 1–4 and prefix 1/4.' );
 return { size: Number( sizeText ), seed: Number( seedText ), moveLimit: Number( movesText ), epsilon: PREFLIGHT_EPSILON, step: GOLDEN_STEP };
}
function checkSpacing( values, size ) {
 for ( const width of [ 2, 4, 8 ] ) for ( let y = 0; y < size; y += width ) for ( let x = 0; x < size; x += width ) {
  const block = [];
  for ( let dy = 0; dy < width; dy ++ ) for ( let dx = 0; dx < width; dx ++ ) block.push( values[ ( y + dy ) * size + x + dx ] );
  block.sort( ( a, b ) => a - b );
  for ( let i = 0; i < block.length; i ++ ) if ( ( ( block[ ( i + 1 ) % block.length ] - block[ i ] ) >>> 0 ) !== 0x100000000 / ( width * width ) ) throw new Error( 'Circular stratification changed.' );
 }
}
export function checkOptimizerResult( data, expected ) {
 if ( ! data || ! Array.isArray( data.finalPhases ) || data.finalPhases.some( value => ! Number.isInteger( value ) || value < 0 || value > 0xffffffff ) || ! Array.isArray( data.trace ) || data.trace.some( row => ! Number.isFinite( row.delta ) || ! Object.is( Math.fround( row.delta ), row.delta ) ) ) throw new Error( 'Invalid transported phase state or f32 trace.' );
 const config = data.config;
 if ( config?.size !== expected.size || config.seed !== expected.seed || config.moveLimit !== expected.moveLimit || config.epsilon !== expected.epsilon || config.step !== expected.step ) throw new Error( 'Preflight configuration mismatch.' );
 const result = { config, trace: data.trace, finalPhases: Uint32Array.from( data.finalPhases ) };
 const verification = replaySerialOptimizer( result, PREFLIGHT_DELTA_TOLERANCE );
 const before = createPhaseMask( expected.size, expected.seed ), after = createPhaseMask( expected.size, expected.seed );
 after.phases.set( result.finalPhases );
 let thresholdChecks = 0;
 for ( const frame of FRAMES ) {
  const original = materializePhaseMask( before, frame, expected.step ), final = materializePhaseMask( after, frame, expected.step );
  checkSpacing( final, expected.size );
  const a = original.slice().sort(), b = final.slice().sort();
  if ( ! a.every( ( value, i ) => value === b[ i ] ) ) throw new Error( 'Whole-mask histogram changed.' );
  for ( const word of final ) for ( let k = 1; k <= 7; k ++ ) {
   const high = word >>> 8, byInteger = high < k * 2097152, byFloat = Math.fround( high / 16777216 ) < k / 8;
   if ( byInteger !== byFloat ) throw new Error( 'Float threshold disagrees with u24 threshold.' );
   thresholdChecks ++;
  }
 }
 return { replayPassed: true, accepted: verification.accepted, acceptedTrace: data.trace.map( row => row.accepted ), framesChecked: FRAMES, thresholdChecks };
}
