import { checkSerialColor } from './phase3-color-preflight-checks.mjs';
import { compactFootprint } from './phase3-compact-contract.mjs';
/** Check all three complete status-bearing traces and independently replay each comparison. */
export function checkCompactComparison( size, seed, data ) {
 if ( ! data || ! data.serial || ! data.color || ! data.compact ) throw new Error( 'Three optimizer results required.' );
 const color = checkSerialColor( size, seed, data.serial, data.color ), compact = checkSerialColor( size, seed, data.serial, data.compact ), side = size / 8;
 const coverage = { accepted: 0, overlappingFootprints: 0, wrappedFootprints: 0, acceptedOverlapping: 0, acceptedWrapped: 0, nearBoundary: compact.nearBoundary };
 data.serial.config.pairs.forEach( ( pair, index ) => {
  const accepted = data.serial.trace[ index ].accepted, overlap = compactFootprint( size, ...pair ).length < 512;
  const wrapped = pair.some( tile => { const x = tile % side, y = Math.floor( tile / side ); return x === 0 || y === 0 || x === side - 1 || y === side - 1; } );
  if ( accepted ) coverage.accepted ++; if ( overlap ) coverage.overlappingFootprints ++; if ( wrapped ) coverage.wrappedFootprints ++;
  if ( accepted && overlap ) coverage.acceptedOverlapping ++; if ( accepted && wrapped ) coverage.acceptedWrapped ++;
 } );
 return { color, compact, coverage };
}
