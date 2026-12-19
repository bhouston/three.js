import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
// LF-normalized transport pins; manifest itself is reviewed code.
export const TRANSPORT_PINS = Object.freeze( {
 "fast-shared-block-wire.mjs": "640e43601733f945cb16c4d382133bbe8259fbfa923a9b1b74e5c50ba351da65",
 "fast-shared-block-receiver.mjs": "59d5b3ec0ad4efd76f2b830e2f15cb1b10f1481adcd044967815090cd47dbcac",
 "fast-shared-block-preflight-browser.mjs": "d2d8287fb89b5187de299a86975b4576cee7e48eec08cd3d39abc67b10437176",
 "fast-shared-block-preflight.mjs": "d1412b9d75906c7254f7183a86c548ebfd52e280fe9cb7d11c63cca2129189e5",
 "fast-shared-block-supervisor.mjs": "9e3b0cc7941afddee878fe554ab4ab5924618eeb7816bd6690c77f2e9e50b869",
 "fast-shared-budget-pins.mjs": "ae8587a8989e01087f48c4496556cf993d114e2a9ef912dca289e431848f94c8",
 "fast-shared-reviewed-references.mjs": "0ecdee2e27c1557557b1d59de4c7937753c4294496639260da69f3bb850ad945"
} );
export async function verifyTransportSources( directory ) {
 for ( const [ name, expected ] of Object.entries( TRANSPORT_PINS ) ) {
  const text = ( await readFile( resolve( directory, name ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  if ( createHash( 'sha256' ).update( text ).digest( 'hex' ) !== expected ) throw new Error( `Unreviewed block transport source: ${ name }` );
 }
 return TRANSPORT_PINS;
}
