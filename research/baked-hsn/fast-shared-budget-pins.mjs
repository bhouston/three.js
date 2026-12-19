import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
// Reviewed LF-normalized inputs. Manifest itself is part of the reviewed code.
export const BUDGET_SOURCE_PINS = Object.freeze( {
 "fast-shared-budget-sink.mjs": "4456326e8fe558978f18d77dff9b65d987367fe4f4118b9fc070ce8d9e37d7aa",
 "fast-shared-budget-control.mjs": "754e2c3dfdceccaaaf3b3ee4b9a84b69720ce97f6f8df1d8b853412c5f38922c",
 "fast-shared-device-proposal.mjs": "711dc81e20a1baf1c0da7ad56e5c08ee7f7778797ecdd48a4fa050cd5ccb8b65",
 "single-budget-control.mjs": "ab1d6b520fab8693a4c524396976d367959a18c5dd101670a9fde2aeca645e67",
 "fast-shared-adapter.mjs": "ffd44ab30f6b953f6c3a3e9ab622a38ca357f3a6b5d4d7f00b7dfb51dde03c33",
 "fast-gpu-monitor.mjs": "bc2372660dd7c338c04dba4046c49cef30393bbd42d23f74302fdc3f2a4e7415",
 "fast-shared-factory-source.mjs": "25da86e0a5cd0eeb22015d241290f539a459cd655a5794c8d912334c3c57da63",
 "fast-single-budget-instrument.mjs": "b279a9ca90ff53ce7308992d1be92431316353701371db78db790ee2bbcb70b2",
 "fast-checkpoint-adapter.html": "4f29e9ff7f4284504aa2110a9beb3e42f1398ef4fca065401b9a38f791508a09",
 "fast-batch-schedule.mjs": "7b8a4ca218a2ce3a1aec9c5330cd8ed3d05c20da90cc970d9a4d32488dc51c36",
 "volume-initializers.js": "649047b0189bdc9522a726fe179f5eb9080a86c046c9b84e83a6fbedf8552508",
 "hsn.js": "c66152c28f2f8b60eaf44bed2b25182f7529cca7992d95d95eeacb85f41530c1",
 "steps.js": "5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29",
 "fast-optimizer-seeds.mjs": "591e5e81aa0570b78f5145870621efd0cabf08adb891831468a41d75b898c851"
} );
export async function verifyBudgetSources( directory ) {
 for ( const [ name, expected ] of Object.entries( BUDGET_SOURCE_PINS ) ) {
  const text = ( await readFile( resolve( directory, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( createHash( 'sha256' ).update( text ).digest( 'hex' ) !== expected ) throw new Error( `Unreviewed shared-budget source: ${ name }` );
 }
 return BUDGET_SOURCE_PINS;
}
