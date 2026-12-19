export function validateOptimizerState( state, step ) {
 if ( ! state || state.step !== step || ! [ 1, 2, 4, 8 ].includes( state.suppression ) || ! Number.isSafeInteger( state.intervalSwaps ) || state.intervalSwaps < 0 || ( step % 100 === 0 && state.intervalSwaps !== 0 ) ) throw new Error( 'Invalid optimizer state.' );
 return { step: state.step, suppression: state.suppression, intervalSwaps: state.intervalSwaps };
}
export function compareFixedWork( direct, controller ) {
 if ( direct.sha256 !== controller.sha256 || JSON.stringify( direct.optimizerState ) !== JSON.stringify( controller.optimizerState ) ) throw new Error( 'Direct/controller fixed-step mismatch.' );
}
