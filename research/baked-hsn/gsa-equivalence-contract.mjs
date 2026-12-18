/** Validate bounded correctness-only GSA equivalence inputs and outputs. */
export const BACKEND_FILES = [ 'gsa-webgpu-backend.js', 'gsa-kernel.js', 'gsa-shader.js', 'gsa-checkpoint-control.mjs', 'budget-checkpoints.mjs', 'fast-batch-schedule.mjs' ];
export function validateManifest( manifest ) {
 if ( ! manifest || Object.keys( manifest ).sort().join( ',' ) !== [ ...BACKEND_FILES ].sort().join( ',' ) ) throw new Error( 'Manifest must name the exact backend module graph.' );
 for ( const name of BACKEND_FILES ) if ( ! /^[0-9a-f]{64}$/.test( manifest[ name ] ) ) throw new Error( `Invalid SHA-256: ${name}` );
}
export function validateComparison( original, adapted, expectedLength, expectedSteps ) {
 if ( original.length !== expectedLength || adapted.length !== expectedLength || adapted.step !== expectedSteps || adapted.intervalSwaps !== 0 ) throw new Error( 'Unexpected completed work or volume length.' );
 if ( ! /^[0-9a-f]{64}$/.test( original.hash ) || original.hash !== adapted.hash ) throw new Error( 'GSA volume hash differs.' );
}
