import { colorPlan } from './phase3-color-optimizer-contract.mjs';
import { tileInfluence } from './phase3-tile-schedule.mjs';

/** Sorted periodic footprint union, identical to the full y/x scan with its predicate. */
export function compactFootprint( size, a, b ) {
 return [ ...new Set( [ ...tileInfluence( size, 4, a ), ...tileInfluence( size, 4, b ) ] ) ].sort( ( x, y ) => x - y );
}
export function compactPlan( size, seed, epsilon, passes, step ) {
 const plan = colorPlan( size, seed, epsilon, passes, step ), indices = [], moves = new Uint32Array( plan.config.pairs.length * 4 );
 plan.config.pairs.forEach( ( [ a, b ], i ) => {
  const footprint = compactFootprint( size, a, b );
  moves.set( [ a, b, indices.length, footprint.length ], i * 4 ); indices.push( ...footprint );
 } );
 if ( indices.length > 0xffffffff ) throw new RangeError( 'Footprint index buffer too large.' );
 return { ...plan, moves, indices: Uint32Array.from( indices ) };
}
