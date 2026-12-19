import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const BUDGETS = Object.freeze( [ 10, 30, 100, 1000 ] );
export const SOURCE_FILES = Object.freeze( [ 'fast-checkpoint-adapter.html', 'budget-checkpoints.mjs', 'fast-batch-schedule.mjs', 'volume-initializers.js', 'hsn.js', 'steps.js' ] );
export const PHASE2_APPROVED = false;

export function validateRun( initializer, seed ) {

 if ( ! [ 'stratified', 'white', 'hsn' ].includes( initializer ) || ! Number.isInteger( seed ) || seed < 1 || seed > 4 ) throw new Error( 'Expected development initializer and root seed 1–4.' );
 return { initializer, seed };

}

export function validateCheckpoints( checkpoints, initializer, seed ) {

 if ( ! Array.isArray( checkpoints ) || checkpoints.length !== BUDGETS.length ) throw new Error( 'Invalid checkpoint count.' );
 return checkpoints.map( ( checkpoint, i ) => {

  const budget = BUDGETS[ i ];
  if ( checkpoint.budgetMs !== budget ) throw new Error( 'Incorrect budget.' );
  if ( checkpoint.observedAfterMs !== null && ( ! Number.isFinite( checkpoint.observedAfterMs ) || checkpoint.observedAfterMs < budget || checkpoint.overshootMs !== checkpoint.observedAfterMs - budget ) ) throw new Error( 'Invalid budget crossing.' );
  if ( checkpoint.observedAfterMs === null && ( checkpoint.overshootMs !== null || checkpoint.stoppedEarly !== true ) ) throw new Error( 'Invalid missing crossing.' );
  if ( checkpoint.result === null ) return { ...checkpoint, bytes: null };
  const { result } = checkpoint;
  if ( ! Number.isFinite( result.elapsedMs ) || result.elapsedMs < 0 || result.elapsedMs > budget || ! Number.isInteger( result.batches ) || result.batches < 0 || ( result.gpuMs !== null && ( ! Number.isFinite( result.gpuMs ) || result.gpuMs < 0 ) ) ) throw new Error( 'Invalid selected timing.' );
  const state = result.state;
  if ( state.size !== 128 || state.depth !== 32 || state.initializer !== initializer || state.rootSeed !== seed || state.step !== result.batches || ! Number.isInteger( state.intervalSwaps ) || state.intervalSwaps < 0 ) throw new Error( 'Invalid selected state.' );
  const bytes = Buffer.from( state.base64, 'base64' );
  if ( bytes.length !== 128 * 128 * 32 * 4 || bytes.toString( 'base64' ) !== state.base64 ) throw new Error( 'Invalid volume encoding.' );
  for ( let offset = 0; offset < bytes.length; offset += 4 ) {

   const value = bytes.readFloatLE( offset );
   if ( ! Number.isFinite( value ) || value < 0 || value >= 1 ) throw new Error( 'Invalid volume value.' );

  }
  const metadata = { ...state };
  delete metadata.base64;
  return { ...checkpoint, result: { ...result, state: metadata }, bytes, sha256: createHash( 'sha256' ).update( bytes ).digest( 'hex' ) };

 } );

}
