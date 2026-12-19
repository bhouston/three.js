import { GOLDEN_STEP } from './steps.js';

const RADIUS = 4;
const SIZE24 = 2 ** 24;
export const PHASE_THRESHOLDS = Object.freeze( [ 1, 2, 3, 4, 5, 6, 7 ].map( n => n / 8 ) );
export const PHASE_ROTATIONS = Object.freeze( [ 0, 1, 2, 3 ] );
const unnormalized = Array.from( { length: 2 * RADIUS + 1 }, ( _, i ) => Math.exp( - ( ( i - RADIUS ) ** 2 ) / 2 ) );
const total = unnormalized.reduce( ( a, b ) => a + b, 0 );
export const GAUSSIAN_1D = Object.freeze( unnormalized.map( value => value / total ) );

function validate( mask, frames, thresholds, step ) {
 const { size, seed, ranks, phases } = mask || {};
 if ( ! [ 64, 128 ].includes( size ) || ! [ 1, 2, 3, 4 ].includes( seed ) || ! ( ranks instanceof Uint32Array ) || ranks.length !== size * size || ! ( phases instanceof Uint32Array ) || phases.length !== ( size / 8 ) ** 2 ) throw new RangeError( 'Invalid development HSN phase mask.' );
 if ( ! Array.isArray( frames ) || ! frames.length || new Set( frames ).size !== frames.length || frames.some( f => ! Number.isSafeInteger( f ) || f < 0 ) ) throw new RangeError( 'Invalid rotations.' );
 if ( ! Array.isArray( thresholds ) || ! thresholds.length || new Set( thresholds ).size !== thresholds.length || thresholds.some( t => ! PHASE_THRESHOLDS.includes( t ) ) ) throw new RangeError( 'Invalid threshold integrands.' );
 if ( ! Number.isInteger( step ) || step < 0 || step > 0xffffffff ) throw new RangeError( 'Invalid Weyl step.' );
}
const wrap = ( coordinate, size ) => ( ( coordinate % size ) + size ) % size;

/** Independent separable full-image recomputation, double precision. */
export function fullPhaseEnergy( mask, { frames = PHASE_ROTATIONS, thresholds = PHASE_THRESHOLDS, step = GOLDEN_STEP } = {} ) {
 validate( mask, frames, thresholds, step );
 const { size, ranks, phases } = mask, tiles = size / 8, n = size * size;
 const field = new Float64Array( n ), horizontal = new Float64Array( n ); let energy = 0;
 for ( const frame of frames ) {
  const time = Math.imul( frame >>> 0, step ) >>> 0;
  for ( const threshold of thresholds ) {
   const cutoff = threshold * SIZE24;
   for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
    const i = y * size + x, tile = ( y >>> 3 ) * tiles + ( x >>> 3 );
    field[ i ] = ( ( ( ranks[ i ] + phases[ tile ] + time ) >>> 0 ) >>> 8 ) < cutoff ? 1 : 0;
   }
   for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
    let sum = 0; for ( let dx = - RADIUS; dx <= RADIUS; dx ++ ) sum += GAUSSIAN_1D[ dx + RADIUS ] * field[ y * size + wrap( x + dx, size ) ];
    horizontal[ y * size + x ] = sum;
   }
   for ( let y = 0; y < size; y ++ ) for ( let x = 0; x < size; x ++ ) {
    let sum = 0; for ( let dy = - RADIUS; dy <= RADIUS; dy ++ ) sum += GAUSSIAN_1D[ dy + RADIUS ] * horizontal[ wrap( y + dy, size ) * size + x ];
    energy += ( sum - threshold ) ** 2;
   }
  }
 }
 return energy / ( n * frames.length * thresholds.length );
}

/** Exact affected-output union and independent direct 2D convolution for a phase exchange. */
export function localPhaseSwapDelta( mask, a, b, { frames = PHASE_ROTATIONS, thresholds = PHASE_THRESHOLDS, step = GOLDEN_STEP } = {} ) {
 validate( mask, frames, thresholds, step );
 const { size, ranks, phases } = mask, tiles = size / 8, n = size * size;
 if ( ! Number.isInteger( a ) || ! Number.isInteger( b ) || a < 0 || b < 0 || a >= phases.length || b >= phases.length || a === b ) throw new RangeError( 'Expected distinct valid tile indices.' );
 const affected = new Set();
 for ( const tile of [ a, b ] ) {
  const originX = ( tile % tiles ) * 8, originY = Math.floor( tile / tiles ) * 8;
  for ( let dy = - RADIUS; dy < 8 + RADIUS; dy ++ ) for ( let dx = - RADIUS; dx < 8 + RADIUS; dx ++ ) affected.add( wrap( originY + dy, size ) * size + wrap( originX + dx, size ) );
 }
 let delta = 0;
 for ( const frame of frames ) {
  const time = Math.imul( frame >>> 0, step ) >>> 0;
  for ( const threshold of thresholds ) {
   const cutoff = threshold * SIZE24;
   for ( const output of affected ) {
    const y = Math.floor( output / size ), x = output % size; let oldValue = 0, newValue = 0;
    for ( let dy = - RADIUS; dy <= RADIUS; dy ++ ) for ( let dx = - RADIUS; dx <= RADIUS; dx ++ ) {
     const px = wrap( x + dx, size ), py = wrap( y + dy, size ), index = py * size + px, tile = ( py >>> 3 ) * tiles + ( px >>> 3 );
     const oldPhase = phases[ tile ], newPhase = phases[ tile === a ? b : tile === b ? a : tile ];
     const weight = GAUSSIAN_1D[ dx + RADIUS ] * GAUSSIAN_1D[ dy + RADIUS ];
     if ( ( ( ( ranks[ index ] + oldPhase + time ) >>> 0 ) >>> 8 ) < cutoff ) oldValue += weight;
     if ( ( ( ( ranks[ index ] + newPhase + time ) >>> 0 ) >>> 8 ) < cutoff ) newValue += weight;
    }
    delta += ( newValue - threshold ) ** 2 - ( oldValue - threshold ) ** 2;
   }
  }
 }
 return { delta: delta / ( n * frames.length * thresholds.length ), affectedPixels: affected.size };
}
