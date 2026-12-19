/** Deterministic clock for fixed-work preflight, never a wall-time measurement. */
export function makeSyntheticClock( steps ) {
 if ( ! [ 2, 100, 107 ].includes( steps ) ) throw new Error( 'Unsupported correctness step count.' );
 let calls = 0;
 return () => {
  const i = calls ++;
  if ( i <= 1 ) return 0;
  if ( i <= steps + 1 ) return 8 * ( i - 1 ) / steps;
  if ( i === steps + 2 ) return 9;
  throw new Error( 'Synthetic clock exhausted.' );
 };
}
