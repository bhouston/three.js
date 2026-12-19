import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
// LF-normalized transport pins; manifest itself is reviewed code.
export const TRANSPORT_PINS = Object.freeze( {
 "fast-shared-block-wire.mjs": "640e43601733f945cb16c4d382133bbe8259fbfa923a9b1b74e5c50ba351da65",
 "fast-shared-block-receiver.mjs": "6a429aabfbc8b7935adb5d0b05ea90dbad8735c71227669d8c6ba13cefed8241",
 "fast-shared-block-preflight-browser.mjs": "d2d8287fb89b5187de299a86975b4576cee7e48eec08cd3d39abc67b10437176",
 "fast-shared-block-preflight.mjs": "6078fbcfefa141cef15fa1525e7d76d40d53367ffc5c6de7163b41f70e0d4381",
 "fast-shared-block-supervisor.mjs": "56afd29be4a15bc7feac13c361fab3697689d989976ec216c01c3a3d22469a1a",
 "fast-shared-budget-pins.mjs": "d61f6d2b131474cbe74eb27d15a27d19165bea25f841a6b9fc9ccae2a7085e2c",
 "fast-shared-reviewed-references.mjs": "0ecdee2e27c1557557b1d59de4c7937753c4294496639260da69f3bb850ad945"
} );
export async function verifyTransportSources( directory ) {
 for ( const [ name, expected ] of Object.entries( TRANSPORT_PINS ) ) {
  const text = ( await readFile( resolve( directory, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( createHash( 'sha256' ).update( text ).digest( 'hex' ) !== expected ) throw new Error( `Unreviewed block transport source: ${ name }` );
 }
 return TRANSPORT_PINS;
}
