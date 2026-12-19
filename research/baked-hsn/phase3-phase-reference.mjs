import { hsnRank, hsnPhase } from './hsn.js';
import { GOLDEN_STEP } from './steps.js';

/** Integer CPU reference for the periodic phase-permutation prototype. */
export function createPhaseMask( size, seed ) {
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) ) throw new RangeError( 'Expected size 64/128 and development seed 1–4.' );
 const tilesPerSide = size / 8, ranks = new Uint32Array( size * size ), phases = new Uint32Array( tilesPerSide * tilesPerSide );
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) ranks[ y * size + x ] = hsnRank( x, y, seed );
 for ( let y = 0; y < tilesPerSide; y ++ ) for ( let x = 0; x < tilesPerSide; x ++ ) phases[ y * tilesPerSide + x ] = hsnPhase( x * 8, y * 8, seed );
 return { size, seed, ranks, phases };
}

export function swapTilePhases( mask, a, b ) {
 if ( ! Number.isInteger( a ) || ! Number.isInteger( b ) || a < 0 || b < 0 || a >= mask.phases.length || b >= mask.phases.length || a === b ) throw new RangeError( 'Expected two distinct in-range tile indices.' );
 [ mask.phases[ a ], mask.phases[ b ] ] = [ mask.phases[ b ], mask.phases[ a ] ];
}

/** Frame is a nonnegative safe integer; time is reduced to a WebGPU u32. */
export function materializePhaseMask( mask, frame = 0, step = GOLDEN_STEP ) {
 if ( ! Number.isSafeInteger( frame ) || frame < 0 || ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid frame or unsigned step.' );
 const { size, ranks, phases } = mask, tilesPerSide = size / 8, time = Math.imul( frame >>> 0, step ) >>> 0;
 const output = new Uint32Array( size * size );
 for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
  const tile = ( y >>> 3 ) * tilesPerSide + ( x >>> 3 );
  output[ y * size + x ] = ( ranks[ y * size + x ] + phases[ tile ] + time ) >>> 0;
 }
 return output;
}
