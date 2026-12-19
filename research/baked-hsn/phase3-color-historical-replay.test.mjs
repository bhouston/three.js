import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { checkSerialColor } from './phase3-color-preflight-checks.mjs';
const oldDecoder = 'f4fc2f9b7865711a60cf899d8b87d5dd609bdf187fa9e8df8207f9673a94bf21';
for ( const [ name, digest, size, seed ] of [
 [ 'phase3-color-preflight-64-1-retry.json', 'b059565503ea26108311540e17f65858034f6c6b2da2fe94f01fbfec3a0c8f58', 64, 1 ],
 [ 'phase3-color-preflight-128-2.json', 'b9dba04c768ee78c5b198985a41fdbc251d3c70c07a38e5bc4ca4c710cc4308a', 128, 2 ]
] ) test( `historical decoded trace replay: ${name}`, async () => {
 const text = ( await readFile( new URL( `./${name}`, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
 assert.equal( createHash( 'sha256' ).update( text ).digest( 'hex' ), digest );
 const report = JSON.parse( text ), r = report.result;
 assert.equal( report.status, 'complete' ); assert.equal( r.sourcePins[ 'phase3-serial-optimizer-contract.mjs' ], oldDecoder );
 assert.equal( r.size, size ); assert.equal( r.seed, seed );
 const checked = checkSerialColor( size, seed, r.serial, r.color, { historical: true } );
 assert.equal( checked.historicalStatusUnavailable, true ); assert.equal( checked.exactTrace, true ); assert.equal( checked.exactPhases, true );
} );
import { SOURCE_PINS } from './phase3-full-preflight-pins.mjs';
import { EXTRA_PINS } from './phase3-color-preflight-pins.mjs';
test( 'current parallel preflight pins cover exact current source bytes', async () => {
 for ( const [ name, expected ] of Object.entries( { ...SOURCE_PINS, ...EXTRA_PINS } ) ) {
  const text = ( await readFile( new URL( `./${name}`, import.meta.url ), 'utf8' ) ).replace( /\r\n/g, '\n' );
  assert.equal( createHash( 'sha256' ).update( text ).digest( 'hex' ), expected, name );
 }
} );
