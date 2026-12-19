/** Preserve FAST's 100-iteration suppression interval across checkpoint batches. */
export function nextFastBatch( step, requested ) {
 if ( ! Number.isSafeInteger( step ) || step < 0 || ! Number.isInteger( requested ) || requested < 1 || requested > 100 ) throw new RangeError( 'Invalid FAST batch.' );
 return Math.min( requested, 100 - step % 100 );
}
export function updateFastSuppression( suppression, swaps, size ) {
 if ( ! [ 1, 2, 4, 8 ].includes( suppression ) || ! Number.isSafeInteger( swaps ) || swaps < 0 || ! Number.isSafeInteger( size ) || size < 1 ) throw new RangeError( 'Invalid FAST suppression inputs.' );
 return suppression > 1 && 8 * ( swaps / 100 ) * suppression < size ? suppression / 2 : suppression;
}
