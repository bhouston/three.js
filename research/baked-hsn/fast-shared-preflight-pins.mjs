import { createHash } from 'node:crypto';
// LF-normalized source pins; this manifest is part of the reviewed code.
export const SHARED_SOURCE_PINS = Object.freeze( {
 "fast-shared-preflight.mjs": "90ee8fdc9edcf4f736a48bb52515845268fe05c877de3a8f9e4643834bd5559a",
 "fast-shared-reviewed-references.mjs": "0ecdee2e27c1557557b1d59de4c7937753c4294496639260da69f3bb850ad945",
 "fast-preflight-comparison.mjs": "0431ea14177b43892d597b74e80935e0b7b43bbe5da02709bbf364f230acfdae",
 "fast-shared-adapter.mjs": "ffd44ab30f6b953f6c3a3e9ab622a38ca357f3a6b5d4d7f00b7dfb51dde03c33",
 "fast-shared-preflight-browser.mjs": "c9c0893f25a08ac31edbd78bf3cbc6b307c6a277fe0bb058583b002fe06249fc",
 "fast-shared-factory-source.mjs": "25da86e0a5cd0eeb22015d241290f539a459cd655a5794c8d912334c3c57da63"
} );
export function verifySharedSource( name, source ) {
 const normalized = source.replace( /\r\n/g, '\n' );
 if ( ! Object.hasOwn( SHARED_SOURCE_PINS, name ) || createHash( 'sha256' ).update( normalized ).digest( 'hex' ) !== SHARED_SOURCE_PINS[ name ] ) throw new Error( `Unreviewed shared FAST source: ${ name }` );
 return normalized;
}
