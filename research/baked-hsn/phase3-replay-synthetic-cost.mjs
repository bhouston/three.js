/** Synthetic CPU replay scaling probe: reports time and operation counts, never energies. */
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import console from 'node:console';
import { fullPhaseEnergy, localPhaseSwapDelta } from './phase3-phase-energy.mjs';
import { makeSchedule, validateSchedule } from './phase3-tile-schedule.mjs';

const size = Number( process.argv[ 2 ] || 64 ), passCount = Number( process.argv[ 3 ] || 1 );
if ( ! [ 64, 128 ].includes( size ) || ! [ 0, 1, 4, 16 ].includes( passCount ) ) throw new Error( 'Expected size 64/128 and pass count 0/1/4/16.' );
// Artificial fields; no HSN initializer, GPU, optimizer decisions or quality output.
const mask = { size, seed: 1, ranks: new Uint32Array( size * size ), phases: new Uint32Array( ( size / 8 ) ** 2 ) };
for ( let i = 0; i < mask.ranks.length; i ++ ) mask.ranks[ i ] = Math.imul( i, 0x9e3779b9 ) >>> 0;
// Synthetic distinct phases exercise both old and changed threshold fields.
for ( let i = 0; i < mask.phases.length; i ++ ) mask.phases[ i ] = Math.imul( i + 1, 0x85ebca6b ) >>> 0;
const schedule = makeSchedule( size, 4, 1 );
fullPhaseEnergy( mask ); localPhaseSwapDelta( mask, 0, 1 );
const started = performance.now();
let energy = fullPhaseEnergy( mask ), proposals = 0, colors = 0;
for ( let pass = 0; pass < passCount; pass ++ ) {
 validateSchedule( size, 4, schedule );
 for ( const color of schedule ) {
  for ( const pair of color ) {
   const local = localPhaseSwapDelta( mask, ...pair );
   [ mask.phases[ pair[ 0 ] ], mask.phases[ pair[ 1 ] ] ] = [ mask.phases[ pair[ 1 ] ], mask.phases[ pair[ 0 ] ] ];
   const candidate = fullPhaseEnergy( mask );
   [ mask.phases[ pair[ 0 ] ], mask.phases[ pair[ 1 ] ] ] = [ mask.phases[ pair[ 1 ] ], mask.phases[ pair[ 0 ] ] ];
   if ( Math.abs( candidate - energy - local.delta ) > 1e-12 ) throw new Error( 'Synthetic local/full disagreement.' );
   proposals ++;
   if ( performance.now() - started > 540000 ) throw new Error( 'Synthetic probe stopped before ten-minute budget.' );
  }
  const next = fullPhaseEnergy( mask );
  if ( next > energy + 1e-12 ) throw new Error( 'Synthetic color increased energy.' );
  energy = next; colors ++;
 }
}
console.log( JSON.stringify( { scope: 'Synthetic CPU workload timing only; no quality output.', size, passCount, proposals, colors, elapsedMs: performance.now() - started, warmup: 'one untimed energy and local call', syntheticAcceptedMoves: 0 } ) );
