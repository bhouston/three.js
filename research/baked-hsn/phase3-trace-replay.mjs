/** CPU replay of recorded scalar phase-swap proposals; no GPU execution. */
import { createPhaseMask, materializePhaseMask, swapTilePhases } from './phase3-phase-reference.mjs';
import { fullPhaseEnergy, localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { validateSchedule } from './phase3-tile-schedule.mjs';

const GPU_TOLERANCE = 2e-6, CPU_TOLERANCE = 1e-12;
const FRAMES = [ 0, 1, 3, 4294967296 ];

function u32Array( input, length, label ) {
 if ( ! ( Array.isArray( input ) || input instanceof Uint32Array ) || input.length !== length || Array.from( input ).some( x => ! Number.isInteger( x ) || x < 0 || x > 0xffffffff ) ) throw new RangeError( `Invalid ${label}.` );
 return Uint32Array.from( input );
}
function equal( a, b ) { return a.length === b.length && a.every( ( value, i ) => value === b[ i ] ); }

function assertInvariants( initial, final ) {
 for ( const frame of FRAMES ) {
  const before = materializePhaseMask( initial, frame ), after = materializePhaseMask( final, frame );
  if ( ! equal( before.slice().sort(), after.slice().sort() ) ) throw new Error( 'Histogram changed.' );
  for ( const block of [ 2, 4, 8 ] ) for ( let y = 0; y < final.size; y += block ) for ( let x = 0; x < final.size; x += block ) {
   const values = [];
   for ( let dy = 0; dy < block; dy ++ ) for ( let dx = 0; dx < block; dx ++ ) values.push( after[ ( y + dy ) * final.size + x + dx ] );
   values.sort( ( a, b ) => a - b );
   const spacing = 2 ** 32 / values.length;
   for ( let i = 0; i < values.length; i ++ ) if ( ( values[ ( i + 1 ) % values.length ] - values[ i ] + 2 ** 32 ) % 2 ** 32 !== spacing ) throw new Error( 'Circular stratification changed.' );
  }
 }
}

/**
 * Replay nested passes/colors/pairs and equally shaped trace. Each trace entry has
 * { delta: f32, affectedPixels: u32, status: 0, accepted: boolean }.
 * Output rank and phase arrays are required so exact GPU state is checked.
 */
export function replayPhaseTrace( { size, root, passes, trace, outputRanks, outputPhases } ) {
 const initial = createPhaseMask( size, root );
 if ( ! Array.isArray( passes ) || ! Array.isArray( trace ) || trace.length !== passes.length ) throw new Error( 'Pass coverage differs.' );
 const mask = { ...initial, ranks: initial.ranks.slice(), phases: initial.phases.slice() };
 const ranks = u32Array( outputRanks, mask.ranks.length, 'output ranks' );
 const phases = u32Array( outputPhases, mask.phases.length, 'output phases' );
 if ( ! equal( ranks, mask.ranks ) ) throw new Error( 'Output ranks differ from initial state.' );
 let energy = fullPhaseEnergy( mask ), acceptedCount = 0, nearZeroCount = 0, proposals = 0;
 const initialEnergy = energy;
 for ( let p = 0; p < passes.length; p ++ ) {
  const colors = passes[ p ], observed = trace[ p ];
  validateSchedule( size, 4, colors );
  if ( ! Array.isArray( observed ) || observed.length !== colors.length ) throw new Error( 'Color coverage differs.' );
  for ( let c = 0; c < colors.length; c ++ ) {
   const color = colors[ c ], entries = observed[ c ];
   if ( ! Array.isArray( entries ) || entries.length !== color.length ) throw new Error( 'Pair coverage differs.' );
   const pending = [];
   for ( let i = 0; i < color.length; i ++ ) {
    const pair = color[ i ], entry = entries[ i ];
    if ( ! entry || ! Array.isArray( entry.pair ) || ! equal( entry.pair, pair ) || entry.status !== 0 || typeof entry.accepted !== 'boolean' || typeof entry.delta !== 'number' || ! Number.isFinite( entry.delta ) || Math.fround( entry.delta ) !== entry.delta || ! Number.isInteger( entry.affectedPixels ) ) throw new Error( 'Invalid trace entry or pair order.' );
    const local = localPhaseSwapDelta( mask, ...pair );
    if ( entry.affectedPixels !== local.affectedPixels || Math.abs( entry.delta - local.delta ) > GPU_TOLERANCE ) throw new Error( 'Reported delta or affected count differs.' );
    swapTilePhases( mask, ...pair );
    const candidateEnergy = fullPhaseEnergy( mask );
    swapTilePhases( mask, ...pair );
    if ( Math.abs( candidateEnergy - energy - local.delta ) > CPU_TOLERANCE ) throw new Error( 'Local and full energy differ.' );
    if ( entry.accepted !== ( entry.delta < -GPU_TOLERANCE ) ) throw new Error( 'Acceptance does not follow strict threshold.' );
    if ( entry.accepted && candidateEnergy > energy + CPU_TOLERANCE ) throw new Error( 'Accepted move increases global energy.' );
    if ( entry.delta >= -GPU_TOLERANCE && entry.delta < 0 ) nearZeroCount ++;
    if ( entry.accepted ) pending.push( pair );
    proposals ++;
   }
   for ( const pair of pending ) swapTilePhases( mask, ...pair );
   const nextEnergy = fullPhaseEnergy( mask );
   if ( nextEnergy > energy + CPU_TOLERANCE ) throw new Error( 'Color increases global energy.' );
   energy = nextEnergy;
   acceptedCount += pending.length;
  }
 }
 if ( ! equal( mask.phases, phases ) ) throw new Error( 'Output phases differ from replay.' );
 assertInvariants( initial, mask );
 return { initialEnergy, finalEnergy: energy, proposals, acceptedCount, nearZeroCount, framesChecked: FRAMES.slice() };
}
